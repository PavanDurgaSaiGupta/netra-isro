// Run against a production build with npm run test:cockpit.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')

async function main() {
  const server = await (await import('vite')).preview({ preview: { port: 0, host: '127.0.0.1' } })
  const url = server.resolvedUrls.local[0]
  let browser
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || undefined,
      args: ['--enable-unsafe-swiftshader'],
    })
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
      await page.getByText('Object names',{exact:true}).click()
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
