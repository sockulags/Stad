import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { serve } from '../scripts/stad.ts'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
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
    await page.click('#history')
    await page.waitForSelector('#timeline')
    assert.equal(await page.innerText('#step'), '23 / 23')
    await page.locator('#position').press('Home')
    assert.equal(await page.innerText('#count'), '93')
    await page.click('#next')
    await page.click('#diff')
    await page.locator('#diffFiles .removed').first().click()
    assert.equal(await page.innerText('#step'), '1 / 23')
    assert.ok(await page.isVisible('#detail'))
    await page.keyboard.press('Escape')
    await page.click('#speed')
    await page.click('#play')
    await page.waitForFunction(() => document.querySelector('#position').value !== '0')
    await page.click('#play')
    await page.click('#endHistory')
    assert.equal(await page.innerText('#count'), '108')
    await page.click('#traffic')
    await page.click('#trafficInfo')
    assert.ok((await page.locator('#pairs .file').count()) > 5)
    await page.locator('#pairs .file').first().click()
    assert.ok((await page.innerText('#detail')).includes('stickprov'))
    await page.click('#reset')
    const requests = []
    page.context().on('request', (req) => requests.push(req))
    await page.locator('#folder').setInputFiles(resolve('src'))
    await page.waitForFunction(() => document.querySelector('#projectName').textContent === 'src')
    assert.ok(Number(await page.innerText('#edges')) > 0)
    const sample = {
      nodes: [
        { id: 1, callFrame: { url: 'file:///test/main.ts' }, children: [2] },
        { id: 2, callFrame: { url: 'file:///test/model.ts' } },
      ],
      samples: [2, 2],
    }
    await page.locator('#cpu').setInputFiles({
      name: 'sample.cpuprofile',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(sample)),
    })
    await page.waitForSelector('#trafficInfo')
    assert.equal(await page.innerText('#trafficSummary'), 'CPU-profil · 1 filpar')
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
    await page.click('#history')
    await page.waitForSelector('#timeline')
    const viewport = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth])
    assert.deepEqual(viewport, [390, 390])

    const repo = mkdtempSync('.git-browser-')
    t.after(() => rmSync(repo, { recursive: true, force: true }))
    const git = (...args) => execFileSync('git', ['-C', repo, ...args])
    git('init', '-q')
    writeFileSync(resolve(repo, 'a.ts'), 'export const price=1')
    git('add', 'a.ts')
    git('-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-qm', 'Initial')
    const local = await serve(repo)
    t.after(() => local.close())
    const url = local.resolvedUrls.local[0]
    assert.equal((await fetch(url + '__stad')).status, 403)
    await page.goto(url + '?local=1')
    await page.waitForSelector('#timeline')
    assert.equal(await page.innerText('#count'), '1')
    writeFileSync(resolve(repo, 'b.ts'), "import './a'")
    await page.waitForFunction(() => document.querySelector('#count').textContent === '2')
    assert.equal(await page.innerText('#added'), '+1')
    assert.equal(await page.innerText('#edges'), '1')
    await page.click('#prev')
    assert.equal(await page.innerText('#count'), '1')
    await page.click('#next')
    rmSync(resolve(repo, 'b.ts'))
    await page.waitForFunction(() => document.querySelector('#count').textContent === '1')
    await page.click('#endHistory')
    await page.click('#history')
    await page.waitForSelector('#timeline')
    assert.deepEqual(errors, [])
  },
)

