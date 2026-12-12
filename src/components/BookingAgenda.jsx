import { useEffect, useId, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, useOutletContext } from 'react-router-dom'
import {
  bookingApi, bookingErrorMessage, httpStatus, useBookings, useRefreshBookings,
} from '../lib/bookingApi.js'
import { addDays, formatDate, formatMinute } from '../lib/calendarDates.js'
import { BookingQueryStatus, UnavailableBookings } from './CalendarControls.jsx'

function bookingTime({ allDay, startMinute, endMinute }) {
  return allDay ? 'Ganztägig' : `${formatMinute(startMinute)}–${formatMinute(endMinute)} Uhr`
}

function AgendaDay({ bookings, onDetail, onCancel }) {
  if (!bookings.length) return <p className="muted mb-bookings__empty">Keine Buchungen an diesem Tag.</p>

  const allDay = []
  const timed = []
  for (const booking of bookings) {
    const group = booking.allDay ? allDay : timed
    group.push(
      <li className="mb-bookings__entry" key={booking.id}>
        <p className="mb-bookings__entry-time">{bookingTime(booking)}</p>
        {booking.title ? (
          <button type="button" className="mb-bookings__detail-link" aria-haspopup="dialog" onClick={() => onDetail(booking)}>
            {booking.title}
          </button>
        ) : <p className="mb-bookings__anonymous">Belegt</p>}
        {onCancel && booking.canCancel && (
          <button
            type="button"
            className="button mb-bookings__cancel"
            aria-haspopup="dialog"
            aria-label={`„${booking.title}“ stornieren`}
            onClick={() => onCancel(booking)}
          >
            Stornieren
          </button>
        )}
      </li>,
    )
  }
  return (
    <>
      {!!allDay.length && <ul aria-label="Ganztägig" className="mb-bookings__entries mb-bookings__entries--all-day">{allDay}</ul>}
      {!!timed.length && <ul aria-label="Buchungen mit Uhrzeit" className="mb-bookings__entries">{timed}</ul>}
    </>
  )
}

function BookingDialog({ title, children, onDismiss, pending = false, dialogRef }) {
  const headingId = useId()
  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal()
  }, [dialogRef])

  return (
    <dialog
      ref={dialogRef}
      className="mb-booking-dialog"
      aria-labelledby={headingId}
      onClose={onDismiss}
      onCancel={(event) => { if (pending) event.preventDefault() }}
    >
      <h2 id={headingId}>{title}</h2>
      {children}
    </dialog>
  )
}

function BookingDetail({ resourceId, date, id, onDismiss }) {
  const dialogRef = useRef(null)
  const query = useBookings(resourceId, date, 1)
  const booking = query.data?.days[0]?.bookings.find((item) => item.id === id)

  return (
    <BookingDialog title="Buchungsdetails" onDismiss={onDismiss} dialogRef={dialogRef}>
      <BookingQueryStatus query={query} loading="Buchungsdetails werden geladen …" failure="Die Buchungsdetails konnten nicht geladen werden." />
      {query.isSuccess && (!booking ? (
        <p className="muted" role="status">Diese Buchung ist nicht mehr verfügbar.</p>
      ) : (
        <div className="mb-booking-dialog__details">
          <h3>{booking.title ?? 'Belegt'}</h3>
          <p><time dateTime={date}>{formatDate(date)}</time> · {bookingTime(booking)}</p>
          {(booking.location || booking.notes || booking.reminderMinutes) && (
            <dl>
              {booking.location && <><dt>Ort</dt><dd>{booking.location}</dd></>}
              {booking.notes && <><dt>Notizen</dt><dd className="mb-booking-dialog__notes">{booking.notes}</dd></>}
              {booking.reminderMinutes && <><dt>Erinnerung</dt><dd>{booking.reminderMinutes} Minuten vorher · Nur bei geöffneter App</dd></>}
            </dl>
          )}
        </div>
      ))}
      <div className="mb-booking-dialog__actions">
        <button type="button" className="button" autoFocus onClick={() => dialogRef.current.close()}>Schließen</button>
      </div>
    </BookingDialog>
  )
}

