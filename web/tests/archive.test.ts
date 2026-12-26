import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { decisionLabel, decodeArchive, matchup, meetings, records, results, seriesName, winner } from '../src/archive/data.ts'
import { initial, link, resolve } from '../src/archive/selection.ts'
import { parseRoute } from '../src/lib/router.ts'

const bytes = Uint8Array.from(readFileSync(new URL('../public/data/archive.json', import.meta.url)))
const archive = await decodeArchive(bytes.buffer)
const [latest, earlier] = archive.seasons
const games = archive.seasons.flatMap(s => s.games)
const view = (hash: string) => resolve(archive, parseRoute(hash))
const final2019 = 'v74-20182019-P-20190612-STL-BOS'
const final2018 = 'v74-20172018-P-20180607-WSH-VGK'

test('archive binds the reviewed bytes to the original source and versioned keys', async () => {
  assert.equal(archive.source.creator, 'FiveThirtyEight')
  assert.equal(archive.source.version, 'irw_competitions v7.4')
  assert.equal(archive.source.doi, '10.57761/c54f-m505')
  assert.equal(archive.source.sha256, 'dbcf5ea3c8e4b0c9dfa0d5c838e0f0fee988961e912cd6afbce30f5a1a1ea05f')
  assert.deepEqual(archive.seasons.map(s => [s.id, s.games.length]), [['20182019', 1358], ['20172018', 1355]])
  assert.equal(new Set(games.map(g => g.id)).size, 2713)
  const edited = bytes.slice()
  edited[edited.length - 1] = 32 // Same JSON with different trailing whitespace.
  await assert.rejects(decodeArchive(edited.buffer), /Unexpected results snapshot/)
})

test('team and game links retain the season, phase, date and correct page', () => {
  assert.equal(view('#/')?.selected.id, final2019)
  const filters = { ...initial(earlier), phase: 'R' as const, team: 'TOR' }
  const last = view(link(filters, 'games', 11))
  assert.ok(last)
  assert.deepEqual([last.games.length, last.pages, last.rows.length], [82, 11, 2])
  assert.deepEqual(last.rows.map(g => g.day), ['2017-10-07', '2017-10-04'])
  const target = 'v74-20172018-R-20171004-TOR-WPG'
  const detail = view(link(filters, 'games', 11, target))
  assert.deepEqual(detail?.filters, filters)
  assert.equal(detail?.selected.id, target)
  assert.equal(view('#/games/' + target)?.selected.id, target)
  assert.deepEqual(view(link(filters, 'teams'))?.filters, { ...filters, team: '' })
  assert.equal(view(link(filters, 'sources'))?.season.id, earlier.id)
  assert.deepEqual(view('#/games?phase=P&through=2018-10-03')?.rows, [])
})

test('unknown archive keys and conflicting selections cannot silently open another game', () => {
  for (const query of ['through=2019-06-11', 'through=2019-06-13', 'through=2019-02-29',
    'phase=R', 'season=20172018', 'team=TOR', 'page=2']) {
    assert.equal(view('#/games/' + final2019 + '?' + query), null, query)
  }
  for (const path of ['games/2018030417', 'games/v74-20182019-P-20190612-BOS-STL',
    'games?season=20192020', 'games?phase=X', 'games?team=constructor', 'games?team=SEA',
    'games?through=2018-10-02', 'games?page=0', 'games?page=12', 'teams?team=BOS', 'teams?page=2']) {
    assert.equal(view('#/' + path), null, path)
  }
})

test('ambiguous filters, unsupported query fields and nondecimal page numbers fail closed', () => {
  for (const query of ['through=2019-06-12&through=2019-05-29', 'team=STL&team=BOS',
    'date=2019-05-29', 'phase=P&extra=1', 'page=1e0']) {
    assert.ok(view('#/games?' + query) === null, query)
  }
})

test('settled finals count each game once including shootout and double overtime', () => {
  assert.ok(games.every(game => decisionLabel[game.decision]))
  const shootout = view('#/games/v74-20172018-R-20171005-MTL-BUF')!.selected
  const overtime = view('#/games/v74-20182019-P-20190507-DAL-STL')!.selected
  assert.deepEqual([shootout.decision, winner(shootout), overtime.decision, winner(overtime)], ['SO', 'MTL', '2OT', 'STL'])
  assert.deepEqual(records([shootout]), [
    { team: 'MTL', played: 1, wins: 1, gf: 3, ga: 2 },
    { team: 'BUF', played: 1, wins: 0, gf: 2, ga: 3 },
  ])
  const table = records(results(latest, 'R', latest.through))
  assert.deepEqual(table[0], { team: 'TBL', played: 82, wins: 62, gf: 325, ga: 222 })
  assert.equal(table.reduce((sum, team) => sum + team.wins, 0), 1271)
})

test('records and series history stop on the selected date, including that day', () => {
  const early = results(latest, 'R', '2018-10-06', 'TOR')
  assert.deepEqual(early.map(g => g.day), ['2018-10-06', '2018-10-03'])
  assert.deepEqual(records(early).find(t => t.team === 'TOR'), { team: 'TOR', played: 2, wins: 1, gf: 6, ga: 7 })
  const gameTwo = view('#/games/v74-20182019-P-20190529-STL-BOS')!.selected
  assert.equal(seriesName(latest, gameTwo), 'Stanley Cup Final')
  assert.deepEqual(meetings(latest, gameTwo).map(winner), ['BOS', 'STL'])
  assert.equal(seriesName(latest, results(latest, 'P', '2019-04-10', 'STL')[0]), 'First round')
})

test('the two title games close their own seasons with the correct score and series totals', () => {
  for (const [season, key, team, score, series] of [
    [earlier, final2018, 'WSH', [4, 3], [4, 1]],
    [latest, final2019, 'STL', [4, 1], [4, 3]],
  ] as const) {
    const game = view('#/games/' + key)!.selected
    assert.equal(game.day, season.through)
    assert.equal(seriesName(season, game), 'Stanley Cup Final')
    assert.equal(winner(game), team)
    assert.deepEqual([game.awayGoals, game.homeGoals], score)
    const totals = matchup(season, game)
    assert.deepEqual([totals.away.wins, totals.home.wins], series)
  }
})

test('matchup totals separate wins from goals on ice and exclude later results', () => {
  const final = matchup(latest, view('#/')!.selected)
  assert.deepEqual([final.away.wins, final.away.goals, final.home.wins, final.home.goals], [4, 18, 3, 22])
  const second = matchup(latest, view('#/games/v74-20182019-P-20190529-STL-BOS')!.selected)
  assert.deepEqual([second.series.length, second.away.overtimeWins, second.home.goals], [2, 1, 6])
  const opener = matchup(earlier, view('#/games/v74-20172018-R-20171005-MTL-BUF')!.selected)
  assert.deepEqual([opener.away.shootoutWins, opener.away.wins, opener.away.goals, opener.home.goals], [1, 1, 2, 2])
})
