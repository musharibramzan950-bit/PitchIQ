import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const temp = await mkdtemp(join(tmpdir(), 'pitchiq-'))
const server = spawn(
  process.env.PYTHON || 'python',
  ['run.py', '--no-browser', '--port', '0', '--database', join(temp, 'db.sqlite')],
  { cwd: '..', windowsHide: true },
)
server.stderr.pipe(process.stderr)
let browser
try {
  const url = await new Promise((resolve, reject) => {
    server.stdout.on('data', (chunk) => {
      const address = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)
      if (address) resolve(address[0])
    })
    server.once('error', reject)
    server.once('exit', (code) => reject(new Error('Server exit ' + code)))
  })
  browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
  })
  page.on('requestfailed', (r) => {
    if (!r.failure()?.errorText?.includes('ERR_ABORTED')) errors.push(r.url())
  })
  const snapshot = async (name) => {
    if (process.env.SNAPSHOTS)
      await page.screenshot({ path: join(process.env.SNAPSHOTS, name + '.png'), fullPage: true })
  }
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
  const link = (name) => page.getByRole('link', { name, exact: true })
  const fits = async () =>
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'Page overflow',
    )
  const overview = async () => page.locator('.drivers').waitFor()
  const ready = async () => {
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
  }
  await page.goto(url)
  await overview()
  await ready()
  await snapshot('dashboard')
  assert.equal(await page.locator('.outcome').count(), 3)
  assert.equal(await page.locator('.driver').count(), 5)
  const before = await page.locator('.outcome strong').first().textContent()
  await button('Swap teams').click()
  await overview()
  assert.notEqual(before, await page.locator('.outcome strong').first().textContent())
  await button(/Change home team/).click()
  await page.getByRole('textbox').fill('arsen')
  await button(/Arsenal/).click()
  await overview()
  await button('Match settings').click()
  await button('Neutral venue').click()
  await overview()
  await page.locator('.neutral').waitFor()
  await button('Simulate match').click()
  await button('Pause').click()
  await button('Resume').click()
  await button('Full time').click()
  await button('Simulate again').click()
  await page.keyboard.press('Escape')
  await button('Save matchup').click()
  await button('Unsave matchup').waitFor()
  await page.reload()
  await link('Saved').click()
  await page.locator('.saved-link').click()
  await page.locator('.neutral').waitFor()
  await button('Unsave matchup').click()
  await button('Save matchup').waitFor()
  const download = page.waitForEvent('download')
  await button('Download CSV').click()
  const file = await download
  const content = await readFile(await file.path(), 'utf8')
  assert(
    content.includes('Arsenal') &&
      content.includes('Probability') &&
      content.split('\n').length >= 441,
  )
  await button('Team comparison').click()
  await page.getByLabel('Comparison period').selectOption('5')
  assert.equal(await page.locator('.stat').count(), 7)
  await button('Head-to-head').click()
  await page.getByLabel('Meetings period').selectOption('10')
  assert.equal(await page.locator('.match-row').count(), 10)
  await button('Score matrix').click()
  await page.locator('.grid button').first().click()
  assert((await page.locator('.matrix-note').textContent()).includes('0 – 0'))
  await snapshot('matrix')
  await button('Overview').click()
  for (const league of ['La Liga', 'Bundesliga', 'Serie A', 'Ligue 1', 'Premier League']) {
    await page.locator('.league-button').click()
    await page.locator('.menu').getByText(league, { exact: true }).click()
    await overview()
    await link('League Table').click()
    await page.getByLabel('Sort teams').selectOption('elo')
    await ready()
    const count = await page.locator('tbody tr').count()
    assert.equal(count, ['Ligue 1', 'Bundesliga'].includes(league) ? 18 : 20)
    await page.waitForFunction(
      () => Array.from(document.images).every((im) => im.complete),
      undefined, {timeout: 60000},
    )
    assert.deepEqual(
      await page.evaluate(() => Array.from(document.images)
        .filter((im) => im.naturalWidth === 0).map((im) => im.src)),
      [],
    )
    await page.locator('tbody button').first().click()
    await overview()
  }
  await link('Model Lab').click()
  await page.locator('.calibration').waitFor()
  await snapshot('model')
  await fits()
  await link('Predictor').click()
  await page.goto(url + '/#predictor')
  await page.reload()
  await overview()
  for (const width of [1024, 768, 640, 390, 320]) {
    await page.setViewportSize({ width, height: 850 })
    await fits()
    if (width === 390) await snapshot('mobile')
    for (const name of ['Team comparison', 'Head-to-head', 'Score matrix', 'Overview']) {
      await button(name).click()
      await fits()
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'Passed browser checks for all five leagues, 96 crests, navigation, settings, simulation, downloads, persistence, analysis tabs and responsive layouts.',
  )
} finally {
  await browser?.close()
  server.kill()
  await rm(temp, { recursive: true, force: true, maxRetries: 3 })
}
