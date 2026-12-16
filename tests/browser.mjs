import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

test(
  'explore the built demo, walk, search, and analyze a local folder without sending code',
  { timeout: 90000 },
  async (t) => {
    const server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
    t.after(() => server.close())
    const browser = await chromium.launch({
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: 'chrome' }),
      args: ['--enable-unsafe-swiftshader'],
    })
    t.after(() => browser.close())
    const page = await browser.newPage({
      viewport: { width: 1100, height: 750 },
      reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    const base = server.resolvedUrls.local[0]
    await page.goto(base)
    await page.waitForSelector('#overlay .label')
    assert.equal(await page.locator('#groups button').count(), 6)
    assert.ok(Number(await page.innerText('#edges')) > 100)
    await page.click('#links')
    await page.click('#search')
    await page.fill('#query', 'Object3D')
    await page.keyboard.press('Enter')
    assert.equal(await page.isVisible('#finder'), false)
    assert.equal(await page.innerText('#detail h2'), 'Object3D.js')
    await page.click('#detail .file')
    assert.equal(await page.innerText('#detail h2'), 'EventDispatcher.js')
    await page.keyboard.press('Escape')
    await page.click('#reset')
    await page.click('#walk')
    await page.waitForSelector('#pad')
    const before = await page.locator('#city').screenshot()
    await page.keyboard.down('w')
    await page.waitForTimeout(500)
    await page.keyboard.up('w')
    const after = await page.locator('#city').screenshot()
    assert.ok(!before.equals(after))
    await page.keyboard.press('Escape')
    await page.waitForSelector('#legend')
    const requests = []
    page.context().on('request', (req) => requests.push(req))
    await page.locator('#folder').setInputFiles(resolve('src'))
    await page.waitForFunction(() => document.querySelector('#projectName').textContent === 'src')
    assert.ok(Number(await page.innerText('#edges')) > 0)
    for (const request of requests) {
      assert.equal(request.method(), 'GET')
      assert.ok(request.url().startsWith(base + 'assets/worker-'))
      assert.equal(new URL(request.url()).search, '')
    }
    await page.click('#help')
    await page.click('#demo')
    await page.waitForFunction(
      () => document.querySelector('#projectName').textContent === 'three.js',
    )
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForSelector('#groups', { state: 'hidden' })
    for (const selector of ['#open', '#walk', '#toggle', '#reset']) {
      const box = await page.locator(selector).boundingBox()
      assert.ok(box && box.x >= 0 && box.x + box.width <= 390)
    }
    assert.deepEqual(errors, [])
  },
)
