import { useOutletContext } from 'react-router-dom'
import BookingAgenda from '../components/BookingAgenda.jsx'
import CalendarControls from '../components/CalendarControls.jsx'
import { weekPeriod } from '../lib/calendarDates.js'

export default function BookingOverview() {
  const { date } = useOutletContext()
  const { from, days, previous, next, caption } = weekPeriod(date)
  return (
    <div className="page mb-calendar">
      <CalendarControls title="Buchungsübersicht" caption={caption} previous={previous} next={next} unit="week" />
      <BookingAgenda from={from} days={days} variant="overview" />
    </div>
  )
}
