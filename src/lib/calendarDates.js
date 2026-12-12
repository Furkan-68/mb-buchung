const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const MIN_DATE = '0001-01-01'
const MAX_DATE = '9999-12-31'
const timeZone = 'Europe/Berlin'
const berlinClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const monthFormat = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const dayFormats = {
  long: new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', dateStyle: 'full' }),
  medium: new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }),
}
const zoneFormat = new Intl.DateTimeFormat('de-DE', { timeZone, timeZoneName: 'short' })
const utc = day => Date.parse(`${day}T00:00:00Z`)
const iso = ms => new Date(ms).toISOString().split('T', 1)[0]
const pad = n => String(n).padStart(2, '0')
const visibleISO = ms => ms < utc(MIN_DATE) || ms > utc(MAX_DATE) ? null : iso(ms)
const mondayIndex = ms => (new Date(ms).getUTCDay() + 6) % 7

export function isCivilDate(value) {
  if (typeof value !== 'string' || value < MIN_DATE || value > MAX_DATE || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const ms = utc(value)
  return Number.isFinite(ms) && iso(ms) === value
}

export function addDays(day, offset) {
  return visibleISO(utc(day) + offset * DAY_MS)
}

export function startOfMonth(day) {
  return `${day.slice(0, 7)}-01`
}

export function addMonths(day, offset) {
  const start = new Date(utc(startOfMonth(day)))
  start.setUTCMonth(start.getUTCMonth() + offset)
  const month = visibleISO(+start)
  if (!month) return null
  start.setUTCMonth(start.getUTCMonth() + 1, 0)
  return `${month.slice(0, 7)}-${pad(Math.min(dayNumber(day), start.getUTCDate()))}`
}

export function startOfWeek(day) {
  const ms = utc(day)
  return iso(ms - mondayIndex(ms) * DAY_MS)
}

export function isoWeek(day) {
  const ms = utc(day)
  const thursday = ms + (3 - mondayIndex(ms)) * DAY_MS
  const first = new Date(thursday)
  first.setUTCMonth(0, 1)
  return 1 + Math.floor((thursday - +first) / (7 * DAY_MS))
}

export function weekPeriod(date) {
  const from = startOfWeek(date)
  const days = Math.min(7, (utc(MAX_DATE) - utc(from)) / DAY_MS + 1)
  const last = addDays(from, days - 1)
  return {
    from,
    days,
    previous: addDays(date, -7),
    next: last === MAX_DATE ? null : addDays(date, 7) ?? MAX_DATE,
    caption: `KW ${isoWeek(from)} · ${formatDate(from, 'short')} – ${formatDate(last, 'short')}`,
  }
}

export function dayNumber(day) {
  return Number(day.slice(8, 10))
}

export function monthGrid(day, fixed = false) {
  const first = utc(startOfMonth(day))
  const end = new Date(first)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  const lead = mondayIndex(first)
  const days = end.getUTCDate()
  const start = first - lead * DAY_MS
  const count = fixed ? 42 : Math.ceil((lead + days) / 7) * 7
  return Array.from({ length: count }, (_, i) => ({
    date: visibleISO(start + i * DAY_MS), inMonth: i >= lead && i < lead + days,
  }))
}

export function monthTitle(day) { return monthFormat.format(utc(day)) }

export function formatDate(day, width = 'long') {
  if (width === 'short') return `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`
  return dayFormats[width].format(utc(day))
}

export function formatMinute(minute) { return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}` }

function berlinStamp(instant) {
  const parts = Object.fromEntries(berlinClock.formatToParts(instant).map(({ type, value }) => [type, value]))
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

export function berlinToday(now = Date.now()) { return berlinStamp(now).slice(0, 10) }

function berlinInstant(day, time) {
  if (!isCivilDate(day) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
  const midnight = utc(day)
  const wall = `${day}T${time}`
  const wallAsUTC = Date.parse(`${wall}Z`)
  let found = null
  for (const sample of [midnight - DAY_MS, midnight, midnight + DAY_MS / 2, midnight + 2 * DAY_MS]) {
    const offset = Date.parse(`${berlinStamp(sample)}Z`) - sample
    const candidate = wallAsUTC - offset
    if (!Number.isFinite(candidate) || candidate === found || berlinStamp(candidate) !== wall) continue
    if (found !== null) return null
    found = candidate
  }
  return found
}

export function berlinZone(day, time) {
  const instant = berlinInstant(day, time)
  return instant === null ? '' : zoneFormat.formatToParts(instant).find(part => part.type === 'timeZoneName').value
}

export function isReminderVisible(booking, now) {
  if (!booking.isOwn || !booking.reminderMinutes) return false
  const start = berlinInstant(booking.date, formatMinute(booking.startMinute))
  return start !== null && now < start && now >= start - booking.reminderMinutes * MINUTE_MS
}
