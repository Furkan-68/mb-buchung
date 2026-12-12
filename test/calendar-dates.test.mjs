import test from 'node:test'
import assert from 'node:assert/strict'
import { addMonths, berlinToday, berlinZone, isCivilDate, isoWeek, isReminderVisible, monthGrid, startOfWeek } from '../src/lib/calendarDates.js'

test('puts 29 February 2028 on Tuesday and rejects impossible leap dates', () => {
  const grid = monthGrid('2028-02-29', true)
  const index = grid.findIndex(({ date }) => date === '2028-02-29')
  assert.notEqual(index, -1)
  assert.equal(index % 7, 1)
  assert.equal(grid[index].inMonth, true)
  assert.equal(isCivilDate('2028-02-29'), true)
  assert.equal(isCivilDate('2027-02-29'), false)
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29')
  assert.equal(addMonths('0001-01-01', -1), null)
  assert.deepEqual(monthGrid('9999-12-01', true).at(-1), { date: null, inMonth: false })
})

test('keeps weeks Monday based across the ISO year boundary', () => {
  assert.equal(startOfWeek('2027-01-03'), '2026-12-28')
  assert.equal(isoWeek('2027-01-03'), 53)
  assert.equal(isoWeek('2027-01-04'), 1)
})

test('uses Berlin rather than the browser zone for date and zone labels', () => {
  assert.equal(berlinToday(Date.parse('2027-06-30T22:00:00Z')), '2027-07-01')
  assert.equal(berlinToday(Date.parse('2027-06-30T21:59:59Z')), '2027-06-30')
  assert.equal(berlinZone('2027-01-03', '10:00'), 'MEZ')
  assert.equal(berlinZone('2027-07-03', '10:00'), 'MESZ')
  assert.equal(berlinZone('2027-03-28', '02:30'), '')
  assert.equal(berlinZone('2027-10-31', '02:30'), '')
})

test('reminds only the owner during the real-time window, including across clock shifts', () => {
  const booking = { date: '2027-03-28', startMinute: 3 * 60 + 15, reminderMinutes: 30, isOwn: true }
  const visible = (instant, fields) => isReminderVisible({ ...booking, ...fields }, Date.parse(instant))
  assert.equal(visible('2027-03-28T00:44:59Z'), false)
  assert.equal(visible('2027-03-28T00:45:00Z'), true)
  assert.equal(visible('2027-03-28T01:14:59Z'), true)
  assert.equal(visible('2027-03-28T01:15:00Z'), false)
  assert.equal(visible('2027-03-28T00:55:00Z', { isOwn: false }), false)
  assert.equal(visible('2027-03-28T00:55:00Z', { reminderMinutes: null }), false)
  assert.equal(visible('2028-02-28T22:30:00Z', { date: '2028-02-29', startMinute: 0 }), true)
})
