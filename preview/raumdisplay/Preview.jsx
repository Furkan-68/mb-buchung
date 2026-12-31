import { useEffect, useState } from 'react'
import RoomDisplay from '../../src/components/RoomDisplay.jsx'
import { roomStatusLabels } from '../../src/lib/roomDisplay.js'
import { createDemoBookings, demoRooms } from './demoBookings.js'

function DisplayPreview({ room, scenario }) {
  const [now, setNow] = useState(Date.now)
  const [bookings] = useState(() => createDemoBookings(room, scenario, now))

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="display-preview">
      <RoomDisplay room={room.name} bookings={bookings} now={now} />
    </div>
  )
}

function PreviewMenu() {
  return (
    <main className="display-preview-menu page">
      <p className="eyebrow">Lokale Vorschau</p>
      <h1>Seminarraumdisplay</h1>
      <p>Wähle einen Raum und einen Startzustand. Die Uhr läuft live nach Bochumer Ortszeit; alle Buchungen sind fiktiv.</p>
      <div className="display-preview-menu__rooms">
        {Object.entries(demoRooms).map(([id, room]) => (
          <section className="panel" key={id}>
            <h2>{room.name}</h2>
            <ul>
              {Object.entries(roomStatusLabels).map(([scenario, label]) => (
                <li key={scenario}>
                  <a className="button" href={`?raum=${id}&zustand=${scenario}`}>{label}</a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  )
}

export default function Preview({ params }) {
  const room = params.get('raum')
  const scenario = params.get('zustand')
  const showDisplay = Object.hasOwn(demoRooms, room) && Object.hasOwn(roomStatusLabels, scenario)
  return showDisplay ? <DisplayPreview room={demoRooms[room]} scenario={scenario} /> : <PreviewMenu />
}
