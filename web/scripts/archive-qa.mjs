// One signed-out production session, with failure simulations kept separate.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import path from 'node:path'

const require = createRequire(import.meta.url)
const output = path.resolve(process.env.QA_OUTPUT_DIR || 'test-results')
await mkdir(output, { recursive: true })
const basePath = process.env.QA_BASE_PATH || '/'
assert.ok(['/', '/nhl_predictor/'].includes(basePath))
const port = process.env.QA_PORT || '8891'
const base = new URL(process.env.QA_BASE_URL || 'http://127.0.0.1:' + port + basePath)
assert.equal(base.pathname, basePath)
const onHost = Boolean(process.env.QA_BASE_URL)
const expected = process.env.APP_COMMIT || process.env.GITHUB_SHA
if (onHost) {
  assert.match(expected || '', /^[a-f0-9]{40}$/)
  assert.equal(base.protocol, 'https:')
}
const server = onHost ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host',
  '127.0.0.1', '--port', port, '--strictPort'], { env: { ...process.env, APP_BASE_PATH: basePath } })
const checks = []
const errors = []
let browser
const check = async (name, task) => {
  await task()
  checks.push(name)
  console.log('PASS ' + name)
}
try {
  if (server) {
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) throw new Error('Unable to start preview')
      try { if ((await fetch(base)).ok) break } catch { /* bounded local startup */ }
      await new Promise(resolve => setTimeout(resolve, 100))
    }
  }
  browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH, args:['--no-sandbox'] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1040 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  page.setDefaultTimeout(7000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  page.on('request', r => {
    if (!r.url().startsWith(base.href) || /demo\.json|fixture\.html/.test(r.url())) errors.push(r.url())
  })
  const go = async hash => {
    await page.goto(base.href + hash)
    await page.locator('.panel').first().waitFor()
  }
  const text = async (selector, regex) => assert.match(await page.locator(selector).innerText(), regex)
  const noOverflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const axe = async () => {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
    const report = await page.evaluate(async () => window.axe.run(document,
      { runOnly: { type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa'] } }))
    assert.deepEqual(report.violations.map(v => [v.id, v.nodes.map(n => n.target)]), [])
  }
  const link = name => page.getByRole('link', { name, exact:true })
  const select = (name, value) => page.getByRole('combobox', { name, exact:true }).selectOption(value)
  const cutoff = async date => {
    await page.getByLabel('Results through').fill(date)
    await page.getByRole('button', { name:'Apply' }).click()
    await page.waitForURL(url => url.hash.includes('through=' + date))
  }
  await check('Default observed results, matching build, pinned archive and licenses', async () => {
    await go('')
    await text('.detail', /St. Louis Blues/)
    await text('.detail', /Boston Bruins/)
    await text('.series', /St. Louis Blues won the series 4–3/)
    await text('.missing', /no verified start time/)
    assert.equal(await page.locator('.numbers').innerText(), '4–1')
    const response = await page.request.get(base.href + 'version.json')
    assert.equal(response.status(), 200)
    const version = await response.json()
    assert.equal(version.commit, await page.getByTestId('build-version').getAttribute('title'))
    if (expected) assert.equal(version.commit, expected)
    assert.equal(version.basePath, basePath)
    assert.equal(version.data, 'observed-results')
    assert.deepEqual(version.seasons, ['20172018','20182019'])
    const payload = await page.request.get(base.href + 'data/archive.json')
    assert.equal(payload.status(), 200)
    assert.equal(version.archiveSha256, createHash('sha256').update(await payload.body()).digest('hex'))
    assert.deepEqual(await payload.body(), await readFile('public/data/archive.json'))
    assert.equal(await page.locator('link[rel=icon]').getAttribute('href'), basePath + 'mark.svg')
    assert.ok(await page.locator('.brand img').evaluate(img => img.complete && img.naturalWidth > 0))
    const notice = await page.request.get(new URL(await link('Dependency licenses').getAttribute('href'),base).href)
    assert.equal(await notice.text(), await readFile('public/THIRD_PARTY_NOTICES.md','utf8'))
    assert.equal(await link('CC BY 4.0').getAttribute('href'),'https://creativecommons.org/licenses/by/4.0/')
  })
  for (const [width,height] of [[1440,1050],[768,1024],[390,844],[320,568]]) {
    await check('Results, team records and sources at ' + width + 'px', async () => {
      await page.setViewportSize({ width, height })
      await go('#/')
      await page.locator('.detail').waitFor()
      await noOverflow()
      await axe()
      await page.screenshot({ path: path.join(output, 'archive-' + width + '.png'), fullPage:true })
      await link('Team records').click()
      await page.locator('.standings table').waitFor()
      assert.equal(await page.locator('tbody tr').count(), 16)
      await noOverflow()
      await axe()
      await link('Sources').click()
      await page.locator('.sources').waitFor()
      assert.equal(await link('irw_competitions v7.4').getAttribute('href'),'https://stanford.redivis.com/datasets/cmd7-7vaxr1d2k/tables/yypx-ftmawt4qt?v=7.4')
      assert.equal(await link('NHL Elo game file').getAttribute('href'),'https://github.com/fivethirtyeight/data/blob/master/nhl-forecasts/README.md')
      await text('.sources', /rosters and shot locations are unavailable/)
      await noOverflow()
      await axe()
    })
  }
  await check('Keyboard skip, game log, prior series only, permalink and reload', async () => {
    await go('#/')
    await page.locator('.skip').focus()
    await page.keyboard.press('Enter')
    assert.ok(await page.locator('main').evaluate(e => e === document.activeElement))
    await link('Game log ↓').focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    assert.ok(await page.locator('.result').first().evaluate(e => e === document.activeElement))
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await page.waitForURL(u => u.hash.includes('20190609-BOS-STL'))
    await page.locator('#game:focus').waitFor()
    assert.equal(await page.locator('.numbers').innerText(), '5–1')
    assert.ok(await page.locator('.score').evaluate(e => {
      const rect = e.getBoundingClientRect()
      return rect.top >= 0 && rect.bottom <= innerHeight
    }), 'The selected game title, date and score must be visible on short screens')
    await page.locator('.result').nth(5).click()
    await page.locator('.trail a').nth(1).waitFor()
    await page.getByText('Tied 1–1').waitFor()
    await text('.series', /Tied 1–1/)
    assert.equal(await page.locator('.trail a').count(), 2)
    await text('.score', /Overtime/)
    await link('Game permalink').click()
    await page.waitForURL(u => u.hash.endsWith('20190529-STL-BOS'))
    await page.reload()
    await page.locator('.result').first().waitFor()
    await text('.result:first-of-type time >> nth=0', /May 29/)
    await text('.series', /Tied 1–1/)
  })
  await check('Season switch, phase, date cutoff, early blank, team records and paging', async () => {
    await go('#/')
    await select('Season','20172018')
    await page.getByText('Washington Capitals won the series 4–1').waitFor()
    await text('.score', /Vegas Golden Knights/)
    assert.equal(await page.locator('.numbers').innerText(), '4–3')
    await text('.counts', /84 games/)
    await cutoff('2017-10-05')
    await page.getByText('No games in this selection').waitFor()
    assert.equal(await page.locator('.detail').count(), 0)
    await link('Source notes').click()
    await page.locator('.sources').waitFor()
    await link('Results').click()
    await page.getByText('No games in this selection').waitFor()
    assert.equal(await page.getByLabel('Results through').inputValue(), '2017-10-05')
    await link('Regular season').click()
    await page.locator('.log').waitFor()
    await select('Team','MTL')
    await page.getByText('Final · Shootout').waitFor()
    await link('Clear filters').click()
    await page.getByText(/1,271 games/).waitFor()
    await link('Team records').click()
    await page.locator('.standings table').waitFor()
    assert.equal(await page.locator('tbody tr').count(),31)
    await link('Toronto Maple Leafs').click()
    await page.getByText(/82 games/).waitFor()
    await link('Older →').click()
    await page.waitForURL(url => url.hash.includes('page=2'))
    await text('.pager', /9–16 of 82/)
    await page.goBack()
    await text('.pager', /1–8 of 82/)
  })
  await check('Neutral site, multi-OT and bad archive key with recovery', async () => {
    await go('#/games/v74-20182019-R-20181101-WPG-FLA')
    await text('.score', /Neutral site/)
    await go('#/games/v74-20182019-P-20190507-DAL-STL')
    await text('.score', /Double overtime/)
    await go('#/games/v74-20182019-P-20190612-STL-BOS?through=2019-06-01')
    await page.getByText('This archive view is unavailable').waitFor()
    assert.equal(await page.locator('.result').count(), 0)
    await link('Return to results').click()
    await page.locator('.detail').waitFor()
  })
  assert.deepEqual(errors, [])
  if (!onHost) await check('Isolated local missing or modified snapshot and successful retry', async () => {
    const failure = await browser.newPage()
    failure.setDefaultTimeout(6000)
    for (const mock of [{ status:503, body:'missing' },{ status:200, body:'{"kind":"observed-results"}' }]) {
      await failure.route('**/data/archive.json', r => r.fulfill(mock))
      await failure.goto(base.href)
      await failure.getByRole('alert').waitFor()
      assert.equal(await failure.locator('.result,.detail').count(),0)
      await failure.unroute('**/data/archive.json')
      await failure.getByRole('button',{name:'Try again'}).click()
      await failure.locator('.detail').waitFor()
    }
    await failure.close()
  })
  await writeFile(path.join(output, 'archive-summary.json'), JSON.stringify({
    status:'passed', base:base.href, browser:browser.version(), checks, errors,
  },null,2))
} finally {
  await browser?.close()
  server?.kill('SIGTERM')
}
