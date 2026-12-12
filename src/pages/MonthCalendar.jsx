import { useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import BookingAgenda from '../components/BookingAgenda.jsx'
import CalendarControls, { BookingQueryStatus } from '../components/CalendarControls.jsx'
import MonthGrid from '../components/MonthGrid.jsx'
import { useBookings } from '../lib/bookingApi.js'
import { addMonths, formatDate, monthGrid, monthTitle } from '../lib/calendarDates.js'

export default function MonthCalendar() {
  const { date, today, linkTo, resource, resourceState, bookingAvailable } = useOutletContext()
  const resourceId = resourceState === 'ready' && bookingAvailable ? resource.id : undefined
  const month = date.slice(0, 7)
  const cells = useMemo(() => monthGrid(`${month}-01`), [month])
  const first = cells.findIndex((cell) => cell.date)
  const last = cells.findLastIndex((cell) => cell.date)
  const countsQuery = useBookings(resourceId, cells[first].date, last - first + 1, 'counts')
  const counts = useMemo(() => {
    if (!countsQuery.isSuccess) return undefined
    const activeCounts = new Map()
    for (const { date: day, count } of countsQuery.data.days) {
      if (count > 0) activeCounts.set(day, count)
    }
    return activeCounts
  }, [countsQuery.isSuccess, countsQuery.data])
  const title = monthTitle(date)

  return (
    <div className="page mb-calendar">
      <CalendarControls
        title="Monatskalender"
        caption={title}
        previous={month > '0001-01' ? addMonths(date, -1) : null}
        next={month < '9999-12' ? addMonths(date, 1) : null}
        unit="month"
        switchPath="/woche"
        switchLabel="Zur Wochenansicht"
      />
      <div className="mb-calendar__month-layout">
        <section className="panel mb-calendar__month" aria-labelledby="mb-month-heading">
          <h2 id="mb-month-heading">{title}</h2>
          <MonthGrid
            date={date}
            cells={cells}
            selected={date}
            today={today}
            counts={counts}
            variant="month"
            dayLink={(day) => linkTo('/monat', { date: day })}
          />
          {resourceId && (
            <BookingQueryStatus query={countsQuery} loading="Belegungen werden geladen …" failure="Die Belegungszahlen konnten nicht geladen werden." />
          )}
        </section>
        <section className="panel mb-calendar__day-agenda" aria-labelledby="mb-month-agenda-heading">
          <p className="eyebrow mb-calendar__eyebrow">Tagesagenda</p>
          <h2 id="mb-month-agenda-heading"><time dateTime={date}>{formatDate(date)}</time></h2>
          <BookingAgenda from={date} days={1} variant="day" />
        </section>
      </div>
    </div>
  )
}
