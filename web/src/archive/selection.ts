import { href, type Route } from '../lib/router.ts'
import { isDate, results, type Archive, type Phase, type Season } from './data.ts'

export const pageSize = 8
export interface Filters { season: string; phase: Phase; through: string; team: string }
export type Tab = 'games' | 'teams' | 'sources'
export function link(filters: Filters, tab: Tab = 'games', page = 1, game?: string) {
  const path = '/' + tab + (game ? '/' + game : '')
  return href(path, {
    season: filters.season, phase: filters.phase, through: filters.through,
    team: tab === 'games' && filters.team ? filters.team : undefined,
    page: page > 1 ? String(page) : undefined,
  })
}
export const initial = (s: Season): Filters => ({ season: s.id, phase: 'P', through: s.through, team: '' })

export function resolve(data: Archive, route: Route) {
  const { params, path } = route
  const keys = [...params.keys()]
  if (new Set(keys).size !== keys.length || keys.some(k => !['season', 'phase', 'through', 'team', 'page'].includes(k)) ||
    !/^[1-9]\d*$/.test(params.get('page') ?? '1')) return null
  const match = /^\/(games|teams|sources)(?:\/([^/]+))?$/.exec(path === '/' ? '/games' : path)
  if (!match) return null
  const tab = match[1] as Tab
  const requested = match[2]
  const season = data.seasons.find(s => s.id === (params.get('season') ?? requested?.split('-')[1] ?? data.seasons[0].id))
  if (!season || (requested && tab !== 'games')) return null
  const requestedDay = requested && season.games.find(game => game.id === requested)?.day
  const through = params.get('through') ?? (requestedDay || season.through)
  const phase = params.get('phase') ?? requested?.split('-')[2] ?? 'P'
  const team = params.get('team') ?? ''
  if (!isDate(through) || through < season.games[0].day || through > season.through ||
    (phase !== 'P' && phase !== 'R') || (team && (!Object.hasOwn(data.teams, team) || tab !== 'games'))) return null
  const filters: Filters = { season: season.id, phase, team, through }
  const games = results(season, phase, through, team)
  const index = requested ? games.findIndex(g => g.id === requested) : 0
  const page = Number(params.get('page') ?? (1 + Math.floor(index / pageSize)))
  const pages = Math.max(1, Math.ceil(games.length / pageSize))
  if (!Number.isInteger(page) || page < 1 || page > pages || (tab !== 'games' && page !== 1) ||
    (requested && (index < 0 || page !== 1 + Math.floor(index / pageSize)))) return null
  const rows = games.slice((page - 1) * pageSize, page * pageSize)
  return { tab, season, filters, games, page, pages, rows, selected: requested ? games[index] : rows[0] }
}
export type View = NonNullable<ReturnType<typeof resolve>>
