create extension if not exists btree_gist with schema extensions;
set search_path = pg_catalog, public, extensions;

create schema mb_private;
revoke all on schema mb_private from public, anon, authenticated, service_role;

create table mb_private.booking (
  resource_id text not null,
  booking_date date not null check (booking_date between date '0001-01-01' and date '9999-12-31'),
  id uuid not null,
  owner_id text not null,
  title text not null check (char_length(title) between 1 and 120),
  start_minute int not null,
  end_minute int not null,
  all_day boolean not null,
  location text not null check (char_length(location) <= 120),
  notes text not null check (char_length(notes) <= 1000),
  reminder_minutes int check (reminder_minutes in (15, 30, 60)),
  status text not null default 'booked' check (status in ('booked', 'cancelled')),
  primary key (resource_id, booking_date, id),
  check (0 <= start_minute and start_minute < end_minute and end_minute <= 1440),
  check (case when all_day then start_minute = 0 and end_minute = 1440 else end_minute < 1440 end),
  constraint mb_no_overlap exclude using gist (
    resource_id with =,
    booking_date with =,
    int4range(start_minute, end_minute, '[)') with &&
  ) where (status = 'booked')
);

create index mb_active_booking_order
  on mb_private.booking (resource_id, booking_date, start_minute, id) where status = 'booked';

alter table mb_private.booking enable row level security;
revoke all on table mb_private.booking from public, anon, authenticated, service_role;
reset search_path;

create function mb_private.booking_view(p_row mb_private.booking, p_user_id text, p_is_admin boolean)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p_row.id, 'date', to_char(p_row.booking_date, 'YYYY-MM-DD'),
    'startMinute', p_row.start_minute, 'endMinute', p_row.end_minute, 'allDay', p_row.all_day
  ) || case when p_is_admin or p_row.owner_id = p_user_id then jsonb_build_object(
    'title', p_row.title, 'location', p_row.location, 'notes', p_row.notes,
    'reminderMinutes', p_row.reminder_minutes, 'canCancel', true, 'isOwn', p_row.owner_id = p_user_id
  ) else '{}'::jsonb end;
$$;

create function public.mb_book(p_resource_id text, p_booking jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_day date := (p_booking->>'date')::date;
  v_new mb_private.booking := row(
    p_resource_id, v_day, (p_booking->>'id')::uuid, p_booking->>'ownerId', p_booking->>'title',
    (p_booking->>'startMinute')::int, (p_booking->>'endMinute')::int, (p_booking->>'allDay')::boolean,
    p_booking->>'location', p_booking->>'notes', (p_booking->>'reminderMinutes')::int, 'booked'
  );
  v_row mb_private.booking;
begin
  -- Serialize same-day mutations before taking the read snapshot at READ COMMITTED.
  perform pg_advisory_xact_lock(hashtextextended('mb:' || p_resource_id || ':' || to_char(v_day, 'YYYY-MM-DD'), 0));
  select * into v_row from mb_private.booking
    where resource_id = p_resource_id and booking_date = v_day and id = v_new.id;

  if found then
    if v_row is distinct from v_new then
      raise exception using errcode = 'MB409', message = 'booking_id_used';
    end if;
  else
    insert into mb_private.booking select (v_new).* returning * into v_row;
  end if;
  return mb_private.booking_view(v_row, v_row.owner_id, false) || jsonb_build_object('status', v_row.status);
end;
$$;

create function public.mb_cancel(p_resource_id text, p_date date, p_id uuid, p_user_id text, p_is_admin boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_row mb_private.booking;
begin
  perform pg_advisory_xact_lock(hashtextextended('mb:' || p_resource_id || ':' || to_char(p_date, 'YYYY-MM-DD'), 0));
  select * into v_row from mb_private.booking
    where resource_id = p_resource_id and booking_date = p_date and id = p_id;

  if not found then
    raise exception using errcode = 'MB404', message = 'booking_not_found';
  end if;
  if v_row.owner_id is distinct from p_user_id and p_is_admin is not true then
    raise exception using errcode = 'MB403', message = 'booking_forbidden';
  end if;
  if v_row.status = 'booked' then
    update mb_private.booking set status = 'cancelled'
      where resource_id = p_resource_id and booking_date = p_date and id = p_id;
  end if;
  return jsonb_build_object('id', v_row.id, 'status', 'cancelled');
end;
$$;

create function public.mb_read(p_resource_id text, p_from date, p_days int, p_mode text, p_user_id text, p_is_admin boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_days jsonb;
begin
  if p_mode = 'counts' then
    select jsonb_agg(jsonb_build_object('date', to_char(p_from + d.i, 'YYYY-MM-DD'),
      'count', coalesce(b.total, 0)) order by d.i) into v_days
    from generate_series(0, p_days - 1) as d(i)
    left join (
      select booking_date, count(*) as total from mb_private.booking
      where resource_id = p_resource_id and booking_date between p_from and p_from + (p_days - 1)
        and status = 'booked'
      group by booking_date
    ) as b on b.booking_date = p_from + d.i;
  else
    select jsonb_agg(jsonb_build_object('date', to_char(p_from + d.i, 'YYYY-MM-DD'),
      'bookings', coalesce(b.bookings, '[]'::jsonb)) order by d.i) into v_days
    from generate_series(0, p_days - 1) as d(i)
    left join (
      select booking_date,
        jsonb_agg(mb_private.booking_view(b, p_user_id, p_is_admin) order by start_minute, id) as bookings
      from mb_private.booking as b
      where resource_id = p_resource_id and booking_date between p_from and p_from + (p_days - 1)
        and status = 'booked'
      group by booking_date
    ) as b on b.booking_date = p_from + d.i;
  end if;
  return jsonb_build_object('days', v_days);
end;
$$;

revoke execute on function mb_private.booking_view(mb_private.booking, text, boolean) from public, anon, authenticated, service_role;
revoke execute on function public.mb_book(text, jsonb) from public, anon, authenticated;
revoke execute on function public.mb_cancel(text, date, uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.mb_read(text, date, int, text, text, boolean) from public, anon, authenticated;
grant execute on function public.mb_book(text, jsonb) to service_role;
grant execute on function public.mb_cancel(text, date, uuid, text, boolean) to service_role;
grant execute on function public.mb_read(text, date, int, text, text, boolean) to service_role;
