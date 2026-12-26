const { chromium } = require('playwright')
const assert = require('node:assert/strict')

async function checkGame(browser, { url, shape }) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, reducedMotion: 'no-preference' })
  page.setDefaultTimeout(5000)
  try {
    await page.goto(url)
    await page.click('#sound')
    await page.click('#play')
    const choices = page.locator('#choices button')
    assert.equal(await choices.count(), 2)

    const boxBefore = await choices.evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }))
    await page.waitForTimeout(900)
    const boxAfter = await choices.evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }))
    assert.deepEqual(boxAfter, boxBefore, 'choices must stay stationary while awaiting input')

    const mascot = page.locator('.mascot')
    assert.ok(await mascot.count(), 'mascot SVG should be present')
    const animated = await mascot.evaluate(node => [node, ...node.querySelectorAll('*')].some(el =>
      el.getAnimations().some(animation => animation.playState === 'running')
    ))
    assert.ok(animated, 'mascot or a descendant should animate with motion enabled')

    const target = shape
      ? await page.locator('strong').getAttribute('data-shape')
      : await page.locator('strong').textContent()
    const labels = shape
      ? await choices.evaluateAll(nodes => nodes.map(node => node.dataset.shape))
      : await choices.allTextContents()
    const targetIndex = labels.indexOf(target)
    assert.notEqual(targetIndex, -1, 'correct choice should be present')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForTimeout(150)
    assert.equal(await mascot.evaluate(node => [node, ...node.querySelectorAll('*')].some(el =>
      el.getAnimations().some(animation => animation.playState === 'running')
    )), false, 'mascot animations should stop under reduced motion')
    const stationaryBefore = await choices.evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }))
    await page.waitForTimeout(500)
    const stationaryAfter = await choices.evaluateAll(nodes => nodes.map(node => {
      const r = node.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }))
    assert.deepEqual(stationaryAfter, stationaryBefore)
    await choices.nth(targetIndex).click()
    assert.ok(await page.locator('.sent').count(), 'correct selection should trigger delivery')
  } finally {
    await page.close()
  }
}

;(async () => {
  const browser = await chromium.launch()
  try {
    await checkGame(browser, { url: 'http://localhost:4321/edulearnlabs/play/letter-tap-prek/', shape: false })
    await checkGame(browser, { url: 'http://localhost:4321/edulearnlabs/play/shape-match-prek/', shape: true })
    console.log('Mascot motion, reduced motion, stationary choices, and correct selection passed for both games')
  } finally {
    await browser.close()
  }
})().catch(error => {
  console.error(error)
  process.exitCode = 1
})