function CancelBooking({ resourceId, date, booking, onDismiss, onCancelled }) {
  const dialogRef = useRef(null)
  const refreshBookings = useRefreshBookings()
  const mutation = useMutation({
    mutationFn: () => bookingApi.cancel(resourceId, { date, id: booking.id }),
    onSettled: (_data, error) => {
      if (!error || httpStatus(error) === 409) void refreshBookings(resourceId, date)
    },
  })

  return (
    <BookingDialog title="Buchung stornieren?" onDismiss={onDismiss} pending={mutation.isPending} dialogRef={dialogRef}>
      <p>„{booking.title}“ · <time dateTime={date}>{formatDate(date)}</time> · {bookingTime(booking)}</p>
      {mutation.isError && <p className="error-text" role="alert">{bookingErrorMessage(mutation.error, 'Die Buchung konnte nicht storniert werden.')}</p>}
      <div className="mb-booking-dialog__actions">
        <button type="button" className="button" autoFocus disabled={mutation.isPending} onClick={() => dialogRef.current.close()}>
          Nicht stornieren
        </button>
        <button
          type="button"
          className="button primary"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate(undefined, {
            onSuccess: () => {
              dialogRef.current.close()
              onCancelled()
            },
          })}
        >
          {mutation.isPending ? 'Wird storniert …' : 'Buchung stornieren'}
        </button>
      </div>
    </BookingDialog>
  )
}

function Agenda({ resourceId, days, variant }) {
  const { date: selected, today, linkTo } = useOutletContext()
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState('')
  const agendaRef = useRef(null)
  const isWeek = variant === 'week'
  const isOverview = variant === 'overview'
  const dayPath = isWeek ? '/woche' : '/buchungen'
  const visibleDays = isOverview ? days.filter((day) => day.bookings.length) : days

  return (
    <div className={`mb-bookings mb-bookings--${variant}`} ref={agendaRef} tabIndex={-1}>
      {isOverview && <p className="mb-bookings__notice" role="status">{notice}</p>}
      {isOverview && !visibleDays.length && <p className="panel mb-bookings__zero">Keine Buchungen in dieser Woche.</p>}
      <div className="mb-bookings__days">
        {visibleDays.map(({ date, bookings }) => (
          <section className={`mb-bookings__day${date === selected ? ' is-selected' : ''}`} key={date}>
            {variant !== 'day' && (
              <h2 className="mb-bookings__day-title">
                <Link to={linkTo(dayPath, { date })} aria-current={date === selected ? 'date' : undefined}>
                  <time dateTime={date}>{formatDate(date, isWeek ? 'medium' : 'long')}</time>
                </Link>
                {date === today && <span className="mb-bookings__today">Heute</span>}
              </h2>
            )}
            {bookings && (
              <AgendaDay
                bookings={bookings}
                onDetail={(booking) => setDialog({ mode: 'detail', booking, date })}
                onCancel={isOverview ? (booking) => { setNotice(''); setDialog({ mode: 'cancel', booking, date }) } : undefined}
              />
            )}
          </section>
        ))}
      </div>
      {dialog?.mode === 'detail' && (
        <BookingDetail resourceId={resourceId} date={dialog.date} id={dialog.booking.id} onDismiss={() => setDialog(null)} />
      )}
      {dialog?.mode === 'cancel' && (
        <CancelBooking
          resourceId={resourceId}
          date={dialog.date}
          booking={dialog.booking}
          onDismiss={() => setDialog(null)}
          onCancelled={() => { setNotice('Buchung storniert.'); agendaRef.current?.focus() }}
        />
      )}
    </div>
  )
}

export default function BookingAgenda({ from, days, variant }) {
  const { resource, resourceState, bookingAvailable } = useOutletContext()
  const resourceId = resourceState === 'ready' && bookingAvailable ? resource.id : undefined
  const query = useBookings(resourceId, from, days)

  const agendaDays = query.isSuccess && resourceId
    ? query.data.days
    : variant === 'week' ? Array.from({ length: days }, (_, offset) => ({ date: addDays(from, offset) })) : null
  return (
    <>
      {!bookingAvailable ? <UnavailableBookings /> : resourceId && (
        <BookingQueryStatus query={query} loading="Buchungen werden geladen …" failure="Die Buchungen konnten nicht geladen werden." />
      )}
      {agendaDays && <Agenda key={`${resourceId}/${from}`} resourceId={resourceId} days={agendaDays} variant={variant} />}
    </>
  )
}
