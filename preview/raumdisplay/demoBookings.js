const minute = 60_000

export const demoRooms = {
  eg: {
    name: 'Hauptraum (EG)',
    startsIn: { free: 46, soon: 10, occupied: -32 },
    first: { title: 'Sprache im Alltag', duration: 90 },
    second: { title: 'Kreatives Schreiben', duration: 60, gap: 30 },
  },
  ug: {
    name: 'Untergeschoss (UG)',
    startsIn: { free: 38, soon: 10, occupied: -32 },
    first: { title: 'Podcast-Werkstatt', duration: 80 },
    second: { title: 'Offene Zeichenrunde', duration: 60, gap: 30 },
  },
  alt: {
    name: 'Alter Raum',
    startsIn: { free: 50, soon: 10, occupied: -45 },
    first: { title: 'Lesekreis', duration: 75 },
    second: { title: 'Aquarell für Einsteiger', duration: 60, gap: 25 },
  },
}

// Anchor the fictional Canvas schedule to the opening minute, not to each clock tick.
export function createDemoBookings(room, scenario, now) {
  const { first, second, startsIn } = room
  const start = Math.floor(now / minute) * minute + startsIn[scenario] * minute
  const end = start + first.duration * minute
  const nextStart = end + second.gap * minute
  return [
    { title: first.title, start, end },
    { title: second.title, start: nextStart, end: nextStart + second.duration * minute },
  ]
}
