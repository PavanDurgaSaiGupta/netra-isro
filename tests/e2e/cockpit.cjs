// Run against a production build with npm run test:cockpit.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')

// Exercise the production CSP, real worker and storage with deterministic GP data.
async function checkSharedCatalog(browser,url) {
  const { snapshot } = await import('../orbitFixture.mjs')
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors = []
  const workers = []
  let mode='valid'
  page.on('pageerror',e=>errors.push(e.message))
  page.on('worker',w=>workers.push(w.url()))
  page.setDefaultTimeout(20000)
  await page.route(/^https:/,route=>{
    const target=new URL(route.request().url())
    if (target.hostname==='celestrak.org') errors.push('Unexpected CelesTrak request')
    if (target.hostname!=='raw.githubusercontent.com' || mode==='blocked') return route.abort()
    const now=Date.now()
    const json=mode==='valid' ? {...snapshot,publishedAt:now-1000,retrievedAt:now} : {schema:1}
    return route.fulfill({status:200,json})
  })
  await page.goto(url+'tracking')
  const fullList = page.locator('.scope-caption').filter({hasText:'15 of 15'})
  await fullList.waitFor()
  await page.locator('.earth-loading').waitFor({state:'detached'})
  assert(workers.some(name=>name.includes('propagation.worker')))
  await page.getByLabel('Data health').click()
  const recent=page.getByRole('button',{name:/Last 48h only/})
  await recent.click()
  assert.match(await page.locator('.scope-caption').innerText(),/≤48h/)
  await recent.click()
  await page.getByLabel('Close panel').click()
  const search = page.getByRole('combobox')
  await search.fill('100607')
  await search.press('Enter')
  await page.locator('.sheet-toggle').click()
  await page.locator('.sat-drawer__tle-box').filter({hasText:'NORAD 100607'}).waitFor()
  await page.keyboard.press('Escape')
  await search.fill('')
  await page.getByLabel('Close panel').click()
  await page.getByRole('button',{name:'Layers',exact:true}).click()
  await page.getByText('Run 6s frame test',{exact:true}).click()
  await page.getByText(/FPS average.*p95 frame time/).waitFor()
  await page.getByText('Battery saver',{exact:true}).click()
  await page.getByText('2D map',{exact:true}).click()
  await page.locator('.map-surface').waitFor()
  assert.equal(await page.locator('.map-surface button').count(),15)
  mode='invalid'
  await page.getByLabel('Data health').click()
  await page.getByText('Check snapshot',{exact:true}).click()
  await page.getByText('Showing the last saved snapshot.').waitFor()
  mode='blocked'
  await page.reload()
  await page.locator('.data-health').filter({hasText:'Cached'}).waitFor()
  await fullList.waitFor()
  assert.deepEqual(errors,[])
  await page.close()
  console.log('Passed snapshot, worker, six-digit search, 2D map and cache recovery')
}

async function main() {
  const server = await (await import('vite')).preview({ preview: { port: 0, host: '127.0.0.1' } })
  const url = server.resolvedUrls.local[0]
  let browser
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || undefined,
      args: ['--enable-unsafe-swiftshader'],
    })
    await checkSharedCatalog(browser,url)
    for (const [width, height] of [[390,844],[1024,768],[1440,900],[320,640],[844,390],[1280,720]]) {
      const page = await browser.newPage({
        viewport: { width,height }, hasTouch: width < 1000, isMobile: width < 1000,
        reducedMotion: width === 320 ? 'reduce' : 'no-preference',
      })
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      page.setDefaultTimeout(15000)
      // Fixed local catalog makes the tests independent of provider outages.
      await page.route(/^https:/, route => route.abort())
      if (width === 1280) {
        await page.addInitScript(()=>{
          const original = HTMLCanvasElement.prototype.getContext
          HTMLCanvasElement.prototype.getContext = function(kind,...args) {
            return kind.includes('webgl') ? null : original.call(this,kind,...args)
          }
        })
      }
      await page.goto(url+'tracking')
      await page.locator('.cockpit').waitFor()
      if (width === 1280) await page.locator('.fallback-list button').first().waitFor()
      else {
        await page.locator('.orbit-workspace canvas').first().waitFor()
        await page.locator('.earth-loading').waitFor({state:'detached'})
      }
      await page.waitForTimeout(600)
      const blocked = await page.evaluate(() =>
        [...document.querySelectorAll('.flight-bar button,.camera-tools button,.clock-strip button,[role=slider]')]
          .filter(el => {
            const r = el.getBoundingClientRect()
            return r.width && !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
          }).map(el=>el.innerText || el.title || el.getAttribute('aria-label'))
      )
      assert.deepEqual(blocked, [], 'Blocked controls at '+width+'px: '+blocked.join(', '))
      await page.getByRole('button',{name:'Layers',exact:true}).click()
      assert.equal(await page.locator('.constellation-lens__pill').count(),4)
      if (width === 1280) await page.getByText('Retry 3D',{exact:true}).waitFor()
      else await page.getByText('Object names',{exact:true}).click()
      await page.getByLabel('Close panel').click()
      await page.getByLabel('Pause clock').click()
      await page.getByRole('button',{name:'Telemetry',exact:true}).click()
      const metrics = page.locator('.measurements')
      const frozen = await metrics.innerText()
      if (width === 390) {
        await page.waitForTimeout(3000)
        assert.equal(await metrics.innerText(),frozen)
      }
      await page.getByLabel('Close panel').click()
      const search = page.getByRole('combobox')
      await search.fill('ISS')
      await search.press('Enter')
      if (width < 1050) await page.locator('.sheet-toggle').click()
      const title = page.locator('.sat-drawer__name')
      await title.waitFor()
      assert.match(await title.innerText(),/ISS/)
      const next = page.getByTitle('Fly camera to next satellite')
      assert(await next.isDisabled())
      if (width < 1050) await page.locator('.sheet-toggle').click()
      await search.fill('')
      await page.getByLabel('Close panel').click()
      if (width < 1050) await page.locator('.sheet-toggle').click()
      await next.click()
      assert.match(await title.innerText(),/IRIDIUM/)
      await page.keyboard.press('Escape')
      await page.locator('.sat-drawer--open').waitFor({state:'detached'})
      assert.deepEqual(errors,[])
      console.log('Passed',width,height)
      await page.close()
    }
  } finally {
    await browser?.close()
    await server.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
