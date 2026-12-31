const minute = 60_000
const soonWindow = 10 * minute

export const roomStatusLabels = { free: 'Frei', soon: 'Bald belegt', occupied: 'Belegt' }

// Booking times and now are Unix timestamps in milliseconds. End times are exclusive.
export function getRoomDisplayState(bookings, now) {
  let current = null
  let next = null

  for (const booking of bookings) {
    if (booking.start > now) {
      if (!next || booking.start < next.start) next = booking
    } else if (now < booking.end && (!current || booking.start < current.start)) {
      current = booking
    }
  }

  if (current) {
    const elapsed = now - current.start
    const duration = current.end - current.start
    return {
      status: 'occupied', current, next,
      remainingMinutes: Math.ceil((current.end - now) / minute),
      elapsedMinutes: Math.floor(elapsed / minute),
      durationMinutes: Math.ceil(duration / minute),
      progress: elapsed / duration,
    }
  }

  const remaining = next ? next.start - now : null
  return {
    status: remaining !== null && remaining <= soonWindow ? 'soon' : 'free',
    current, next,
    remainingMinutes: remaining === null ? null : Math.ceil(remaining / minute),
  }
}
