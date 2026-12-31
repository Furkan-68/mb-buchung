import signetUrl from '../assets/mb/signet.png'
import { getRoomDisplayState, roomStatusLabels } from '../lib/roomDisplay.js'
import RoomDisplayIcon from './RoomDisplayIcon.jsx'
import './room-display.css'

const timeZone = 'Europe/Berlin'
const clock = new Intl.DateTimeFormat('de-DE', { timeZone, timeStyle: 'short' })
const date = new Intl.DateTimeFormat('de-DE', { timeZone, dateStyle: 'full' })
const shortDate = new Intl.DateTimeFormat('de-DE', { timeZone, day: '2-digit', month: '2-digit' })

function formatTime(timestamp, referenceDay) {
  const time = clock.format(timestamp)
  return date.format(timestamp) === referenceDay ? time : `${shortDate.format(timestamp)}, ${time}`
}

function BookingTime({ booking, today, className }) {
  const { start, end } = booking
  const startDay = date.format(start)
  return (
    <p className={className}>
      <time dateTime={new Date(start).toISOString()}>{formatTime(start, today)}</time>
      –<wbr />
      <time dateTime={new Date(end).toISOString()}>{formatTime(end, startDay)}</time> Uhr
    </p>
  )
}

function DisplayHeader({ room, now, today }) {
  return (
    <header className="room-display__header">
      <div className="room-display__identity">
        <p className="room-display__brand">
          <span className="mb-signet"><img src={signetUrl} alt="" /></span>
          Mecmua Bochum
        </p>
        <h1 className="room-display__heading">{room}</h1>
      </div>
      <div className="room-display__clock">
        <time dateTime={new Date(now).toISOString()}>{clock.format(now)}</time>
        <p>{today}</p>
      </div>
    </header>
  )
}

function NextBooking({ booking, today }) {
  return (
    <section className="room-display__next">
      <RoomDisplayIcon name="calendar" />
      <div className="room-display__next-copy">
        <h2 className="room-display__eyebrow">Als Nächstes</h2>
        <p className="room-display__next-title">{booking?.title ?? 'Keine weitere Veranstaltung'}</p>
      </div>
      {booking && <BookingTime booking={booking} today={today} className="room-display__next-time" />}
    </section>
  )
}

function BookingProgress({ state: { progress, elapsedMinutes, durationMinutes } }) {
  return (
    <div className="room-display__progress">
      <progress value={progress} aria-label="Veranstaltungsfortschritt" />
      <div className="room-display__progress-label">
        <p>{elapsedMinutes} von {durationMinutes} Min. vergangen</p>
        <p>{Math.round(progress * 100)} %</p>
      </div>
    </div>
  )
}

export default function RoomDisplay({ room, bookings, now }) {
  const state = getRoomDisplayState(bookings, now)
  const { status, current, next, remainingMinutes } = state
  const today = date.format(now)

  return (
    <div className="room-display-frame">
      <main className="room-display">
        <DisplayHeader room={room} now={now} today={today} />
        <section className="room-display__status" data-status={status}>
          <div className="room-display__status-heading">
            <RoomDisplayIcon name={status} />
            <h2 className="room-display__heading" aria-live="polite">{roomStatusLabels[status]}</h2>
          </div>
          <div className="room-display__details">
            <div className="room-display__event">
              <p className="room-display__eyebrow">{current ? 'Läuft jetzt' : 'Raumverfügbarkeit'}</p>
              <p className="room-display__heading room-display__event-title">
                {current ? current.title : next ? `Frei bis ${formatTime(next.start, today)} Uhr` : 'Frei'}
              </p>
              {current ? <BookingTime booking={current} today={today} /> : <p>Aktuell keine Veranstaltung</p>}
            </div>
            {remainingMinutes !== null && (
              <div className="room-display__countdown">
                <p>{remainingMinutes} Min.</p>
                <p>{current ? 'verbleibend' : 'bis zum Beginn'}</p>
              </div>
            )}
          </div>
          {current && <BookingProgress state={state} />}
        </section>
        <NextBooking booking={next} today={today} />
      </main>
    </div>
  )
}
