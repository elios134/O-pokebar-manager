// Construit un fichier agenda (.ics) à partir des horaires d'un employé.
export interface Horaire {
  id: string
  debut: string
  fin: string
  note: string | null
  pause_debut: string | null
  pause_fin: string | null
  cree_le: string
}

// 2026-12-20T09:00:00+00:00 → 20261220T090000Z
const enUtc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

const heureParis = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })

// Caractères spéciaux du format agenda.
const echapper = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

// Une ligne ne doit pas dépasser 75 octets : on la coupe, la suite commence par une espace.
function plier(ligne: string) {
  const octets = new TextEncoder()
  const morceaux: string[] = []
  let courant = ''
  for (const c of ligne) {
    const limite = morceaux.length ? 74 : 75
    if (octets.encode(courant + c).length > limite) {
      morceaux.push(courant)
      courant = c
    } else courant += c
  }
  morceaux.push(courant)
  return morceaux.join('\r\n ')
}

export function construireIcs(horaires: Horaire[], maintenant = new Date()) {
  const lignes = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//O\'pokebar//Planning//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    "X-WR-CALNAME:O'pokebar",
    'X-WR-TIMEZONE:Europe/Paris',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ]
  const stamp = enUtc(maintenant.toISOString())
  for (const h of horaires) {
    const details: string[] = []
    if (h.pause_debut && h.pause_fin) details.push(`Pause ${heureParis(h.pause_debut)} – ${heureParis(h.pause_fin)}`)
    if (h.note) details.push(h.note)
    lignes.push(
      'BEGIN:VEVENT',
      `UID:${h.id}@opokebar`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${enUtc(h.debut)}`,
      `DTEND:${enUtc(h.fin)}`,
      `SUMMARY:${echapper("Travail O'pokebar")}`,
      ...(details.length ? [`DESCRIPTION:${echapper(details.join('\n'))}`] : []),
      'END:VEVENT',
    )
  }
  lignes.push('END:VCALENDAR')
  return lignes.map(plier).join('\r\n') + '\r\n'
}
