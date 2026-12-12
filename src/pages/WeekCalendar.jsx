import { useOutletContext } from 'react-router-dom'
import BookingAgenda from '../components/BookingAgenda.jsx'
import CalendarControls from '../components/CalendarControls.jsx'
import { weekPeriod } from '../lib/calendarDates.js'

export default function WeekCalendar() {
  const { date } = useOutletContext()
  const { from, days, previous, next, caption } = weekPeriod(date)
  return (
    <div className="page mb-calendar">
      <CalendarControls
        title="Wochenkalender"
        caption={caption}
        previous={previous}
        next={next}
        unit="week"
        switchPath="/monat"
        switchLabel="Zur Monatsansicht"
      />
      <BookingAgenda from={from} days={days} variant="week" />
    </div>
  )
}