test(
  'open a mobile archipelago, inspect functions and bring two guests to a room',
  { timeout: 110000 },
  async (t) => {
    const { room } = await import('../scripts/room.ts')
    const { server, key } = await room()
    t.after(() => server.close())
    const base = server.resolvedUrls.local[0]
    assert.equal((await fetch(base + '__room', { method: 'POST' })).status, 403)
    const browser = await chromium.launch({
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: 'chrome' }),
      args: ['--enable-unsafe-swiftshader'],
    })
    t.after(() => browser.close())
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
    await page.goto(base + '#skargard')
    await page.waitForSelector('#pins .pin')
    await page.click('#night')
    await page.click('#directory')
    await page.fill('#islandQuery', 'Kajen')
    await page.click('#islandList button')
    await page.click('#enterCity')
    await page.click('#jobs')
    assert.equal(await page.locator('#workList summary').count(), 4)
    await page.keyboard.press('Escape')
    await page.click('#health')
    await page.click('#filters button:nth-child(2)')
    assert.equal(await page.locator('#riskList button').count(), 2)
    await page.click('#riskList button')
    await page.click('#detail summary')
    await page.click('#detail .symbol')
    assert.equal(await page.locator('#detail .symbol[aria-pressed=true]').count(), 1)
    await page.keyboard.press('Escape')
    const other = await browser.newPage({
      viewport: { width: 420, height: 740 },
      reducedMotion: 'reduce',
    })
    other.on('pageerror', (e) => errors.push(e.message))
    for (const [p, name] of [
      [page, 'Ada'],
      [other, 'Bo'],
    ]) {
      await p.goto(base + '?meet=1#rum=' + key)
      await p.waitForFunction(() => document.querySelector('#count').textContent === '108')
      await p.click('#team')
      await p.fill('#alias', name)
      await p.click('#join button')
    }
    await page.waitForFunction(() => document.querySelector('#people').textContent.includes('Bo'))
    await other.fill('#line', 'Vi ses på gatan!')
    await other.click('#say button')
    await page.waitForSelector('#messages p')
    assert.ok((await page.innerText('#messages')).includes('Vi ses på gatan!'))
    await other.keyboard.press('Escape')
    await other.click('#walk')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#visitors span')
    assert.equal(await page.innerText('#visitors span'), 'Bo')
    await other.click('#team')
    await other.click('#disconnect')
    await page.waitForSelector('#visitors span', { state: 'detached' })
    assert.deepEqual(errors, [])
  },
)

test(
  'standalone edition reads one million lines offline and filters test files on the map',
  { timeout: 150000 },
  async (t) => {
    const folder = mkdtempSync('million-')
    t.after(() => rmSync(folder, { recursive: true, force: true }))
    const program = Array.from({ length: 39 }, (_, i) =>
      [
        '   public int Calculate' + i + '(int value) {',
        '      var result = Math.Abs(value % ' + (i + 2) + ');',
        '      if (result > 128) return value - result;',
        '      return result + ' + i + ';',
        '   }',
      ].join('\n'),
    ).join('\n')
    for (let i = 0; i < 5000; i++) {
      const name = 'Item' + i + (i >= 3500 ? 'Tests' : '')
      const source = [
        'using System;',
        i ? 'using Volume.Item' + (i - 1) + ';' : 'using System.Linq;',
        'namespace Volume.Item' + i + ';',
        'public class ' + name + ' {',
        program,
        '}',
      ].join('\n')
      writeFileSync(resolve(folder, name + '.cs'), source + '\n')
    }
    execFileSync(process.execPath, ['scripts/offline.ts'])
    const browser = await chromium.launch({
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: 'chrome' }),
      args: ['--enable-unsafe-swiftshader'],
    })
    t.after(() => browser.close())
    const page = await browser.newPage({
      viewport: { width: 950, height: 740 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(75000)
    const errors = [],
      network = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
    page.on('request', (req) => {
      if (/^https?:/.test(req.url())) network.push(req.url())
    })
    await page.context().setOffline(true)
    if (process.env.GITHUB_ACTIONS) await page.goto(pathToFileURL(resolve('out/Stad.html')).href)
    else await page.setContent(readFileSync('out/Stad.html', 'utf8'))
    await page.waitForSelector('#overlay .label')
    await page.locator('#folder').setInputFiles(resolve(folder))
    await page.waitForFunction(
      (name) => document.querySelector('#projectName').textContent === name,
      folder,
    )
    const stat = async (selector) => Number((await page.innerText(selector)).replace(/\s/g, ''))
    assert.equal(await stat('#lines'), 1000000)
    assert.equal(await stat('#count'), 5000)
    assert.equal(await stat('#edges'), 4999)
    await page.click('#search')
    await page.fill('#query', 'Item4999Tests.cs')
    await page.keyboard.press('Enter')
    assert.equal(await page.innerText('#detail h2'), 'Item4999Tests.cs')
    await page.keyboard.press('Escape')
    await page.click('#harbor')
    await page.click('#directory')
    await page.locator('#islandList button').first().click()
    assert.match(await page.innerText('.testParts'), /300\s000 testrader/)
    await page.click('#includeTests')
    await page.click('#enterCity')
    assert.equal(await stat('#count'), 3500)
    assert.equal(await stat('#lines'), 700000)
    assert.deepEqual(errors, [])
    assert.deepEqual(network, [])
  },
)
