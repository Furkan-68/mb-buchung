import test from 'node:test'
import assert from 'node:assert/strict'
import { cancelTarget, normalizeBooking, readRange } from '../supabase/functions/_shared/bookingRules.js'

const id = n => `01234567-89ab-4cde-8fed-${String(n).padStart(12, '0')}`
const ownerId = 'owner'
const date = '2028-02-29'
const input = { id: id(1), date, title: '  Probe ', notes: 'Privat', location: 'Ort', reminderMinutes: 30, allDay: false, startTime: '10:00', endTime: '11:00' }
const booking = (overrides = {}) => normalizeBooking({ ...input, ...overrides }, ownerId)

function rejects(action, status, message) {
  assert.throws(action, error => error.status === status && (!message || message.test(error.message)))
}

test('validates civil days, mandatory fields, slot bounds, and optional values', () => {
  assert.equal(booking().title, 'Probe')
  assert.equal(booking({ notes: undefined, reminderMinutes: null }).notes, '')
  for (const fields of [
    { date: '2027-02-29' }, { date: '2028-2-29' }, { date: '0000-02-29' }, { title: '' }, { title: '   ' },
    { title: 'a'.repeat(121) }, { notes: 'a'.repeat(1001) }, { location: 'a'.repeat(121) }, { reminderMinutes: 5 },
    { startTime: '' }, { endTime: '' }, { endTime: '10:00' }, { endTime: '09:59' }, { endTime: '24:00' }, { id: '' },
  ]) rejects(() => booking(fields), 400)
  assert.equal(booking({ allDay: true, startTime: undefined, endTime: undefined }).endMinute, 1440)
})

test('rejects missing and ambiguous Berlin times for either endpoint', () => {
  for (const [date, reason] of [['2027-03-28', /nicht vorhanden/], ['2027-10-31', /doppeldeutig/]]) {
    rejects(() => booking({ date, startTime: '02:30' }), 400, reason)
    rejects(() => booking({ date, startTime: '00:30', endTime: '02:30' }), 400, reason)
    assert.equal(booking({ date, startTime: '01:59', endTime: '03:00' }).endMinute, 180)
  }
})

test('rejects NUL and isolated UTF-16 surrogates in each text field', () => {
  for (const field of ['title', 'location', 'notes']) {
    for (const character of ['\0', '\uD800', '\uDC00']) {
      rejects(() => booking({ [field]: `Probe ${character}` }), 400, /ungültige Zeichen/)
    }
    assert.equal(booking({ [field]: 'Probe 📅' })[field], 'Probe 📅')
  }
})

test('validates cancellation targets and normalizes UUIDs', () => {
  assert.deepEqual(cancelTarget({ date, id: id(1).toUpperCase() }), { date, id: id(1) })
  rejects(() => cancelTarget({ date: '2027-02-29', id: id(1) }), 400)
})

test('bounds read ranges and generates inclusive civil dates', () => {
  assert.deepEqual(readRange({ from: '2028-02-28', days: 3, mode: 'bookings' }).dates, ['2028-02-28', date, '2028-03-01'])
  assert.equal(readRange({ from: date, days: 42, mode: 'counts' }).dates.length, 42)
  for (const [days, mode] of [[43, 'counts'], [8, 'bookings'], [0, 'counts'], [1.1, 'counts'], [1, 'other']]) {
    rejects(() => readRange({ from: date, days, mode }), 400)
  }
  rejects(() => readRange({ from: '9999-12-31', days: 2, mode: 'bookings' }), 400)
})
