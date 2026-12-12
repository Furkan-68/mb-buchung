import { Link, useLocation, useOutletContext } from 'react-router-dom'
import { bookingErrorMessage, bookingNotConfigured } from '../lib/bookingApi.js'
import ResourceSelect from './ResourceSelect.jsx'
import '../calendar.css'


function PeriodLink({ date, pathname, label, linkTo }) {
  return date ? (
    <Link className="button" to={linkTo(pathname, { date })}>{label}</Link>
  ) : <button className="button" type="button" disabled>{label}</button>
}

export default function CalendarControls({ title, caption, previous, next, unit, switchPath, switchLabel }) {
  const { today, linkTo } = useOutletContext()
  const pathname = useLocation().pathname.replace(/\/$/, '') || '/'
  const previousLabel = unit === 'month' ? 'Vorheriger Monat' : 'Vorherige Woche'
  const nextLabel = unit === 'month' ? 'Nächster Monat' : 'Nächste Woche'

  return (
    <header className="mb-calendar__header">
      <div className="mb-calendar__headline">
        <div>
          <p className="eyebrow mb-calendar__eyebrow">Mecmua Bochum</p>
          <h1>{title}</h1>
          <p className="mb-calendar__caption">{caption}</p>
        </div>
        <Link className="button primary" to={linkTo('/eintrag/neu')} state={{ returnTo: pathname }}>
          Neuer Eintrag
        </Link>
      </div>
      <div className="panel mb-calendar__toolbar">
        <ResourceSelect />
        <nav className="mb-calendar__period" aria-label="Kalenderzeitraum wechseln">
          <PeriodLink pathname={pathname} date={previous} label={previousLabel} linkTo={linkTo} />
          <PeriodLink pathname={pathname} date={today} label="Heute" linkTo={linkTo} />
          <PeriodLink pathname={pathname} date={next} label={nextLabel} linkTo={linkTo} />
        </nav>
        {switchPath && <Link className="button mb-calendar__switch" to={linkTo(switchPath)}>{switchLabel}</Link>}
      </div>
    </header>
  )
}

export function BookingQueryStatus({ query, loading, failure }) {
  if (query.isPending) return <p className="muted mb-calendar__status" role="status">{loading}</p>
  if (query.isError) {
    return (
      <div className="mb-calendar__query-error">
        <p className="error-text" role="alert">{bookingErrorMessage(query.error, failure)}</p>
        <button className="button" type="button" onClick={() => query.refetch()} disabled={query.isFetching}>
          Erneut versuchen
        </button>
      </div>
    )
  }
  return null
}

export function UnavailableBookings() {
  return <p className="muted mb-calendar__status" role="status">{bookingNotConfigured}</p>
}
