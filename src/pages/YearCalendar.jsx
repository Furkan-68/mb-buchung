import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import signetUrl from '../assets/mb/signet.png'
import MonthGrid from '../components/MonthGrid.jsx'
import { monthTitle } from '../lib/calendarDates.js'

const defaultYear = 2027
const yearShortcuts = [2027, 2028]
const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'))

export default function YearCalendar() {
  const { date, today, linkTo } = useOutletContext()
  const [params] = useSearchParams()
  const yearParam = params.get('jahr')
  const year = /^[0-9]{1,4}$/.test(yearParam) && Number(yearParam) > 0 ? Number(yearParam) : defaultYear
  const fullYear = String(year).padStart(4, '0')

  return (
    <div className="mb-year">
      <nav className="mb-year__navigation" aria-label="Jahr auswählen">
        {year > 1 ? (
          <Link className="button" to={linkTo('/', { year: year - 1 })}>Vorheriges Jahr</Link>
        ) : <button className="button" type="button" disabled>Vorheriges Jahr</button>}
        <div className="mb-year__shortcuts">
          {yearShortcuts.map((shortcut) => (
            <Link
              key={shortcut}
              className={`button${shortcut === year ? ' primary' : ''}`}
              to={linkTo('/', { year: shortcut })}
              aria-current={shortcut === year ? 'true' : undefined}
            >
              {shortcut}
            </Link>
          ))}
        </div>
        {year < 9999 ? (
          <Link className="button" to={linkTo('/', { year: year + 1 })}>Nächstes Jahr</Link>
        ) : <button className="button" type="button" disabled>Nächstes Jahr</button>}
      </nav>

      <section className="mb-year__board" aria-labelledby="mb-year-heading">
        <header className="mb-year__masthead">
          <p className="mb-year__wordmark">Mecmua Bochum</p>
          <h1 id="mb-year-heading" className="mb-year__title">
            <span className="mb-year__number">{fullYear}</span>{' '}
            <span>Jahreskalender</span>
          </h1>
          <span className="mb-year__signet"><img src={signetUrl} alt="" /></span>
        </header>
        <div className="mb-year__months">
          {months.map((month) => {
            const first = `${fullYear}-${month}-01`
            const title = monthTitle(first)
            return (
              <section key={month} className="mb-year__month" aria-labelledby={`mb-year-month-${month}`}>
                <header className="mb-year__month-header">
                  <h2 id={`mb-year-month-${month}`}>{title.slice(0, title.lastIndexOf(' '))}</h2>
                  <span aria-hidden="true">{month}</span>
                </header>
                <MonthGrid
                  date={first}
                  selected={date}
                  today={today}
                  variant="year"
                  dayLink={(day) => linkTo('/monat', { date: day })}
                />
              </section>
            )
          })}
        </div>
        <footer className="mb-year__footer">Mecmua Bochum</footer>
      </section>
    </div>
  )
}
