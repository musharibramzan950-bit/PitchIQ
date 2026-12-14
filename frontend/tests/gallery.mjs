// Run from frontend/ after building the app. Uses a separate, temporary bookmark store.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright-core'

const output = resolve('../docs/screenshots')
const assets = process.env.PITCHIQ_DETAILS
const temp = await mkdtemp(join(tmpdir(), 'pitchiq-screens-'))
const server = spawn(process.env.PYTHON || 'python', [
  '-B', 'run.py', '--no-browser', '--port', '0', '--database', join(temp, 'gallery.sqlite')
], { cwd: '..', windowsHide: true })
server.stderr.pipe(process.stderr)
let browser
try {
  const url = await new Promise((resolve, reject) => {
    server.stdout.on('data', chunk => {
      const address = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)
      if (address) resolve(address[0])
    })
    server.once('error', reject)
    server.once('exit', code => reject(new Error('Server stopped: ' + code)))
  })
  await mkdir(output, { recursive: true })
  if (assets) await mkdir(assets, {recursive: true})
  browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 1200 },
    deviceScaleFactor: 1.25, reducedMotion: 'reduce'
  })
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('response', r => { if (!r.ok()) errors.push(r.url()) })
  const ready = async selector => {
    await page.locator(selector).first().waitFor()
    await page.evaluate(async () => {
      await document.fonts.ready
      const stadium = new Image()
      stadium.src = '/stadium.jpg'
      await Promise.all([...document.images, stadium].map(image => image.decode()))
      window.scrollTo(0, 0)
    })
    await page.mouse.move(3, 3)
  }
  const capture = async (name, start, end) => {
    await ready(end)
    const width = page.viewportSize().width
    const padding = width < 600 ? 10 : 16
    const top = start ? Math.floor((await page.locator(start).boundingBox()).y - padding) : 0
    const last = await page.locator(end).boundingBox()
    const height = Math.ceil(last.y + last.height + padding) - top
    await page.screenshot({
      path: join(output, name + '.png'), fullPage: true,
      clip: { x: 0, y: top, width, height }, animations: 'disabled'
    })
    console.log(name, width, height)
  }
  const detail = async (name, selector) => {
    if (!assets) return
    await ready(selector)
    await page.locator(selector).screenshot({path: join(assets, name + '.png')})
  }
  const button = name => page.getByRole('button', {name, exact: typeof name === 'string'})
  await page.goto(url, { waitUntil: 'networkidle' })
  await button(/Change away team/).click()
  await page.getByRole('textbox').fill('Arsenal')
  await button(/Arsenal/).click()
  await page.locator('.outcome').filter({hasText:'Arsenal'}).waitFor()
  await capture('match-predictor', null, '.score')
  await capture('form-and-drivers', '.trend', '.drivers')
  await detail('logo', '.logo')
  await detail('stadium', '.stadium')
  await detail('drivers', '.drivers')
  await detail('win', '.probability')
  await detail('score', '.score')
  await button('Score matrix').click()
  await capture('score-matrix', null, '.matrix')
  await detail('matrix', '.matrix')
  await detail('ranked', '.ranked')
  await button('Overview').click()
  await button('Match settings').click()
  await button('Neutral venue').click()
  await page.locator('.neutral').waitFor()
  await detail('neutral', '.probability')
  await page.getByRole('link', {name:'Model Lab'}).click()
  await capture('model-lab', null, '.lab .overview')
  await detail('calibration', '.calibration')
  await page.getByRole('link', {name:'Predictor'}).click()
  await button('Match settings').click()
  await button(/Manchester City at home/).click()
  await page.locator('.neutral').waitFor({state:'detached'})
  await page.setViewportSize({width: 414, height: 1000})
  await capture('mobile', null, '.score')
  if (errors.length) throw Error(errors.join(', '))
} finally {
  await browser?.close()
  server.kill()
  await rm(temp, { recursive: true, force: true, maxRetries: 3 })
}
