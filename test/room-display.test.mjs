import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDemoBookings, demoRooms } from '../preview/raumdisplay/demoBookings.js'
import { getRoomDisplayState } from '../src/lib/roomDisplay.js'

const minute = 60_000
const openingTime = Date.UTC(2027, 0, 18, 12, 14)

const expected = {
  eg: { free: 46, soon: 10, occupied: 58, progress: 36 },
  ug: { free: 38, soon: 10, occupied: 48, progress: 40 },
  alt: { free: 50, soon: 10, occupied: 30, progress: 60 },
}

for (const [id, room] of Object.entries(demoRooms)) {
  for (const status of ['free', 'soon', 'occupied']) {
    test(`${room.name}: ${status}`, () => {
      const bookings = createDemoBookings(room, status, openingTime + 1_234)
      const state = getRoomDisplayState(bookings, openingTime + 1_234)
      assert.equal(state.status, status)
      assert.equal(state.remainingMinutes, expected[id][status])
      if (status === 'occupied') {
        assert.equal(Math.round(state.progress * 100), expected[id].progress)
        assert.equal(state.next.title, room.second.title)
      } else {
        assert.equal(state.next.title, room.first.title)
      }
    })
  }
}

test('booking boundaries update availability, countdown, and progress on one timeline', () => {
  const [first, second] = createDemoBookings(demoRooms.eg, 'free', openingTime)
  const bookings = [second, first]
  const at = (now) => getRoomDisplayState(bookings, now)

  assert.equal(at(first.start - 10 * minute - 1).status, 'free')
  assert.equal(at(first.start - 10 * minute).status, 'soon')
  assert.equal(at(first.start - 1).remainingMinutes, 1)
  assert.equal(at(first.start).status, 'occupied')
  assert.equal(at(first.start).progress, 0)
  assert.equal(at(first.start + 45 * minute).remainingMinutes, 45)
  assert.equal(at(first.start + 45 * minute).progress, 0.5)
  assert.equal(at(first.end - 1).remainingMinutes, 1)
  assert.equal(at(first.end).status, 'free')
  assert.equal(at(first.end).next, second)
  assert.equal(at(second.end).next, null)
  assert.equal(at(second.end).remainingMinutes, null)
})

test('back-to-back bookings switch directly without a free or imminent state', () => {
  const first = { title: 'Erster Termin', start: openingTime - minute, end: openingTime }
  const next = { title: 'Folgetermin', start: openingTime, end: openingTime + minute }
  const bookings = [first, next]
  assert.equal(getRoomDisplayState(bookings, openingTime - 1).current, first)
  assert.equal(getRoomDisplayState(bookings, openingTime).current, next)
  assert.equal(getRoomDisplayState(bookings, openingTime).status, 'occupied')
})
