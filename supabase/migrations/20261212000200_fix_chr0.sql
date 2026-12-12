-- Remove invalid chr(0) calls (PostgreSQL text rejects NUL bytes natively and chr(0) throws 0A000).

alter table public.resources drop constraint if exists resources_name_check;
alter table public.resources add constraint resources_name_check
  check (char_length(btrim(name)) between 1 and 100);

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
  if char_length(v_title) = 0 then
    raise exception using errcode = 'MB400', message = 'Titel ist ein Pflichtfeld.';
  end if;
  if char_length(v_title) > 120 then
    raise exception using errcode = 'MB400', message = 'Titel darf höchstens 120 Zeichen enthalten.';
  end if;

  v_location := coalesce(p_booking->>'location', '');
  if p_booking ? 'location' and jsonb_typeof(p_booking->'location') <> 'string' then
    raise exception using errcode = 'MB400', message = 'Ort ist ungültig.';
  end if;
  if char_length(v_location) > 120 then
    raise exception using errcode = 'MB400', message = 'Ort darf höchstens 120 Zeichen enthalten.';
  end if;

  v_notes := coalesce(p_booking->>'notes', '');
  if p_booking ? 'notes' and jsonb_typeof(p_booking->'notes') <> 'string' then
    raise exception using errcode = 'MB400', message = 'Notizen ist ungültig.';
  end if;
  if char_length(v_notes) > 1000 then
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
