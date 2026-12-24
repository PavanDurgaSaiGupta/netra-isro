// Browser emulation only. Run with npm run test:mobile after npm run build.
// NETRA_PUBLIC=1 checks the deployed Pages site and real catalog instead.
const assert = require('node:assert/strict')
const {chromium,webkit,devices} = require('playwright')
const deployed = process.env.NETRA_PUBLIC === '1'

async function runMobile(engine, model, base) {
  const browser = await engine.launch(engine===webkit ? {timeout:120000} : {timeout:120000,
    channel:process.env.BROWSER_CHANNEL || undefined,
    args:['--enable-unsafe-swiftshader']
  })
  const errors=[]
  try {
    const page=await browser.newPage(devices[model])
    page.setDefaultTimeout(20000)
    page.on('pageerror',error=>errors.push(error.message))
    page.on('request',req=>{
      if (new URL(req.url()).hostname==='celestrak.org') errors.push('Browser contacted CelesTrak')
    })
    let release=0
    if (!deployed) {
      const {snapshot}=await import('../orbitFixture.mjs')
      const now=Date.now()
      await page.route(/^https:/,route=>{
        if (new URL(route.request().url()).hostname!=='raw.githubusercontent.com') return route.abort()
        const json=structuredClone(snapshot)
        json.publishedAt=now-60000+release*1000
        json.retrievedAt=now-30000+release*1000
        for (const row of Object.values(json.feeds).flat()) {
          const age = +row.NORAD_CAT_ID===100607 && !release ? 72 : 2
          row.EPOCH=new Date(now-age*3600000).toISOString().slice(0,-1)
        }
        return route.fulfill({json})
      })
    }
    await page.goto(base+'tracking',{waitUntil:'domcontentloaded'})
    const canvas=page.locator('.orbit-workspace canvas').first()
    const webglAvailable = await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))
    if (!webglAvailable) {
      await page.locator('.fallback-list button').first().waitFor()
      await page.getByRole('button',{name:'Layers',exact:true}).tap()
      await page.getByText('2D map',{exact:true}).waitFor()
      console.log(model,'WebGL unavailable, 2D fallback active')
      await page.close()
      return
    }
    await canvas.waitFor()
    await page.locator('.earth-loading').waitFor({state:'detached'})
    const health=page.getByLabel('Data health')
    const sceneCanvas=page.locator('.orbit-workspace canvas').first()
    const box=await sceneCanvas.boundingBox()
    const point={x:box.x+box.width*.5,y:box.y+box.height*.43}
    await page.touchscreen.tap(point.x,point.y)
    await page.waitForTimeout(70)
    await page.touchscreen.tap(point.x,point.y)
    console.log(model,'touch double tap issued at globe focus point',Math.round(point.x),Math.round(point.y))
    await health.filter({hasText:'CelesTrak'}).waitFor()
    const quickSearch=page.getByRole('combobox')
    await quickSearch.fill('ISS')
    await quickSearch.press('Enter')
    await page.locator('.sheet-toggle').waitFor()
    await quickSearch.fill('ISS')
    await quickSearch.press('Enter')
    await page.locator('.sheet-toggle').waitFor({state:'detached'})
    await page.locator('.scope-caption').filter({hasText:'Earth overview'}).waitFor()
    await quickSearch.fill('')
    await page.getByLabel('Close panel').tap()
    const label=page.locator('.scope-caption')
    await label.filter({hasText:deployed ? /\d{2,} of \d{2,}/ : '15 of 15'}).waitFor()
    console.log(model,engine.name(),await label.innerText())
    const close=page.getByLabel('Close panel')
    await page.getByLabel('Pause clock').tap()
    await health.tap()
    const recent=page.getByRole('button',{name:/Last 48h only/})
    await recent.tap()
    if (!deployed) {
      await label.filter({hasText:'14 of 15'}).waitFor()
      release++
      await page.getByText('Check snapshot',{exact:true}).tap()
      await label.filter({hasText:'15 of 15'}).waitFor()
    }
    console.log('Recent filter',await label.innerText())
    await recent.tap()
    await close.tap()
    await page.getByLabel('Resume clock').tap()
    const layers=page.getByRole('button',{name:'Layers',exact:true})
    await layers.tap()
    const test=page.getByText('Run 6s frame test',{exact:true})
    await test.tap()
    await page.getByText('Cancel frame test',{exact:true}).tap()
    await test.tap()
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await page.getByText(/Test interrupted/).waitFor()
    await test.tap()
    const frameReport=page.getByText(/FPS average.*p95 frame time/)
    await frameReport.waitFor()
    console.log(await frameReport.innerText())
    const saver=page.getByText('Battery saver',{exact:true})
    await saver.tap()
    assert(await test.isDisabled())
    assert.equal(await frameReport.count(),0)
    await saver.tap()
    await page.getByText('2D map',{exact:true}).tap()
    await page.locator('.map-surface button').first().waitFor()
    const {width,height}=devices[model].viewport
    await page.setViewportSize({width:height,height:width})
    await page.locator('.fallback-list button').first().tap()
    await page.locator('.sheet-toggle').tap()
    await page.locator('.sat-drawer__name').waitFor()
    await page.locator('.sheet-toggle').tap()
    await page.locator('.fallback-list button').first().tap()
    await page.locator('.sheet-toggle').waitFor({state:'detached'})
    assert.match(await page.locator('.scope-caption').innerText(),/Earth overview/)
    assert.equal(await page.locator('.sheet-toggle').count(),0,'tapping the selected satellite again deselects it')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.deepEqual(errors,[])
    console.log('Passed touch, filter, clock, frame test, map and landscape selection on',model)
  } finally {
    await browser.close()
  }
}

async function main() {
  const server=deployed ? null : await (await import('vite')).preview({preview:{port:0,host:'127.0.0.1'}})
  const base=server?.resolvedUrls.local[0] ?? 'https://pavandurgasaigupta.github.io/netra-isro/'
  try {
    await runMobile(webkit,'iPhone 15',base)
    await runMobile(chromium,'Pixel 7',base)
  } finally { await server?.close() }
}
main().catch(err=>{console.error(err);process.exitCode=1})
