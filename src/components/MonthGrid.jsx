import { Link } from 'react-router-dom'
import { dayNumber, formatDate, monthGrid } from '../lib/calendarDates.js'
import '../calendar.css'

const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

export default function MonthGrid({
  date, selected, today, onSelect, dayLink, counts, variant = 'picker',
  cells = monthGrid(date, variant === 'year'),
}) {
  return (
    <div className={`mb-month-grid mb-month-grid--${variant}`}>
      {weekdays.map((weekday, index) => (
        <span key={weekday} aria-hidden="true" className={`mb-month-grid__weekday${index >= 5 ? ' is-weekend' : ''}`}>
          {weekday}
        </span>
      ))}
      {cells.map(({ date: day, inMonth }, index) => {
        const className = `mb-month-grid__cell${index % 7 >= 5 ? ' is-weekend' : ''}${!inMonth ? ' is-outside' : ''}`
        if (!day || (variant !== 'month' && !inMonth)) {
          return <span key={day ?? index} aria-hidden="true" className={className} />
        }
        const count = counts?.get(day)
        const isToday = day === today
        const isSelected = day === selected
        const label = `${formatDate(day)}${isToday ? ', heute' : ''}${count ? `, ${count} ${count === 1 ? 'Buchung' : 'Buchungen'}` : ''}`
        const classNames = `mb-month-grid__day${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}`
        const content = (
          <>
            <span className="mb-month-grid__number">{dayNumber(day)}</span>
            {count > 0 && <span className="mb-month-grid__count" aria-hidden="true">{count}</span>}
          </>
        )
        return (
          <div key={day} className={className}>
            {dayLink ? (
              <Link to={dayLink(day)} className={classNames} aria-label={label} aria-current={isSelected ? 'date' : undefined}>
                {content}
              </Link>
            ) : (
              <button type="button" className={classNames} aria-label={label} aria-pressed={isSelected} onClick={() => onSelect(day)}>
                {content}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
