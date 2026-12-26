import { StrictMode, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import Rink from '../components/Rink'
import { useRoute } from '../lib/router'
import {
  decisionLabel, fetchArchive, labelDay, matchup, records, seasonLabel, seriesName, winner,
  type Archive,
} from './data'
import { initial, link, pageSize, resolve, type Tab, type View } from './selection'
import lock from './archive-lock.json'
import './archive.css'

const tabs: Record<Tab, string> = { games: 'Results', teams: 'Team records', sources: 'Sources' }
const client = new QueryClient()
const base = import.meta.env.BASE_URL
const format = (n: number) => n.toLocaleString('en-US')
const step = (hash: string) => { window.location.hash = hash }
type Props = { data: Archive; view: View }

function Navigation({ data, view }: Props) {
  return <>
    <nav aria-label="Archive">
      {(Object.keys(tabs) as Tab[]).map(tab => <a key={tab} href={link(view.filters, tab)}
        aria-current={tab === view.tab ? 'page' : undefined}>{tabs[tab]}</a>)}
    </nav>
    <label className="season">Season
      <select value={view.season.id} onChange={event => {
        const season = data.seasons.find(s => s.id === event.target.value)!
        step(link({ ...view.filters, season: season.id, through: season.through }, view.tab))
      }}>
        {data.seasons.map(s => <option key={s.id} value={s.id}>{seasonLabel(s.id)}</option>)}
      </select>
    </label>
  </>
}

function Filters({ data, view }: Props) {
  const { season, filters, tab } = view
  const reset = link({ ...initial(season), phase: filters.phase }, tab)
  return <section className="controls" aria-label="Result filters">
    <nav className="phases" aria-label="Season phase">
      {(['R', 'P'] as const).map(phase => <a href={link({ ...filters, phase }, tab)} key={phase}
        aria-current={phase === filters.phase ? 'true' : undefined}>{phase === 'P' ? 'Playoffs' : 'Regular season'}</a>)}
    </nav>
    {tab === 'games' && <label>Team
      <select value={filters.team} onChange={e => step(link({ ...filters, team: e.target.value }))}>
        <option value="">All teams</option>
        {Object.entries(data.teams).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) =>
          <option key={code} value={code}>{name}</option>)}
      </select>
    </label>}
    <form key={link(filters, tab)} onSubmit={e => {
      e.preventDefault()
      const through = String(new FormData(e.currentTarget).get('through'))
      step(link({ ...filters, through }, tab))
    }}>
      <label>Results through
        <input type="date" required name="through" defaultValue={filters.through}
          min={season.games[0].day} max={season.through} />
      </label>
      <button type="submit">Apply</button>
    </form>
    {(filters.team || filters.through !== season.through) && <a className="reset" href={reset}>Clear filters</a>}
  </section>
}

function GameLog({ data, view }: Props) {
  const { games, selected, rows, page, pages, filters } = view
  return <section className="panel log" id="log" tabIndex={-1} aria-label="Game log">
    <div className="panel-heading"><h2>Game log</h2><span>Newest first</span></div>
    <ul className="games">{rows.map(g =>
      <li key={g.id}><a className="result" href={link(filters, 'games', page, g.id)}
        aria-current={g.id === selected.id ? 'true' : undefined}>
        <span className="date"><time dateTime={g.day}>{labelDay(g.day, false)}</time><small>{g.day.slice(0, 4)}</small></span>
        <span className="clubs">{[g.away, g.home].map(team =>
          <span key={team} className={team === winner(g) ? 'won' : ''}>
            <span className="sr">{team === g.away ? 'Away ' : 'Home '}</span>
            <span>{data.teams[team]}</span><b>{team === g.away ? g.awayGoals : g.homeGoals}</b>
          </span>)}</span>
        <span className="decision">{g.decision === 'REG' ? 'Final' : g.decision}</span>
      </a></li>)}</ul>
    <nav className="pager" aria-label="Game pages">
      {page > 1 ? <a href={link(filters, 'games', page - 1)}>← Newer</a> : <span/>}
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, games.length)} of {format(games.length)}</span>
      {page < pages && <a href={link(filters, 'games', page + 1)}>Older →</a>}
    </nav>
  </section>
}

