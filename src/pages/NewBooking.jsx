import { useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import MonthGrid from '../components/MonthGrid.jsx'
import ResourceSelect from '../components/ResourceSelect.jsx'
import { bookingApi, bookingErrorMessage, bookingNotConfigured, httpStatus, useRefreshBookings } from '../lib/bookingApi.js'
import { addMonths, berlinZone, formatDate, monthTitle, startOfMonth } from '../lib/calendarDates.js'
import '../booking-form.css'

const returnRoutes = ['/', '/monat', '/woche', '/buchungen']
const zoneNames = { MEZ: 'Mitteleuropäische Zeit (MEZ)', MESZ: 'Mitteleuropäische Sommerzeit (MESZ)' }
const icons = {
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4m8-4v4M3 10h18" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5h5" /></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  bell: <path d="M9 19a3 3 0 0 0 6 0M5 10a7 7 0 1 1 14 0c0 5 2 6 2 6H3s2-1 2-6Z" />,
  check: <path d="m4 12 5 5L20 6" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  previous: <path d="m15 4-8 8 8 8" />,
  next: <path d="m9 4 8 8-8 8" />,
}

function FormIcon({ name }) {
  return (
    <svg className="booking-form-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  )
}

function DatePicker({ month, selected, today, onMonthChange, onSelect }) {
  const previous = addMonths(month, -1)
  const next = addMonths(month, 1)
  return (
    <>
      <div className="booking-form-month-bar">
        <p aria-live="polite">{monthTitle(month)}</p>
        <button type="button" className="button booking-form-icon-button" aria-label="Voriger Monat"
          disabled={!previous} onClick={() => onMonthChange(previous)}>
          <FormIcon name="previous" />
        </button>
        <button type="button" className="button booking-form-icon-button" aria-label="Nächster Monat"
          disabled={!next} onClick={() => onMonthChange(next)}>
          <FormIcon name="next" />
        </button>
      </div>
      <MonthGrid date={month} selected={selected} today={today} onSelect={onSelect} variant="picker" />
      <p className="booking-form-picked-date" aria-live="polite">{formatDate(selected)}</p>
    </>
  )
}

function previewTime(start, end, startZone, endZone) {
  if (start && end) {
    if (startZone === endZone) return `${start}–${end} Uhr${startZone ? ` (${startZone})` : ''}`
    return `${zonedTime(start, startZone)} – ${zonedTime(end, endZone)}`
  }
  if (start) return `Beginn: ${zonedTime(start, startZone)}`
  if (end) return `Ende: ${zonedTime(end, endZone)}`
  return 'Noch keine Uhrzeit gewählt'
}

function zonedTime(time, zone) {
  return `${time} Uhr${zone ? ` (${zone})` : ''}`
}

function BookingPreview({ draft, date, resource, startZone, endZone }) {
  return (
    <section className="booking-form-card booking-form-preview" aria-labelledby="booking-preview-title">
      <div className="booking-form-card-heading">
        <h2 id="booking-preview-title">Terminübersicht</h2>
        <span className="booking-form-badge">Entwurf</span>
      </div>
      <div className="booking-form-preview-content">
        <h3>{draft.title.trim() || 'Ohne Titel'}</h3>
        <p><FormIcon name="calendar" /> <time dateTime={date}>{formatDate(date)}</time></p>
        <p><FormIcon name="clock" /> {draft.allDay ? 'Ganztägig' : previewTime(draft.startTime, draft.endTime, startZone, endZone)}</p>
        {resource && <p className="booking-form-preview-detail"><strong>Ressource:</strong> {resource.name}</p>}
        {draft.location.trim() && <p><FormIcon name="pin" /> {draft.location}</p>}
        {draft.reminder && <p><FormIcon name="bell" /> {draft.reminder} Minuten vorher</p>}
        {draft.notes.trim() && <p className="booking-form-preview-detail booking-form-preview-notes">{draft.notes}</p>}
      </div>
    </section>
  )
}

export default function NewBooking() {
  const { date, today, resource, resourceState, linkTo, changeDate, bookingAvailable } = useOutletContext()
  const location = useLocation()
  const navigate = useNavigate()
  const refreshBookings = useRefreshBookings()
  const [draft, setDraft] = useState({ title: '', startTime: '', endTime: '', allDay: false, location: '', notes: '', reminder: '' })
  const [inputError, setInputError] = useState('')
  const [inlineMonth, setInlineMonth] = useState(null)
  const [picker, setPicker] = useState(null)
  const dialogRef = useRef(null)
  const dateButtonRef = useRef(null)
  const closeButtonRef = useRef(null)
  const attempt = useRef(null)
  const submitting = useRef(false)
  const mutation = useMutation({
    mutationFn: ({ resourceId, payload }) => bookingApi.book(resourceId, payload),
    onSettled: (_booking, error, { resourceId, payload }) => {
      submitting.current = false
      if (!error || httpStatus(error) === 409) void refreshBookings(resourceId, payload.date)
    },
  })
  const pending = mutation.isPending
  const canSave = bookingAvailable && resourceState === 'ready' && resource !== null
  const startZone = useMemo(() => draft.startTime ? berlinZone(date, draft.startTime) : '', [date, draft.startTime])
  const endZone = useMemo(() => draft.endTime ? berlinZone(date, draft.endTime) : '', [date, draft.endTime])
  const zone = startZone && endZone && startZone !== endZone ? `${startZone} / ${endZone}` : startZone || endZone
  const zoneLabel = draft.allDay || (draft.startTime && !startZone) || (draft.endTime && !endZone)
    ? 'Zeitzone: Europe/Berlin'
    : zoneNames[zone] || (zone ? `Zeitzone: ${zone}` : 'Zeitzone: Europe/Berlin')
  const currentMonth = inlineMonth?.forDate === date ? inlineMonth.month : startOfMonth(date)
  const saveError = mutation.isError && mutation.variables.resourceId === resource?.id && mutation.variables.payload.date === date
    ? bookingErrorMessage(mutation.error, 'Das Speichern konnte nicht bestätigt werden. Bitte versuche es erneut.')
    : ''
  const returnTo = returnRoutes.includes(location.state?.returnTo) ? location.state.returnTo : '/monat'

  function updateDraft(patch) {
    setDraft((current) => ({ ...current, ...patch }))
    setInputError('')
    if (mutation.isError) mutation.reset()
  }

  function selectDate(nextDate) {
    setInlineMonth(null)
    if (nextDate !== date) changeDate(nextDate)
  }

  function openDatePicker() {
    setPicker({ date, month: startOfMonth(date) })
    dialogRef.current.showModal()
    closeButtonRef.current.focus()
  }

  function closeDatePicker() {
    dialogRef.current.close()
  }

  function onDatePickerClose() {
    setPicker(null)
    dateButtonRef.current.focus({ preventScroll: true })
  }

  function showInvalidInput(event) {
    const { name, validity } = event.target
    const message = name === 'title' ? 'Bitte gib einen Titel ein.'
      : name === 'startTime' ? 'Bitte gib den Beginn als Uhrzeit an.'
        : name === 'endTime' ? 'Bitte gib das Ende als Uhrzeit an.'
          : validity.valueMissing ? 'Bitte fülle alle Pflichtfelder aus.' : 'Bitte prüfe deine Eingaben.'
    setInputError((current) => current || message)
  }

  function submit(event) {
    event.preventDefault()
    if (submitting.current || pending || !canSave) return
    const { title, startTime, endTime, allDay, location: place, notes, reminder } = draft
    if (!allDay && endTime <= startTime) {
      setInputError('Das Ende muss nach dem Beginn liegen.')
      return
    }
    setInputError('')
    const payload = {
      date, title: title.trim(), allDay, location: place, notes,
      reminderMinutes: reminder ? Number(reminder) : null,
      ...(!allDay && { startTime, endTime }),
    }
    const key = JSON.stringify([resource.id, payload])
    if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() }
    submitting.current = true
    mutation.mutate({ resourceId: resource.id, payload: { id: attempt.current.id, ...payload } }, {
      onSuccess: (_, { resourceId, payload }) => {
        navigate(linkTo('/buchungen', { date: payload.date, resourceId }), { replace: true })
      },
    })
  }

  return (
    <div className="booking-form-page">
      <div className="booking-form-shell">
        <header className="booking-form-intro">
          <p className="booking-form-kicker">
            <span className="booking-form-desktop-copy">Neuer Termin</span>
            <span className="booking-form-mobile-copy">Neuer Eintrag</span>
          </p>
          <h1>
            <span className="booking-form-desktop-copy">Kalendereintrag erstellen</span>
            <span className="booking-form-mobile-copy">Neuer Termin</span>
          </h1>
          <p className="booking-form-lead">
            <span className="booking-form-desktop-copy">Lege fest, wann und wo dein Termin stattfindet.</span>
            <span className="booking-form-mobile-copy">Lege Datum, Uhrzeit und Details fest.</span>
          </p>
        </header>

        <form className="booking-form-layout" onSubmit={submit} onInvalid={showInvalidInput} aria-labelledby="booking-details-title">
          <div className="booking-form-entry">
            <fieldset className="booking-form-fields" disabled={pending}>
              <section className="booking-form-card booking-form-details" aria-labelledby="booking-details-title">
                <div className="booking-form-card-heading">
                  <h2 id="booking-details-title">Termindetails</h2>
                  <span className="booking-form-required">* Pflichtfelder</span>
                </div>
                <label className="booking-form-field">
                  <span className="booking-form-label">Titel *</span>
                  <input name="title" type="text" required pattern={'.*\\S.*'} maxLength={120} value={draft.title}
                    onChange={(event) => updateDraft({ title: event.target.value })} />
                </label>
                <div className="booking-form-time-fields">
                  <div className="booking-form-field booking-form-date-field">
                    <span className="booking-form-label" id="booking-date-label">Datum *</span>
                    <button className="booking-form-date-button" type="button" ref={dateButtonRef}
                      aria-labelledby="booking-date-label booking-date-value" aria-haspopup="dialog"
                      aria-controls="booking-date-dialog" onClick={openDatePicker}>
                      <span id="booking-date-value">{formatDate(date, 'short')}</span><FormIcon name="calendar" />
                    </button>
                  </div>
                  <label className="booking-form-field">
                    <span className="booking-form-label">Beginn{!draft.allDay && ' *'}</span>
                    <input name="startTime" type="time" required={!draft.allDay} disabled={draft.allDay} value={draft.startTime}
                      onChange={(event) => updateDraft({ startTime: event.target.value })} />
                  </label>
                  <label className="booking-form-field">
                    <span className="booking-form-label">Ende{!draft.allDay && ' *'}</span>
                    <input name="endTime" type="time" required={!draft.allDay} disabled={draft.allDay} value={draft.endTime}
                      onChange={(event) => updateDraft({ endTime: event.target.value })} />
                  </label>
                </div>
                <div className="booking-form-day-options">
                  <label className="booking-form-all-day">
                    <input type="checkbox" role="switch" name="allDay" checked={draft.allDay}
                      onChange={(event) => updateDraft(event.target.checked
                        ? { allDay: true, startTime: '', endTime: '' } : { allDay: false })} />
                    <span>Ganztägig</span>
                  </label>
                  <p>{zoneLabel}</p>
                </div>
              </section>

              <section className="booking-form-card booking-form-extras" aria-labelledby="booking-extras-title">
                <h2 id="booking-extras-title">Weitere Angaben</h2>
                <div className="booking-form-extra-fields">
                  <div className="booking-form-field">
                    <span className="booking-form-label">Kalender</span>
                    <div className="booking-form-calendar-context"><span aria-hidden="true" />Mecmua Bochum</div>
                  </div>
                  <div className="booking-form-resource"><ResourceSelect required disabled={pending} /></div>
                  <label className="booking-form-field">
                    <span className="booking-form-label">Erinnerung</span>
                    <span className="booking-form-decorated-field">
                      <FormIcon name="bell" />
                      <select name="reminderMinutes" value={draft.reminder} aria-describedby="booking-reminder-help"
                        onChange={(event) => updateDraft({ reminder: event.target.value })}>
                        <option value="">Keine Erinnerung</option>
                        <option value="15">15 Minuten vorher</option>
                        <option value="30">30 Minuten vorher</option>
                        <option value="60">60 Minuten vorher</option>
                      </select>
                    </span>
                    <span className="booking-form-help" id="booking-reminder-help">Nur bei geöffneter App</span>
                  </label>
                  <label className="booking-form-field">
                    <span className="booking-form-label">Ort <small>Optional</small></span>
                    <span className="booking-form-decorated-field">
                      <FormIcon name="pin" />
                      <input name="location" type="text" maxLength={120} value={draft.location}
                        onChange={(event) => updateDraft({ location: event.target.value })} />
                    </span>
                  </label>
                  <label className="booking-form-field booking-form-notes">
                    <span className="booking-form-label">Notizen <small>Optional</small></span>
                    <textarea name="notes" maxLength={1000} value={draft.notes} rows={3}
                      onChange={(event) => updateDraft({ notes: event.target.value })} />
                  </label>
                </div>
                {!bookingAvailable && <p className="booking-form-availability">{bookingNotConfigured}</p>}
              </section>
            </fieldset>

            <footer className="booking-form-actions">
              <p className="booking-form-submit-error error-text" role="alert">{inputError || saveError}</p>
              <div className="booking-form-action-buttons">
                <button className="button" type="button" disabled={pending}
                  onClick={() => navigate(linkTo(returnTo), { replace: true })}>Abbrechen</button>
                <button className="button primary" type="submit" disabled={pending || !canSave}>
                  {!pending && <FormIcon name="check" />}{pending ? 'Wird gespeichert …' : 'Eintrag speichern'}
                </button>
              </div>
            </footer>
          </div>

          <aside className="booking-form-side">
            <section className="booking-form-card booking-form-inline-picker" aria-labelledby="booking-calendar-title">
              <h2 id="booking-calendar-title">Datum im Kalender</h2>
              <fieldset disabled={pending}>
                <DatePicker month={currentMonth} selected={date} today={today} onSelect={selectDate}
                  onMonthChange={(month) => setInlineMonth({ forDate: date, month })} />
              </fieldset>
            </section>
            <BookingPreview draft={draft} date={date} resource={resource} startZone={startZone} endZone={endZone} />
          </aside>
        </form>
      </div>

      <dialog className="booking-form-dialog" id="booking-date-dialog" aria-labelledby="booking-dialog-title"
        ref={dialogRef} onClose={onDatePickerClose}>
        <div className="booking-form-dialog-heading">
          <h2 id="booking-dialog-title">Datum wählen</h2>
          <button type="button" className="button booking-form-icon-button" aria-label="Datumsauswahl schließen"
            ref={closeButtonRef} onClick={closeDatePicker}><FormIcon name="close" /></button>
        </div>
        {picker && (
          <>
            <DatePicker month={picker.month} selected={picker.date} today={today}
              onMonthChange={(month) => setPicker((current) => ({ ...current, month }))}
              onSelect={(nextDate) => setPicker((current) => ({ ...current, date: nextDate }))} />
            <button type="button" className="button primary booking-form-confirm-date"
              onClick={() => { selectDate(picker.date); closeDatePicker() }}>Datum übernehmen</button>
          </>
        )}
      </dialog>
    </div>
  )
}
