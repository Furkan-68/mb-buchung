-- Native Supabase schema for profiles, resources, and authenticated booking RPCs.
-- Keeps existing mb_private.booking and service_role-only public.mb_* functions intact.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'user' check (role in ('admin', 'user')),
  mb_calendar_access boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100 and strpos(name, chr(0)) = 0),
  created_at timestamptz not null default now()
);

create or replace function mb_private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function mb_private.has_calendar_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and (role = 'admin' or (role = 'user' and mb_calendar_access = true))
  );
$$;

create or replace function mb_private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function mb_private.handle_new_user();

insert into public.profiles (id, email, full_name)
select id, coalesce(email, ''), coalesce(raw_user_meta_data->>'full_name', '')
from auth.users
on conflict (id) do nothing;

alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select, update on table public.profiles to authenticated;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or mb_private.is_admin());

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles
  for update to authenticated
  using (mb_private.is_admin())
  with check (mb_private.is_admin() and (id <> auth.uid() or role = 'admin'));

alter table public.resources enable row level security;
revoke all on table public.resources from public, anon, authenticated;
grant select, insert, update, delete on table public.resources to authenticated;

drop policy if exists resources_select on public.resources;
create policy resources_select on public.resources
  for select to authenticated
  using (mb_private.has_calendar_access());

drop policy if exists resources_admin_insert on public.resources;
create policy resources_admin_insert on public.resources
  for insert to authenticated
  with check (mb_private.is_admin());

drop policy if exists resources_admin_update on public.resources;
create policy resources_admin_update on public.resources
  for update to authenticated
  using (mb_private.is_admin())
  with check (mb_private.is_admin());

drop policy if exists resources_admin_delete on public.resources;
create policy resources_admin_delete on public.resources
  for delete to authenticated
  using (mb_private.is_admin());

create or replace function mb_private.berlin_minute(p_day date, p_time text, p_label text)
returns int language plpgsql immutable set search_path = '' as $$
declare
  v_min int;
  v_local timestamp;
  v_utc timestamptz;
begin
  if p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception using errcode = 'MB400',
      message = format('Bitte %s als Uhrzeit im Format HH:mm angeben.', p_label);
  end if;
  v_min := split_part(p_time, ':', 1)::int * 60 + split_part(p_time, ':', 2)::int;
  v_local := p_day::timestamp + make_interval(mins => v_min);
  v_utc := v_local at time zone 'Europe/Berlin';
  if (v_utc at time zone 'Europe/Berlin') <> v_local then
    raise exception using errcode = 'MB400',
      message = format('%s (%s Uhr) ist in Europe/Berlin wegen der Zeitumstellung nicht vorhanden. Bitte eine andere Uhrzeit wählen.', p_label, p_time);
  end if;
  if ((v_utc - interval '1 hour') at time zone 'Europe/Berlin') = v_local
     or ((v_utc + interval '1 hour') at time zone 'Europe/Berlin') = v_local then
    raise exception using errcode = 'MB400',
      message = format('%s (%s Uhr) ist in Europe/Berlin wegen der Zeitumstellung doppeldeutig. Bitte eine andere Uhrzeit wählen.', p_label, p_time);
  end if;
  return v_min;
end;
$$;