function Detail({ data, view }: Props) {
  const { selected: g, season, filters } = view
  const { series, away, home } = matchup(season, g)
  const a = away.wins, h = home.wins
  const title = seriesName(season, g)
  const playoffs = g.phase === 'P'
  const leader = a > h ? g.away : g.home
  return <article className="panel detail" tabIndex={-1} id="game" aria-labelledby="match">
    <div className="score">
      <Rink />
      <h2 id="match">{title} {playoffs && '· Game ' + series.length}</h2>
      <time dateTime={g.day}>{labelDay(g.day)}</time>
      <div className="matchup">
        <div><span>Away · {g.away}</span><strong>{data.teams[g.away]}</strong></div>
        <div className="numbers" role="img" aria-label={g.awayGoals + ' to ' + g.homeGoals}>
          {g.awayGoals}<span>–</span>{g.homeGoals}
        </div>
        <div><span>Home · {g.home}</span><strong>{data.teams[g.home]}</strong></div>
      </div>
      <span className="final">Final · {decisionLabel[g.decision]}{g.neutral && ' · Neutral site'}</span>
    </div>
    <section className="series">
      <h3>{playoffs ? 'Series' : 'Season meetings'} through this game</h3>
      <p>{a === h ? 'Tied' : data.teams[leader] + (playoffs && Math.max(a, h) === 4 ? ' won the series' : ' led')} {Math.max(a, h)}–{Math.min(a, h)}</p>
      <div className="trail">{series.map((item, index) =>
        <a key={item.id} href={link(filters, 'games', 1, item.id)}
          aria-current={item.id === g.id ? 'true' : undefined}>
          <span>G{index + 1}</span><strong>{winner(item)}</strong>
          <span className="sr">Game {index + 1}, {labelDay(item.day)}, {data.teams[winner(item)]} won</span>
        </a>)}</div>
      <table className="comparison">
        <caption>Head-to-head totals through {labelDay(g.day)}</caption>
        <thead><tr><th scope="col">Team</th><th scope="col">Wins</th><th scope="col">Goals</th>
          <th scope="col">OT wins</th>{!playoffs && <th scope="col">SO wins</th>}</tr></thead>
        <tbody>{[away, home].map(side => <tr key={side.code}>
          <th scope="row">{side.code}</th><td>{side.wins}</td><td>{side.goals}</td>
          <td>{side.overtimeWins}</td>{!playoffs && <td>{side.shootoutWins}</td>}
        </tr>)}</tbody>
      </table>
      {!playoffs && <p className="footnote">Goals exclude the shootout bonus. OT = overtime. SO = shootout.</p>}
      {(away.goals - home.goals) * (away.wins - home.wins) < 0 &&
        <p className="footnote">{leader} won more games even though {away.goals > home.goals ? g.away : g.home} scored more goals.</p>}
    </section>
    <p className="missing">The archive has no verified start time, arena, coaches or player details for this game.</p>
    <a className="permalink" href={'#/games/' + g.id}>Game permalink</a>
  </article>
}

