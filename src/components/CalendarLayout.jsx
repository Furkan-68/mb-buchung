import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import signetUrl from '../assets/mb/signet.png'
import { bookingAvailable, useBookings, useResources } from '../lib/bookingApi.js'
import { berlinToday, formatDate, formatMinute, isCivilDate, isReminderVisible } from '../lib/calendarDates.js'

const baseTabs = [
  ['/', 'Jahr'], ['/monat', 'Monat'], ['/woche', 'Woche'], ['/buchungen', 'Buchungen'],
]

function useBerlinClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let timer
    const update = () => {
      clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      timer = setTimeout(update, 60_000 - current % 60_000)
    }
    update()
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}

function Reminders({ resourceId, today, now }) {
  const query = useBookings(resourceId, today, 2)
  const upcoming = query.data?.days.flatMap(day => day.bookings.filter(booking => isReminderVisible(booking, now)))
  if (!upcoming?.length) return null
  return <aside className="reminders" aria-label="Erinnerungen" role="status">
    {upcoming.map(booking => <p key={`${booking.date}/${booking.id}`}><strong>Erinnerung:</strong>{' '}
      {booking.title} beginnt am {formatDate(booking.date, 'short')} um {formatMinute(booking.startMinute)} Uhr.
    </p>)}
  </aside>
}

export function Signet() {
  return <span className="mb-signet" aria-hidden="true"><img src={signetUrl} alt="" /></span>
}

export default function CalendarLayout({ profile, onSignOut }) {
  const location = useLocation()
  const navigate = useNavigate()
  const path = location.pathname.replace(/\/$/, '') || '/'
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [path])
  const isForm = path === '/eintrag/neu'
  const isYear = path === '/'
  const isAdminPage = path === '/verwaltung'
  const now = useBerlinClock()
  const today = berlinToday(now)
  const params = new URLSearchParams(location.search)
  const rawDate = params.get('datum')
  const date = isCivilDate(rawDate) ? rawDate : today
  const requested = params.get('ressource')
  const catalog = useResources(!isYear && !isAdminPage)
  const options = catalog.data ?? []
  const resource = requested === null ? options[0] ?? null : options.find(option => option.id === requested) ?? null
  const resourceState = resource ? 'ready' : catalog.isPending ? 'loading' : catalog.isError && !catalog.data ? 'error'
    : requested !== null ? 'unknown' : 'empty'
  const tabs = profile?.role === 'admin' ? [...baseTabs, ['/verwaltung', 'Verwaltung']] : baseTabs

  function linkTo(pathname, { date: nextDate, resourceId = requested ?? resource?.id, year = params.get('jahr') } = {}) {
    if (pathname === '/verwaltung') return { pathname, search: '' }
    const next = new URLSearchParams()
    const linkedDate = nextDate ?? (pathname === '/' ? rawDate : date)
    if (isCivilDate(linkedDate)) next.set('datum', linkedDate)
    if (resourceId != null) next.set('ressource', resourceId)
    if (year != null) next.set('jahr', year)
    const search = next.toString()
    return { pathname, search: search ? `?${search}` : '' }
  }

  function change(patch) { navigate(linkTo(path, patch), { state: location.state, preventScrollReset: true }) }
  const returnTo = baseTabs.some(([route]) => route === location.state?.returnTo) ? location.state.returnTo : '/monat'
  const yearTo = linkTo('/')
  return <div className={`mb-shell${isForm ? ' mb-shell-form' : ''}`}>
    {isForm ? <header className="brand-header form-header">
      <div className="header-inner">
        <Link className="form-back" to={linkTo(returnTo)}><span aria-hidden="true">‹</span> Kalender</Link>
        <Link className="brand-home" aria-label="Mecmua Bochum – Jahresübersicht" to={yearTo}><Signet /><span>Mecmua Bochum</span></Link>
        <span className="header-context">Kalender</span>
        <Link className="button header-year" to={yearTo}><span aria-hidden="true">←</span> Jahresübersicht</Link>
      </div>
    </header> : <header className="brand-header compact-header">
      <div className="header-inner">
        <Link className="brand-home" to={yearTo}><Signet /><span>Mecmua Bochum</span></Link>
        <nav className="calendar-tabs" aria-label="Kalenderansichten">
          {tabs.map(([route, label]) => <NavLink key={route} to={linkTo(route)} end>{label}</NavLink>)}
        </nav>
        {onSignOut && (
          <button type="button" className="header-signout" onClick={onSignOut}>Abmelden</button>
        )}
      </div>
    </header>}
    {!isYear && !isAdminPage && resource && <Reminders resourceId={resource.id} today={today} now={now} />}
    <main>
      <Outlet context={{
        date, today, resource, catalog, resourceState, linkTo, bookingAvailable, profile,
        changeDate: value => change({ date: value }), changeResource: resourceId => change({ resourceId }),
      }} />
    </main>
  </div>
}