create or replace function public.mb_api_read(p_resource_id uuid, p_from date, p_days int, p_mode text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_limit int;
begin
  if v_uid is null then
    raise exception using errcode = 'MB401', message = 'Bitte melde dich erneut an.';
  end if;
  if not mb_private.has_calendar_access() then
    raise exception using errcode = 'MB403', message = 'Du hast keinen Zugriff auf diese Kalenderaktion.';
  end if;
  if p_resource_id is null or not exists (select 1 from public.resources where id = p_resource_id) then
    raise exception using errcode = 'MB404', message = 'Diese Ressource wurde nicht gefunden.';
  end if;
  if p_mode not in ('counts', 'bookings') then
    raise exception using errcode = 'MB400', message = 'Die Kalenderansicht ist ungültig.';
  end if;
  v_limit := case when p_mode = 'counts' then 42 else 7 end;
  if p_days is null or p_days < 1 or p_days > v_limit then
    raise exception using errcode = 'MB400', message = format('Bitte 1 bis %s Tage anfragen.', v_limit);
  end if;
  if p_from is null or p_from < date '0001-01-01' or p_from > (date '9999-12-31' - (p_days - 1)) then
    raise exception using errcode = 'MB400', message = 'Der Zeitraum liegt außerhalb des Kalenders.';
  end if;
  return public.mb_read(p_resource_id::text, p_from, p_days, p_mode, v_uid::text, mb_private.is_admin());
end;
$$;

create or replace function public.mb_api_book(p_resource_id uuid, p_booking jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_day date;
  v_title text;
  v_location text;
  v_notes text;
  v_all_day boolean;
  v_start int := 0;
  v_end int := 1440;
  v_reminder int;
  v_payload jsonb;
begin
  if v_uid is null then
    raise exception using errcode = 'MB401', message = 'Bitte melde dich erneut an.';
  end if;
  if not mb_private.has_calendar_access() then
    raise exception using errcode = 'MB403', message = 'Du hast keinen Zugriff auf diese Kalenderaktion.';
  end if;
  if p_resource_id is null or not exists (select 1 from public.resources where id = p_resource_id) then
    raise exception using errcode = 'MB404', message = 'Diese Ressource wurde nicht gefunden.';
  end if;
  if p_booking is null or jsonb_typeof(p_booking) <> 'object' then
    raise exception using errcode = 'MB400', message = 'Die Buchungsanfrage ist ungültig.';
  end if;

  begin
    v_id := (p_booking->>'id')::uuid;
  exception when others then
    raise exception using errcode = 'MB400', message = 'Die Buchungskennung ist ungültig.';
  end;
  if v_id is null then
    raise exception using errcode = 'MB400', message = 'Die Buchungskennung ist ungültig.';
  end if;

  begin
    if coalesce(p_booking->>'date', '') !~ '^\d{4}-\d{2}-\d{2}$' or left(p_booking->>'date', 4) = '0000' then
      raise exception using errcode = 'MB400', message = 'Bitte ein gültiges Datum angeben.';
    end if;
    v_day := (p_booking->>'date')::date;
    if to_char(v_day, 'YYYY-MM-DD') <> (p_booking->>'date') then
      raise exception using errcode = 'MB400', message = 'Bitte ein gültiges Datum angeben.';
    end if;
  exception when sqlstate 'MB400' then
    raise;
  when others then
    raise exception using errcode = 'MB400', message = 'Bitte ein gültiges Datum angeben.';
  end;

  if jsonb_typeof(p_booking->'allDay') <> 'boolean' then
    raise exception using errcode = 'MB400', message = 'Bitte angeben, ob die Buchung ganztägig ist.';
  end if;
  v_all_day := (p_booking->>'allDay')::boolean;

  if jsonb_typeof(p_booking->'title') <> 'string' then
    raise exception using errcode = 'MB400', message = 'Titel ist ungültig.';
  end if;
  v_title := btrim(p_booking->>'title');
  if strpos(v_title, chr(0)) > 0 or char_length(v_title) = 0 then
    raise exception using errcode = 'MB400', message = 'Titel ist ein Pflichtfeld.';
  end if;
  if char_length(v_title) > 120 then
    raise exception using errcode = 'MB400', message = 'Titel darf höchstens 120 Zeichen enthalten.';
  end if;

  v_location := coalesce(p_booking->>'location', '');
  if p_booking ? 'location' and jsonb_typeof(p_booking->'location') <> 'string' then
    raise exception using errcode = 'MB400', message = 'Ort ist ungültig.';
  end if;
  if strpos(v_location, chr(0)) > 0 or char_length(v_location) > 120 then
    raise exception using errcode = 'MB400', message = 'Ort darf höchstens 120 Zeichen enthalten.';
  end if;

  v_notes := coalesce(p_booking->>'notes', '');
  if p_booking ? 'notes' and jsonb_typeof(p_booking->'notes') <> 'string' then
    raise exception using errcode = 'MB400', message = 'Notizen ist ungültig.';
  end if;
  if strpos(v_notes, chr(0)) > 0 or char_length(v_notes) > 1000 then
    raise exception using errcode = 'MB400', message = 'Notizen darf höchstens 1000 Zeichen enthalten.';
  end if;

  if p_booking->'reminderMinutes' is null or jsonb_typeof(p_booking->'reminderMinutes') = 'null' then
    v_reminder := null;
  elsif jsonb_typeof(p_booking->'reminderMinutes') = 'number' and (p_booking->>'reminderMinutes') in ('15', '30', '60') then
    v_reminder := (p_booking->>'reminderMinutes')::int;
  else
    raise exception using errcode = 'MB400', message = 'Die ausgewählte Erinnerung ist ungültig.';
  end if;

  if not v_all_day then
    v_start := mb_private.berlin_minute(v_day, p_booking->>'startTime', 'Beginn');
    v_end := mb_private.berlin_minute(v_day, p_booking->>'endTime', 'Ende');
    if v_end <= v_start then
      raise exception using errcode = 'MB400', message = 'Das Ende muss nach dem Beginn liegen.';
    end if;
  end if;

  v_payload := jsonb_build_object(
    'id', v_id::text,
    'date', to_char(v_day, 'YYYY-MM-DD'),
    'ownerId', v_uid::text,
    'title', v_title,
    'startMinute', v_start,
    'endMinute', v_end,
    'allDay', v_all_day,
    'location', v_location,
    'notes', v_notes,
    'reminderMinutes', v_reminder
  );

  return public.mb_book(p_resource_id::text, v_payload);
end;
$$;

create or replace function public.mb_api_cancel(p_resource_id uuid, p_date date, p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'MB401', message = 'Bitte melde dich erneut an.';
  end if;
  if not mb_private.has_calendar_access() then
    raise exception using errcode = 'MB403', message = 'Du hast keinen Zugriff auf diese Kalenderaktion.';
  end if;
  if p_resource_id is null or not exists (select 1 from public.resources where id = p_resource_id) then
    raise exception using errcode = 'MB404', message = 'Diese Ressource wurde nicht gefunden.';
  end if;
  if p_date is null or p_id is null then
    raise exception using errcode = 'MB400', message = 'Die Buchungsanfrage ist ungültig.';
  end if;
  return public.mb_cancel(p_resource_id::text, p_date, p_id, v_uid::text, mb_private.is_admin());
end;
$$;

revoke execute on function mb_private.is_admin() from public, anon;
grant execute on function mb_private.is_admin() to authenticated;
revoke execute on function mb_private.has_calendar_access() from public, anon;
grant execute on function mb_private.has_calendar_access() to authenticated;
revoke execute on function mb_private.handle_new_user() from public, anon, authenticated;
revoke execute on function mb_private.berlin_minute(date, text, text) from public, anon, authenticated;

revoke execute on function public.mb_api_read(uuid, date, int, text) from public, anon;
revoke execute on function public.mb_api_book(uuid, jsonb) from public, anon;
revoke execute on function public.mb_api_cancel(uuid, date, uuid) from public, anon;
grant execute on function public.mb_api_read(uuid, date, int, text) to authenticated;
grant execute on function public.mb_api_book(uuid, jsonb) to authenticated;
grant execute on function public.mb_api_cancel(uuid, date, uuid) to authenticated;