function TeamTable({ data, view }: Props) {
  return <section className="panel standings">
    <table>
      <caption>Sorted by wins. Select a team for its results. Losses include overtime and shootouts.</caption>
      <thead><tr>{['Team', 'GP', 'W', 'L', 'GF', 'GA'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{records(view.games).map(row =>
        <tr key={row.team}>
          <th scope="row"><a href={link({ ...view.filters, team: row.team })}>{data.teams[row.team]}</a></th>
          <td>{row.played}</td><td>{row.wins}</td><td>{row.played - row.wins}</td><td>{row.gf}</td><td>{row.ga}</td>
        </tr>)}</tbody>
    </table>
    <p>GP = games played · W = wins · L = losses · GF / GA = goals for / against. Final totals include the single shootout bonus goal. These records do not calculate league standings points.</p>
  </section>
}

function Sources({ data }: { data: Archive }) {
  const { source } = data
  return <section className="panel sources">
    <h2>Historical results</h2>
    <p>FiveThirtyEight’s <a href="https://github.com/fivethirtyeight/data/blob/master/nhl-forecasts/README.md">NHL Elo game file</a>, captured by the Internet Archive on March 6, 2025, via
      {' '}<a href={source.catalog}>Item Response Warehouse</a>.
      {' '}<a href="https://stanford.redivis.com/datasets/cmd7-7vaxr1d2k/tables/yypx-ftmawt4qt?v=7.4">{source.version}</a> · <a href={source.licenseUrl}>{source.license}</a>.</p>
    <p>We selected two seasons from the results table, normalized dates and team codes, and converted the outcomes to JSON. We assigned local game IDs and computed win totals.
      Games use the designated home team, which can play away from its own arena. Only source-flagged neutral sites are marked.</p>
    {data.seasons.map(s => <p key={s.id}><strong>{seasonLabel(s.id)}</strong> · {format(s.games.filter(g => g.phase === 'R').length)} regular games
      {' '}and {s.games.filter(g => g.phase === 'P').length} playoff games through {labelDay(s.through)}.</p>)}
    <h2>Scope and timing</h2>
    <p>Dates refer to games as played. Earlier schedules, postponement announcements and first publication times are unavailable.
      The date filter includes final results through the selected day. Counts match <a href="https://records.nhl.com/history/attendance">league totals</a>.
      The versioned archive keys are separate from official NHL IDs.</p>
    <p>Start times, arenas, coaches, rosters and shot locations are unavailable in this archive.</p>
    <p>OT = overtime, 2OT = double overtime, SO = shootout. All decisions count once. Playoffs have no shootouts.
      No live feed, forecasts or accuracy claims are included.</p>
    <h2>Snapshot identity</h2>
    <p>Source retrieved <time dateTime={source.acquiredAt}>{source.acquiredAt}</time>.</p>
    <p>Source CSV SHA-256 <code>{source.sha256}</code></p>
    <p>Results snapshot SHA-256 <code>{lock.sha256}</code></p>
  </section>
}

function Results({ data, view }: Props) {
  if (view.tab === 'sources') return <Sources data={data} />
  return <>
    <Filters data={data} view={view}/>
    <div className="counts">
      <span role="status">{format(view.games.length)} {view.games.length === 1 ? 'game' : 'games'} · Through {labelDay(view.filters.through)}</span>
      {view.tab === 'games' && view.games.length > 0 && <a href="#log" onClick={e => {
        e.preventDefault()
        document.getElementById('log')?.focus({ preventScroll: true })
        document.getElementById('log')?.scrollIntoView()
      }}>Game log ↓</a>}
    </div>
    {!view.games.length ? <Notice title="No games in this selection">
      <a href={link({ ...initial(view.season), phase: view.filters.phase }, view.tab)}>Show all games in this phase</a></Notice>
      : view.tab === 'teams' ? <TeamTable data={data} view={view}/>
        : <div className="columns"><GameLog data={data} view={view}/><Detail data={data} view={view}/></div>}
  </>
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return <div className="panel notice"><h2>{title}</h2>{children}</div>
}

function App() {
  const route = useRoute()
  const { data, isError, refetch } = useQuery({queryKey: ['archive', lock.sha256], queryFn: ({ signal }) => fetchArchive(signal), retry: false, staleTime: Infinity })
  const view = data && resolve(data, route)
  const title = view?.tab === 'sources' ? 'Sources & coverage' : view?.tab === 'teams' ? 'Team records' : 'NHL results'
  const locationKey = route.path + '?' + route.params
  useEffect(() => {
    document.title = title + ' · Blue Line'
    const detail = route.path.startsWith('/games/') && document.getElementById('game')
    if (detail) {
      detail.focus({ preventScroll: true })
      // A game can be taller than the viewport. Keep its date and score visible.
      detail.scrollIntoView({ block: 'start' })
    } else if (document.activeElement?.closest('.pager')) {
      document.getElementById('log')?.focus({ preventScroll: true })
      document.getElementById('log')?.scrollIntoView()
    } else if (!document.activeElement || ['BODY', 'MAIN', 'ARTICLE'].includes(document.activeElement.tagName)) {
      document.getElementById('main')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [locationKey, route.path, title, data])
  return <>
    <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to results</a>
    <header><div className="bar wrap">
      <a className="brand" href="#/"><img src={base + 'mark.svg'} width="36" height="36" alt=""/>BLUE LINE</a>
      {data && view && <Navigation data={data} view={view}/>}
    </div></header>
    <main className="wrap" id="main" tabIndex={-1}>
      <div className="intro"><div><p>Historical archive {view && ' / ' + seasonLabel(view.season.id)}</p><h1>{title}</h1></div>
        <span>Final scores only · No live forecasts</span></div>
      {data ? view ? <Results data={data} view={view}/> : <Notice title="This archive view is unavailable">
        <a href="#/">Return to results</a></Notice>
        : isError ? <Notice title="Results unavailable"><p role="alert">We could not verify the results file. No scores are shown.</p>
          <button onClick={() => void refetch()}>Try again</button></Notice>
          : <p role="status">Checking historical results…</p>}
    </main>
    <footer className="wrap">
      <div>Results adapted from <a href="https://itemresponsewarehouse.org/tables/fivethirtyeight_nhl_1917_2023/">FiveThirtyEight via IRW</a>
        {' '}· <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · <a href={view ? link(view.filters, 'sources') : '#/sources'}>Source notes</a>
        <p>Independent archive. No NHL affiliation.</p></div>
      <div><a href="https://github.com/roni-altshuler/nhl_predictor">GitHub</a> · <a href={base + 'THIRD_PARTY_NOTICES.md'}>Dependency licenses</a>
        <p data-testid="build-version" title={__APP_COMMIT__}>Build {__APP_COMMIT__ === 'local-preview' ? 'local preview' : __APP_COMMIT__.slice(0, 8)}</p></div>
    </footer>
  </>
}

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}><App /></QueryClientProvider></StrictMode>)
