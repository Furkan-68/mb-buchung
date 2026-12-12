import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'

const database = new URL(process.env.MB_TEST_DB_URL ?? '')
assert.ok(['postgres:', 'postgresql:'].includes(database.protocol) &&
  ['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) && database.port === '54322' &&
  !database.search && !database.hash, 'MB_TEST_DB_URL must name the isolated loopback database on port 54322')
// Pass a numeric loopback address and explicit options: no connection-string or PGHOST fallback.
const connection = {
  host: database.hostname === '[::1]' ? '::1' : '127.0.0.1', port: 54322,
  database: decodeURIComponent(database.pathname.slice(1)), user: decodeURIComponent(database.username),
  password: decodeURIComponent(database.password), max: 1, connect_timeout: 5,
}
assert.ok(connection.database && connection.user, 'MB_TEST_DB_URL needs a database and user')

const date = '2028-02-29'
const owner = 'owner'
const member = 'member'
const admin = 'admin'
const booking = (overrides = {}) => ({
  id: randomUUID(), date, ownerId: owner, title: 'Probe', startMinute: 600, endMinute: 660,
  allDay: false, location: 'Ort', notes: 'Privat', reminderMinutes: null, ...overrides,
})

function fixture(t) {
  const resource = `mb_test_${randomUUID()}`
  const otherResource = `${resource}_other`
  const db = postgres(connection)
  const other = postgres(connection)
  t.after(async () => {
    try {
      await db`delete from mb_private.booking where resource_id in (${resource}, ${otherResource})`
    } finally {
      await Promise.all([db.end({ timeout: 5 }), other.end({ timeout: 5 })])
    }
  })
  return { resource, otherResource, db, other }
}

const book = async (db, resource, input) =>
  (await db`select public.mb_book(${resource}, ${db.json(input)}) as value`)[0].value
const cancel = async (db, resource, id, user = owner, isAdmin = false) =>
  (await db`select public.mb_cancel(${resource}, ${date}::date, ${id}::uuid, ${user}, ${isAdmin}) as value`)[0].value
const read = async (db, resource, { from = date, days = 1, mode = 'counts', user = member, isAdmin = false } = {}) =>
  (await db`select public.mb_read(${resource}, ${from}::date, ${days}::int, ${mode}, ${user}, ${isAdmin}) as value`)[0].value
const insert = (db, resource, input) => db`
  insert into mb_private.booking (resource_id, booking_date, id, owner_id, title, start_minute, end_minute, all_day, location, notes)
  values (${resource}, ${input.date}, ${input.id}, ${input.ownerId}, ${input.title}, ${input.startMinute},
    ${input.endMinute}, ${input.allDay}, ${input.location}, ${input.notes})`
const rows = (db, resource) => db`select id, status, xmin::text as version from mb_private.booking where resource_id = ${resource}`

async function race(db, other, first, second) {
  const [{ pid }] = await other`select pg_backend_pid() as pid`
  let contender
  try {
    const winner = await db.begin(async tx => {
      const value = await first(tx)
      contender = Promise.allSettled([second(other)])
      // Prove the second session attempted its write before the first transaction committed.
      for (let i = 0; i < 100; i++) {
        const [{ blocked }] = await tx`select pg_backend_pid() = any(pg_blocking_pids(${pid})) as blocked, pg_sleep(0.01)`
        if (blocked) return value
      }
      assert.fail('second session did not wait for the first transaction')
    })
    return [winner, (await contender)[0]]
  } finally {
    await contender
  }
}

const overlap = { code: '23P01', constraint_name: 'mb_no_overlap' }

test('concurrent booking RPCs commit exactly one conflicting leap-day slot', async t => {
  const { db, other, resource, otherResource } = fixture(t)
  const input = booking()
  const [winner, loser] = await race(db, other, tx => book(tx, resource, input), tx => book(tx, resource, booking()))
  assert.equal(winner.id, input.id)
  assert.equal(loser.status, 'rejected')
  assert.equal(loser.reason.code, overlap.code)
  assert.equal(loser.reason.constraint_name, overlap.constraint_name)
  assert.deepEqual(await read(db, resource), { days: [{ date, count: 1 }] })
  await assert.rejects(book(db, resource, booking({ allDay: true, startMinute: 0, endMinute: 1440 })), overlap)
  const adjacent = booking({ startMinute: 660, endMinute: 720 })
  assert.equal((await book(db, resource, adjacent)).id, adjacent.id)
  assert.equal((await book(db, otherResource, input)).id, input.id)
  assert.equal((await cancel(db, resource, input.id)).status, 'cancelled')
  const replacement = booking()
  assert.equal((await book(db, resource, replacement)).id, replacement.id)
  assert.deepEqual(await read(db, resource), { days: [{ date, count: 2 }] })
  await assert.rejects(book(db, resource, input), { code: 'MB409', message: 'booking_id_used' })
})

test('the exclusion constraint also blocks a parallel direct INSERT', async t => {
  const { db, other, resource } = fixture(t)
  const input = booking({ allDay: true, startMinute: 0, endMinute: 1440 })
  const [, loser] = await race(db, other, tx => insert(tx, resource, input), tx => insert(tx, resource, booking()))
  assert.equal(loser.status, 'rejected')
  assert.equal(loser.reason.code, overlap.code)
  assert.equal(loser.reason.constraint_name, overlap.constraint_name)
  assert.deepEqual((await rows(db, resource)).map(row => row.id), [input.id])
})

test('identical concurrent replays return the original; other content or owners cannot replace it', async t => {
  const { db, other, resource } = fixture(t)
  const input = booking()
  const [winner, replay] = await race(db, other, tx => book(tx, resource, input), tx => book(tx, resource, input))
  const expected = { id: input.id, date, startMinute: 600, endMinute: 660, allDay: false,
    title: 'Probe', location: 'Ort', notes: 'Privat', reminderMinutes: null, canCancel: true, isOwn: true, status: 'booked' }
  assert.deepEqual(winner, expected)
  assert.deepEqual(replay, { status: 'fulfilled', value: expected })
  const stored = await rows(db, resource)
  assert.deepEqual(stored.map(row => row.id), [input.id])
  assert.deepEqual(await book(db, resource, input), expected)
  for (const change of [{ notes: 'Geändert' }, { ownerId: member }, { reminderMinutes: 15 }]) {
    await assert.rejects(book(db, resource, { ...input, ...change }), { code: 'MB409', message: 'booking_id_used' })
  }
  assert.deepEqual(await rows(db, resource), stored)
})

test('only owner and admin can cancel, including idempotent repeats', async t => {
  const { db, resource } = fixture(t)
  const first = booking()
  await book(db, resource, first)
  await assert.rejects(cancel(db, resource, randomUUID()), { code: 'MB404', message: 'booking_not_found' })
  await assert.rejects(cancel(db, resource, first.id, member), { code: 'MB403', message: 'booking_forbidden' })
  const cancelled = { id: first.id, status: 'cancelled' }
  assert.deepEqual(await cancel(db, resource, first.id, admin, true), cancelled)
  const stored = await rows(db, resource)
  assert.deepEqual(await cancel(db, resource, first.id), cancelled)
  assert.deepEqual(await rows(db, resource), stored)
  await assert.rejects(cancel(db, resource, first.id, member), { code: 'MB403', message: 'booking_forbidden' })
  const second = booking()
  await book(db, resource, second)
  assert.deepEqual(await cancel(db, resource, second.id), { id: second.id, status: 'cancelled' })
})

test('reads complete and sort days, omit cancelled rows and expose exact role-specific fields', async t => {
  const { db, resource, otherResource } = fixture(t)
  const late = booking({ reminderMinutes: 30 })
  const early = booking({ startMinute: 420, endMinute: 480 })
  const cancelled = booking({ startMinute: 660, endMinute: 720 })
  for (const input of [late, early, cancelled, booking({ date: '2028-02-27' }), booking({ date: '2028-03-02' })]) {
    await book(db, resource, input)
  }
  await book(db, otherResource, booking())
  await cancel(db, resource, cancelled.id)
  const range = { from: '2028-02-28', days: 3 }
  assert.deepEqual(await read(db, resource, range), { days: [
    { date: range.from, count: 0 }, { date, count: 2 }, { date: '2028-03-01', count: 0 },
  ] })
  for (const [user, isAdmin] of [[member, false], [owner, false], [admin, true]]) {
    const projections = [early, late].map(input => {
      const { id, date, startMinute, endMinute, allDay, title, location, notes, reminderMinutes } = input
      const visible = { id, date, startMinute, endMinute, allDay }
      return user === owner || isAdmin
        ? { ...visible, title, location, notes, reminderMinutes, canCancel: true, isOwn: user === owner }
        : visible
    })
    assert.deepEqual(await read(db, resource, { ...range, mode: 'bookings', user, isAdmin }), { days: [
      { date: range.from, bookings: [] }, { date, bookings: projections }, { date: '2028-03-01', bookings: [] },
    ] })
  }
})

test('anonymous and authenticated roles cannot use the table or RPCs; service role only gets RPCs', async t => {
  const { db, resource } = fixture(t)
  const input = booking()
  const table = tx => tx`select * from mb_private.booking where resource_id = ${resource}`
  const create = tx => book(tx, resource, input)
  const count = tx => read(tx, resource)
  const remove = tx => cancel(tx, resource, input.id)
  const asRole = (role, query) => db.begin(async tx => {
    await tx`set local role ${tx(role)}`
    return query(tx)
  })
  for (const role of ['anon', 'authenticated']) {
    for (const query of [table, create, count, remove]) {
      await assert.rejects(asRole(role, query), { code: '42501' })
    }
  }
  await assert.rejects(asRole('service_role', table), { code: '42501' })
  assert.equal((await asRole('service_role', create)).id, input.id)
  assert.deepEqual(await asRole('service_role', count), { days: [{ date, count: 1 }] })
  assert.deepEqual(await asRole('service_role', remove), { id: input.id, status: 'cancelled' })
})
