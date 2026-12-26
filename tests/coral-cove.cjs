// Run against the built Astro preview using node tests/coral-cove.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 667, height: 375 }, hasTouch: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(7000);
    page.on('pageerror', console.error);
    await page.goto('http://localhost:4321/edulearnlabs/math-games/');
    await page.locator('.grid a[href$="/shape-matching-for-preschool/"]').first().tap();
    await page.locator('[data-play]').tap({ force: true });
    const frame = page.frameLocator('.overlay iframe');
    await frame.locator('#sound').tap();
    await frame.locator('#play').tap();
    for (let i = 1; i <= 6; i++) {
      const target = await frame.locator('strong').getAttribute('data-shape');
      if (i === 1) await frame.locator('#choices button:not([data-shape='+target+'])').first().tap();
      await frame.getByRole('button', {name:target,exact:true}).tap();
      await frame.locator('#card .filled').nth(i - 1).waitFor();
      await frame.locator('.sent').waitFor({ state: 'detached' });
    }
    await frame.locator('#finish').tap();
    await page.locator('.overlay iframe').waitFor({ state: 'detached' });
    const sessions = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')).sessions);
    assert.equal(sessions.length, 1);
    const [s] = sessions;
    assert.equal(s.game, 'shape-match-prek');
    assert.equal(s.questions, 6);
    assert.equal(s.firstTry, 5);
    assert.equal(s.missed.length, 1);
    assert.equal(s.completed, true);
    console.log('Coral Cove touch play and saved progress passed');
  } finally { await browser.close(); }
})();
