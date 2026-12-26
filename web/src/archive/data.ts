import lock from './archive-lock.json'

export type Phase = 'R' | 'P'
type Row = [string, Phase, string, string, number, number, 'REG' | 'OT' | '2OT' | '3OT' | '4OT' | 'SO', boolean]
export interface Game {
  id: string
  day: string
  phase: Phase
  away: string
  home: string
  awayGoals: number
  homeGoals: number
  decision: Row[6]
  neutral: boolean
}
interface Source {
  creator: string
  catalog: string
  license: string
  licenseUrl: string
  sha256: string
  acquiredAt: string
  version: string
  doi: string
}
interface Payload {
  schemaVersion: number
  kind: string
  source: Source
  teams: Record<string, string>
  seasons: { id: string; through: string; games: Row[] }[]
}
export interface Season {
  id: string
  through: string
  games: Game[]
}
export interface Archive {
  source: Source
  teams: Record<string, string>
  seasons: Season[]
}

export const seasonLabel = (id: string) => id.slice(0, 4) + '–' + id.slice(6)
export const labelDay = (day: string, full = true) =>
  new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: full ? 'long' : 'short', day: 'numeric', year: full ? 'numeric' : undefined, timeZone: 'UTC',
  })
export const isDate = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day

// Version-scoped archive identities. Never presented as official league identifiers.
function expand(season: string, row: Row): Game {
  const [day, phase, away, home, awayGoals, homeGoals, decision, neutral] = row
  return { id: ['v74', season, phase, day.replaceAll('-', ''), away, home].join('-'),
    day, phase, away, home, awayGoals, homeGoals, decision, neutral }
}

export async function decodeArchive(bytes: ArrayBuffer): Promise<Archive> {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
  // No rendering or JSON processing before checking the exact reviewed snapshot.
  if (hex !== lock.sha256) throw new Error('Unexpected results snapshot')
  const data: Payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (data.schemaVersion !== 1 || data.kind !== 'observed-results' ||
    data.source.sha256 !== lock.sourceSha256 || data.source.version !== 'irw_competitions v7.4' ||
    data.source.license !== 'CC BY 4.0' || data.seasons.length !== 2) throw new Error('Unexpected archive')
  const seasons = data.seasons.map(s => ({
    id: s.id, through: s.through, games: s.games.map(row => expand(s.id, row)),
  })).sort((a, b) => b.id.localeCompare(a.id))
  return { source: data.source, teams: data.teams, seasons }
}

export async function fetchArchive(signal: AbortSignal): Promise<Archive> {
  const response = await fetch(import.meta.env.BASE_URL + 'data/archive.json', { signal, cache: 'no-cache' })
  if (!response.ok) throw new Error('Archive unavailable')
  return decodeArchive(await response.arrayBuffer())
}

export const involves = (g: Game, team: string) => g.home === team || g.away === team
export const winner = (g: Game) => g.homeGoals > g.awayGoals ? g.home : g.away
export const decisionLabel = { REG: 'Regulation', OT: 'Overtime', '2OT': 'Double overtime', '3OT': 'Triple overtime', '4OT': 'Quadruple overtime', SO: 'Shootout' }

export function results(s: Season, phase: Phase, through: string, team = '') {
  return s.games.filter(g => g.phase === phase && g.day <= through && (!team || involves(g, team))).reverse()
}

export function meetings(s: Season, game: Game) {
  return s.games.filter(g => g.phase === game.phase && g.day <= game.day &&
    involves(g, game.away) && involves(g, game.home))
}

export function seriesName(s: Season, game: Game) {
  if (game.phase === 'R') return 'Regular season'
  const opponents = new Set(s.games.filter(g => g.phase === 'P' && g.day <= game.day && involves(g, game.home))
    .map(g => g.home === game.home ? g.away : g.home))
  return ['First round', 'Second round', 'Conference final', 'Stanley Cup Final'][opponents.size - 1]
}

// Final team goals include the single shootout bonus. No standings-point or tiebreak system.
export function records(games: Game[]) {
  const table = new Map<string, { team: string; played: number; wins: number; gf: number; ga: number }>()
  for (const g of games) {
    for (const team of [g.away, g.home]) {
      const row = table.get(team) ?? { team, played: 0, wins: 0, gf: 0, ga: 0 }
      row.played++
      row.wins += Number(winner(g) === team)
      row.gf += team === g.away ? g.awayGoals : g.homeGoals
      row.ga += team === g.away ? g.homeGoals : g.awayGoals
      table.set(team, row)
    }
  }
  return [...table.values()].sort((a, b) => b.wins - a.wins || a.team.localeCompare(b.team))
}

// Compare only meetings up to this result. On-ice goals exclude the shootout
// settlement goal, but a shootout still settles exactly one win.
export function matchup(s: Season, game: Game) {
  const series = meetings(s, game)
  function side(code: string) {
    const wins = series.filter(g => winner(g) === code)
    const goals = series.reduce((total, g) => {
      const final = g.away === code ? g.awayGoals : g.homeGoals
      return total + final - Number(g.decision === 'SO' && winner(g) === code)
    }, 0)
    return {
      code, goals, wins: wins.length,
      overtimeWins: wins.filter(g => g.decision.endsWith('OT')).length,
      shootoutWins: wins.filter(g => g.decision === 'SO').length,
    }
  }
  return { series, away: side(game.away), home: side(game.home) }
}
