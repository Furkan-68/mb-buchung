const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000
const berlin = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export class RuleError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function invalid(message) {
  throw new RuleError(400, message)
}

function civilDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    invalid('Bitte ein gültiges Datum angeben.')
  }
  const instant = Date.parse(`${value}T00:00:00Z`)
  if (!Number.isFinite(instant) || new Date(instant).toISOString().slice(0, 10) !== value) {
    invalid('Bitte ein gültiges Datum angeben.')
  }
  return instant
}

function uuid(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    invalid('Die Buchungskennung ist ungültig.')
  }
  return value.toLowerCase()
}

function text(value, label, max, required = false) {
  if (value === undefined && !required) return ''
  if (typeof value !== 'string') invalid(`${label} ist ungültig.`)
  if (value.includes('\0') || !value.isWellFormed()) invalid(`${label} enthält ungültige Zeichen.`)
  if (required) value = value.trim()
  if (required && !value.length) invalid(`${label} ist ein Pflichtfeld.`)
  if (value.length > max) invalid(`${label} darf höchstens ${max} Zeichen enthalten.`)
  return value
}

function localStamp(instant) {
  const parts = Object.fromEntries(berlin.formatToParts(instant).map(({ type, value }) => [type, value]))
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

function berlinOffsets(day) {
  const offsets = new Set()
  for (const instant of [day - DAY_MS, day, day + 12 * HOUR_MS, day + 2 * DAY_MS]) {
    const offset = Date.parse(`${localStamp(instant)}Z`) - instant
    if (Number.isFinite(offset)) offsets.add(offset)
  }
  return offsets
}

function timeOfDay(date, day, value, label, offsets) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    invalid(`Bitte ${label} als Uhrzeit im Format HH:mm angeben.`)
  }
  const minute = Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  const wallTime = day + minute * MINUTE_MS
  let matches = 0
  for (const offset of offsets) {
    if (localStamp(wallTime - offset) === `${date}T${value}`) matches += 1
  }
  if (matches !== 1) {
    invalid(`${label} (${value} Uhr) ist in Europe/Berlin wegen der Zeitumstellung ${matches ? 'doppeldeutig' : 'nicht vorhanden'}. Bitte eine andere Uhrzeit wählen.`)
  }
  return minute
}

export function normalizeBooking(args, ownerId) {
  const { id, date, title, startTime, endTime, allDay, location, notes, reminderMinutes } = args ?? {}
  const day = civilDate(date)
  if (typeof allDay !== 'boolean') invalid('Bitte angeben, ob die Buchung ganztägig ist.')
  if (reminderMinutes !== null && ![15, 30, 60].includes(reminderMinutes)) {
    invalid('Die ausgewählte Erinnerung ist ungültig.')
  }
  const booking = {
    id: uuid(id), date, title: text(title, 'Titel', 120, true),
    startMinute: 0, endMinute: 1440, allDay,
    location: text(location, 'Ort', 120), notes: text(notes, 'Notizen', 1000),
    reminderMinutes, ownerId,
  }
  if (!allDay) {
    const offsets = berlinOffsets(day)
    booking.startMinute = timeOfDay(date, day, startTime, 'Beginn', offsets)
    booking.endMinute = timeOfDay(date, day, endTime, 'Ende', offsets)
    if (booking.endMinute <= booking.startMinute) invalid('Das Ende muss nach dem Beginn liegen.')
  }
  return booking
}

export function cancelTarget(args) {
  const { date, id } = args ?? {}
  civilDate(date)
  return { date, id: uuid(id) }
}

export function readRange(args) {
  const { from, days, mode } = args ?? {}
  const first = civilDate(from)
  if (mode !== 'counts' && mode !== 'bookings') invalid('Die Kalenderansicht ist ungültig.')
  const limit = mode === 'counts' ? 42 : 7
  if (!Number.isInteger(days) || days < 1 || days > limit) invalid(`Bitte 1 bis ${limit} Tage anfragen.`)
  if (first + (days - 1) * DAY_MS > Date.parse('9999-12-31T00:00:00Z')) {
    invalid('Der Zeitraum liegt außerhalb des Kalenders.')
  }
  return { mode, dates: Array.from({ length: days }, (_, index) => new Date(first + index * DAY_MS).toISOString().slice(0, 10)) }
}
