// Site smoke test: a family's path through the built site, on the throttled profile.
// Run: npm run build && npm run test:e2e   (needs Playwright with Chromium)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const DIST = path.join(__dirname, '..', 'dist');
const BASE = '/edulearnlabs/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (!u.startsWith(BASE)) { res.writeHead(404); return res.end(); }
  let f = path.join(DIST, u.slice(BASE.length));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end(fs.readFileSync(path.join(DIST, '404.html'))); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
let failures = 0;
// Letter Workshop's build is copied in by `npm run sync-game` after the game repo is done. Until then, every check that
// needs /play/word-building-grade-1/ is skipped OUT LOUD (a silent skip proves nothing, see the playbook).
const WORD = 'word-building-grade-1';
const WORD_SYNCED = fs.existsSync(path.join(DIST, 'play', WORD, 'index.html'));
// Quilt Picnic (memory-match-prek) is the same: its pages and the quilt store are checked without a build, and the play
// round trip runs against a labelled STAND-IN frame (see below) until `npm run sync-game -- ../memory-match-prek` is done.
const MEMORY = 'memory-match-prek';
const MEMORY_SYNCED = fs.existsSync(path.join(DIST, 'play', MEMORY, 'index.html'));
// Hedgehog Picnic (count-objects-prek) follows the Quilt Picnic recipe: pages and the parade store need no build, the play
// round trip runs against a labelled STAND-IN frame until `npm run sync-game -- ../count-objects-prek` is done.
const COUNT = 'count-objects-prek';
const COUNT_SYNCED = fs.existsSync(path.join(DIST, 'play', COUNT, 'index.html'));
// Bead Parlor (pattern-repeat-k) follows the same recipe: pages and the bracelet store need no build, the play round trip runs
// against a labelled STAND-IN frame until `npm run sync-game -- ../pattern-repeat-k` is done.
const BEADS = 'pattern-repeat-k';
const BEADS_SYNCED = fs.existsSync(path.join(DIST, 'play', BEADS, 'index.html'));
const skipped = [];
const skip = msg => { console.log(`SKIPPED: game build not synced: ${msg}`); skipped.push(msg); };
let unsyncedMisses = 0; // requests for the missing builds (poster, manifest) that 404 before the sync
// Screenshots only when SHOTS=<folder> is set, for a human to look at.
const shot = (page, name, fullPage = false) => process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage }) : null;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failures++; };

/** Plays a whole Addition Garden session by tapping (tap a bin, then the basket), the way a child without drag would. */
async function playFullGame(page) {
  const game = page.frameLocator('.overlay iframe');
  await game.locator('.ell-start .ell-btn').click({ force: true, timeout: 15000 });
  const center = async loc => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  for (let n = 0; n < 20; n++) {
    if (await game.locator('.ell-end:not([hidden])').count()) break;
    await game.locator('.ell-fill-view[data-phase="build"]').waitFor({ timeout: 15000 });
    const bins = await game.locator('.ell-fill-bin').evaluateAll(els => els.map(e => ({ id: e.dataset.bin, want: Number(e.dataset.want) })));
    const prefill = await game.locator('.ell-cell.is-pre').count();
    const answer = prefill + bins.reduce((t, b) => t + b.want, 0);
    for (const b of bins) for (let i = 0; i < b.want; i++) {
      const from = await center(game.locator(`.ell-fill-bin[data-bin="${b.id}"]`));
      const to = await center(game.locator('.ell-fill-target'));
      await page.mouse.click(from.x, from.y);
      await page.mouse.click(to.x, to.y);
      await page.waitForTimeout(80);
    }
    await game.locator('.ell-fill-choices:not([hidden])').waitFor({ timeout: 15000 });
    await game.locator(`.ell-choice[data-choice="${answer}"]`).click();
    for (let i = 0; i < 100; i++) {
      if (await game.locator('.ell-end:not([hidden])').count()) break;
      if ((await game.locator('.ell-fill-view').getAttribute('data-phase').catch(() => null)) === 'build') break;
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(1300);
  }
  await game.locator('.ell-end').waitFor({ state: 'visible' });
  return game;
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const origin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    // Before the sync, the Letter Workshop poster and asset manifest 404. Counted and reported, never silently dropped.
    if (!WORD_SYNCED && (m.location().url || '').includes(`/play/${WORD}/`)) { unsyncedMisses++; return; }
    if (!MEMORY_SYNCED && (m.location().url || '').includes(`/play/${MEMORY}/`)) { unsyncedMisses++; return; }
    if (!COUNT_SYNCED && (m.location().url || '').includes(`/play/${COUNT}/`)) { unsyncedMisses++; return; }
    if (!BEADS_SYNCED && (m.location().url || '').includes(`/play/${BEADS}/`)) { unsyncedMisses++; return; }
    errors.push(m.text());
  });
  if (!WORD_SYNCED) console.log(`SKIPPED: game build not synced: dist/play/${WORD}/ is missing, so the Letter Workshop play checks below are skipped. Run npm run sync-game -- ../${WORD}, then npm run build && npm run test:e2e.`);
  if (!MEMORY_SYNCED) console.log(`SKIPPED: game build not synced: dist/play/${MEMORY}/ is missing, so the real-game Quilt Picnic checks are replaced by STAND-IN frame checks below (labelled). Run npm run sync-game -- ../${MEMORY}, then npm run build && npm run test:e2e.`);
  if (!COUNT_SYNCED) console.log(`SKIPPED: game build not synced: dist/play/${COUNT}/ is missing, so the real-game Hedgehog Picnic checks are replaced by STAND-IN frame checks below (labelled). Run npm run sync-game -- ../${COUNT}, then npm run build && npm run test:e2e.`);
  if (!BEADS_SYNCED) console.log(`SKIPPED: game build not synced: dist/play/${BEADS}/ is missing, so the real-game Bead Parlor checks are replaced by STAND-IN frame checks below (labelled). Run npm run sync-game -- ../${BEADS}, then npm run build && npm run test:e2e.`);
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
      .observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver(l => { const e = l.getEntries().at(-1); window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    // Runs in the game frame too: remember what the website told the game, to check the contract.
    addEventListener('message', e => { if (e.data && e.data.type === 'HostInit') window.__hostInit = e.data; });
  });
  // The newest game frame, and the HostInit it received.
  const gameFrame = () => page.frames().filter(f => f.url().includes('/play/')).at(-1);
  const hostInit = async () => {
    await page.waitForFunction(() => !!document.querySelector('.overlay iframe')?.contentWindow?.__hostInit, null, { timeout: 15000 });
    return gameFrame().evaluate(() => window.__hostInit);
  };

  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  // Every page: one H1, a title, a description, no layout shift.
  for (const p of ['', 'math-games/', 'math-games/addition-for-grade-1/', 'math-games/subtraction-for-grade-1/', 'math-games/counting-for-preschool/', 'math-games/shape-matching-for-preschool/',
    'language-games/', 'language-games/letter-matching-for-preschool/', 'language-games/word-building-for-grade-1/', 'logic-games/', 'logic-games/memory-match-for-preschool/', 'logic-games/pattern-repeat-for-kindergarten/',
    'grown-ups/', 'privacy/']) {
    const t0 = Date.now();
    await page.goto(origin + BASE + p, { waitUntil: 'load' });
    const loadMs = Date.now() - t0;
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => ({
      h1: document.querySelectorAll('h1').length, title: document.title,
      desc: document.querySelector('meta[name=description]')?.content ?? '', cls: window.__cls, lcp: window.__lcp,
    }));
    check(info.h1 === 1 && info.title && info.desc.length > 50, `/${p}: one H1, title, description`);
    check(info.cls === 0, `/${p}: layout shift ${info.cls.toFixed(3)} (target 0)`);
    check(loadMs < 5000, `/${p}: loaded in ${loadMs} ms throttled, LCP ${Math.round(info.lcp)} ms`);
  }
  const before = errors.length;
  await page.goto(origin + BASE + 'nope/');
  check((await page.locator('h1').textContent()).includes('flew away'), '404 page shows');
  errors.splice(before); // the 404 status itself is expected here
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // Click 1: home to game page. Click 2: Play.
  await page.goto(origin + BASE);
  await shot(page, 'site-home');
  await page.getByRole('link', { name: /Play Addition Garden/ }).click();
  await page.waitForURL(/addition-for-grade-1/);
  await page.waitForTimeout(2500); // let the idle prefetch run
  const prefetched = await page.evaluate(() => document.querySelectorAll('link[rel=prefetch]').length);
  check(prefetched >= 3, `game files prefetched while reading (${prefetched} links)`);
  await shot(page, 'site-game-page');
  await page.locator('[data-play]').click({ force: true });
  check(await page.locator('.overlay iframe').isVisible(), 'Play opens the game full screen (2 clicks from home)');
  const init1 = await hostInit();
  const firstProfile = Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1') || '{"profiles":{}}').profiles))[0];
  check(JSON.stringify(init1.garden) === '{"total":0,"items":[]}', `HostInit carries an empty garden for a garden game: ${JSON.stringify(init1.garden)}`);
  check(!JSON.stringify(init1).includes('p_'), 'HostInit carries no profile id');
  const game = await playFullGame(page);
  await shot(page, 'site-playing-end');
  await game.locator('.ell-end .ell-btn--plain').click(); // Back
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  check(true, 'game Back closes the overlay');

  const store = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  const profiles = Object.values(store.profiles);
  check(profiles.length === 1, 'first play created exactly one profile');
  check(store.sessions.length === 1 && store.sessions[0].profile === profiles[0].id && store.sessions[0].completed, 'session saved under that profile');
  check(store.sessions[0].firstTry === 10, 'all 10 answered right first try');
  const garden = Object.values(store.gardens || {})[0]?.['addition-grade-1'];
  check(!('rewards' in store.sessions[0]) && garden && garden.items.length + Object.values(garden.meadow || {}).reduce((t, n) => t + n, 0) === 10, `ten solved orders planted ten seeds (${garden && garden.items.length})`);
  const row = await page.locator('[data-progress]').textContent();
  check(/Sprout|Bud/.test(row) && row.includes('★★★'), `progress shows on the page: "${row.replace(/\s+/g, ' ').trim()}"`);
  await shot(page, 'site-after-play');

  // Second game starts one level below where the first ended.
  const expected = Math.max(1, store.sessions[0].levelEnd - 1);
  await page.locator('[data-play]').click({ force: true });
  await playFullGame(page);
  await page.frameLocator('.overlay iframe').locator('.ell-end .ell-btn--plain').click();
  const s2 = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')).sessions[1]);
  check(s2.levelStart === expected, `second game started at level ${s2.levelStart} (expected ${expected})`);

  // A sibling joins: Grown-ups adds a player, then Play asks who is playing.
  await page.goto(origin + BASE + 'grown-ups/');
  await page.getByRole('button', { name: '+ Add a player' }).click();
  check(await page.locator('.profile-row').count() === 2, 'Grown-ups shows 2 players');
  await shot(page, 'site-grown-ups', true);
  await page.goto(origin + BASE + 'math-games/addition-for-grade-1/');
  await page.locator('[data-play]').click({ force: true });
  check(await page.locator('#player-picker').isVisible(), '"Who\'s playing?" appears with 2 players');
  await shot(page, 'site-picker');
  await page.locator('#player-picker .pick').nth(1).click();
  check(await page.locator('.overlay iframe').isVisible(), 'picking a player starts the game');

  // Garden, website side. The fill-container build is not synced yet, so the game frame posts what that build will
  // send: a GameCompleted with `hints`, `rewards` and an extra unknown field. Same origin and same source window as
  // the real game, so it goes through player.ts's real origin check.
  await hostInit();
  await gameFrame().evaluate(() => {
    const session = { id: 's_e2egarden', game: 'addition-grade-1', gameVersion: '2.0.0', skill: 'math.addition.within-20',
      startedAt: new Date().toISOString(), durationSec: 40, questions: 2, firstTry: 1, levelStart: 1, levelEnd: 1,
      maxDifficulty: 1, completed: false, missed: ['q-3-4'], mistakes: { 'off-by-one': 1 }, hints: 1, dragPath: [1, 2],
      rewards: [0, 1].map(i => ({ id: 's_e2egarden-' + i, kind: 'garden', species: ['sunflower', 'tulip'][i], at: new Date().toISOString() })) };
    parent.postMessage({ type: 'GameCompleted', session }, location.origin);
    parent.postMessage({ type: 'GameCompleted', session }, location.origin); // a repeat must not plant twice
    parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin);
  });
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  const g = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  const sib = g.sessions.find(x => x.id === 's_e2egarden');
  check(sib && sib.profile !== firstProfile && sib.seeds === 2 && sib.hints === 1 && !('rewards' in sib) && !('dragPath' in sib),
    'fill-container session saved for the chosen player: seeds and hints kept, rewards moved out, unknown field dropped');
  const items = g.gardens?.[sib?.profile]?.['addition-grade-1']?.items ?? [];
  check(items.length === 2 && items.map(i => i.species).join() === 'sunflower,tulip', `two seeds planted once (${items.length})`);
  const firstGarden = g.gardens?.[firstProfile]?.['addition-grade-1'];
  const firstCount = (firstGarden?.items.length ?? 0) + Object.values(firstGarden?.meadow ?? {}).reduce((t, n) => t + n, 0);
  check(firstCount === 20 && !firstGarden.items.some(i => i.id.includes('e2egarden')), `the other child's garden is untouched (still ${firstCount} seeds from their two real games)`);
  await page.locator('[data-play]').click({ force: true });
  await page.locator('#player-picker .pick').nth(1).click();
  const init2 = await hostInit();
  check(init2.garden?.total === 2 && init2.garden.items.every(i => i.stage === 0 && i.nextStage === 1) && init2.garden.items[0].species === 'tulip',
    `next HostInit shows the garden, newest first, seeds about to sprout: ${JSON.stringify(init2.garden)}`);

  // Pond Hop, website side. Its reward is session lights only: the website sends no garden, and a session record has
  // no `rewards`. The frame posts what the real build sends (the game's own smoke test proves the real build does).
  await page.goto(origin + BASE + 'math-games/subtraction-for-grade-1/');
  await page.locator('[data-play]').click({ force: true });
  await page.locator('#player-picker .pick').nth(1).click();
  const pondInit = await hostInit();
  check(!('garden' in pondInit), 'Pond Hop HostInit carries no garden (lights are never stored)');
  await gameFrame().evaluate(() => {
    const session = { id: 's_e2epond', game: 'subtraction-grade-1', gameVersion: '1.0.0', skill: 'math.subtraction.within-20',
      startedAt: new Date().toISOString(), durationSec: 90, questions: 10, firstTry: 6, levelStart: 1, levelEnd: 3,
      maxDifficulty: 3, completed: true, missed: ['q-8m3', 'q-9m4', 'q-7m2', 'q-6m5'], mistakes: { 'wrong-operation': 4 }, hints: 2 };
    parent.postMessage({ type: 'GameCompleted', session }, location.origin);
    parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin);
  });
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  const pond = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  const ps = pond.sessions.find(x => x.id === 's_e2epond');
  check(ps && ps.skill === 'math.subtraction.within-20' && !('rewards' in ps) && !ps.seeds, 'Pond Hop session saved with no seeds and no rewards');
  check(!Object.values(pond.gardens || {}).some(gd => gd['subtraction-grade-1']), 'Pond Hop created no garden for any child');
  await page.goto(origin + BASE + 'grown-ups/');
  const gu = (await page.locator('body').textContent()).replace(/\s+/g, ' ');
  check(gu.includes('Taking away within 20'), 'Grown-ups page lists Taking away within 20');
  check(gu.includes('adds instead of taking away') && !gu.includes('subtracts instead of adding'), 'Grown-ups tip for the wrong operation is the subtraction one');
  await shot(page, 'site-grown-ups-pond', true);

  // ---------- Letter Workshop: category page, game page, navigation, sitemap (no game build needed) ----------
  const words = sel => page.evaluate(q => (document.querySelector(q)?.innerText ?? '').split(/\s+/).filter(Boolean).length, sel);
  await page.goto(origin + BASE);
  const home = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  check(home.includes('4 games ready, 4 on the way') && home.includes('2 games ready, 6 on the way'),
    'home page counts: math 4 ready 4 on the way, reading 2 ready 6 on the way');
  check(await page.locator(`main a.subject-card[href="${BASE}language-games/"]`).count() === 1, 'home page Reading games card links to /language-games/');
  check(home.includes('2 games ready, 2 on the way'), 'home page counts: logic 2 ready 2 on the way (Memory flip cards and Color pattern repeat are off the coming-soon list)');
  check(await page.locator(`main a.subject-card[href="${BASE}logic-games/"]`).count() === 1, 'home page Logic and memory card links to /logic-games/');
  check(await page.locator(`main a.game-card[href="${BASE}logic-games/memory-match-for-preschool/"]`).count() === 1, 'home page lists Quilt Picnic');
  check(await page.locator(`.site-header nav a[href="${BASE}logic-games/"]`).innerText() === 'Memory games' &&
    await page.locator(`.site-footer nav a[href="${BASE}logic-games/"]`).innerText() === 'Memory games', 'header and footer navigation have a Memory games entry');
  check(await page.locator(`main a.game-card[href="${BASE}language-games/word-building-for-grade-1/"]`).count() === 1, 'home page lists Letter Workshop');
  await page.goto(origin + BASE + 'language-games/');
  check((await page.locator('h1').innerText()).includes('reading and language games'), 'language category page: H1');
  check(await page.locator('.site-header a[aria-current="page"]').innerText() === 'Reading games', 'language category page: Reading games is the current nav item');
  check(await page.locator(`.crumbs a.back[href="${BASE}"]`).count() === 1 && (await page.locator('.crumbs [aria-current=page]').innerText()) === 'Reading games',
    'language category page: breadcrumbs Home > Reading games with a back button');
  check(await page.locator(`.grid a.game-card[href="${BASE}language-games/word-building-for-grade-1/"]`).count() === 1, 'language category page: lists Word Building for Grade 1');
  const soonText = await page.locator('.soon-list').innerText();
  check(!/(Word building|Letter tap)/i.test(soonText) && /Sentence completion/.test(soonText), 'language category page: Word building and Letter tap are off the coming-soon list');
  const catWords = await words('main');
  check(catWords >= 500 && catWords <= 1100, `language category page: ${catWords} words of text (target 500 to 1000 of prose)`);
  await page.goto(origin + BASE + 'language-games/word-building-for-grade-1/');
  check(await page.locator('h1').innerText() === 'Word Building for Grade 1', 'word game page: H1 is the keyword title');
  check(/Word Building for Grade 1.*Grade 1|Grade 1.*Spelling/.test(await page.title()), `word game page: title "${await page.title()}"`);
  check(await page.locator(`.crumbs a.back[href="${BASE}language-games/"]`).count() === 1, 'word game page: back button goes to Reading games');
  const gameWords = await words('main section.prose');
  check(gameWords >= 300 && gameWords <= 600, `word game page: ${gameWords} words of text (target 300 to 600)`);
  check(await page.locator(`[data-game-player][data-game="${WORD}"][data-reward="wall"]`).count() === 1, 'word game page: player is wired with reward "wall"');
  check(await page.locator(`main a[href="${BASE}math-games/addition-for-grade-1/"]`).count() >= 1 &&
    await page.locator(`main a[href="${BASE}math-games/subtraction-for-grade-1/"]`).count() >= 1, 'word game page: links to the two math games');
  check(/word wall/i.test(await page.locator('main').innerText()) && /Nothing is sent anywhere/.test(await page.locator('main').innerText()),
    'word game page: explains the word wall stays on this device');
  const sitemap = fs.readdirSync(DIST).filter(f => /^sitemap-\d+\.xml$/.test(f)).map(f => fs.readFileSync(path.join(DIST, f), 'utf8')).join('');
  check(sitemap.includes('/language-games/</loc>') && sitemap.includes('/language-games/word-building-for-grade-1/</loc>') && !sitemap.includes('/play/'),
    'sitemap lists the language category and the word game page, and no /play/ files');
  await page.goto(origin + BASE + 'privacy/');
  check(/word wall/.test(await page.locator('main').innerText()), 'privacy page mentions the word wall');

  // ---------- Letter Workshop: play round trip (needs the synced build) ----------
  // Same pattern as the garden checks: the REAL game frame sends GameReady (so HostInit is real), then the frame posts
  // what the build sends at the end: word rewards with a repeat, a junk entry and an unknown kind.
  if (WORD_SYNCED) {
    await page.goto(origin + BASE + 'language-games/word-building-for-grade-1/');
    await page.locator('[data-play]').click({ force: true });
    await page.locator('#player-picker .pick').nth(1).click();
    const w1 = await hostInit();
    check(JSON.stringify(w1.wall) === '{"words":[]}' && !('garden' in w1), `word game HostInit carries an empty wall and no garden: ${JSON.stringify(w1.wall)}`);
    check(!JSON.stringify(w1).includes('p_'), 'word game HostInit carries no profile id');
    await gameFrame().evaluate(() => {
      const at = new Date().toISOString();
      const session = { id: 's_e2eword', game: 'word-building-grade-1', gameVersion: '1.0.0', skill: 'language.phonics.word-building',
        startedAt: at, durationSec: 100, questions: 4, firstTry: 2, levelStart: 1, levelEnd: 2, maxDifficulty: 2, completed: false,
        missed: ['w-dog'], mistakes: { 'look-alike': 1, 'wrong-vowel': 1 }, hints: 2,
        rewards: [
          { id: 's_e2eword-0', kind: 'word', wordId: 'w-cat', at }, { id: 's_e2eword-1', kind: 'word', wordId: 'w-dog', at },
          { id: 's_e2eword-2', kind: 'word', wordId: 'w-cat', at }, { id: 's_e2eword-3', kind: 'word', wordId: '<b>', at },
          { id: 's_e2eword-4', kind: 'sticker', wordId: 'w-sun', at },
        ] };
      parent.postMessage({ type: 'GameCompleted', session }, location.origin);
      parent.postMessage({ type: 'GameCompleted', session }, location.origin);
      parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin);
    });
    await page.locator('.overlay').waitFor({ state: 'hidden' });
    const ws = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
    const wsess = ws.sessions.find(x => x.id === 's_e2eword');
    const wall = ws.walls?.[wsess?.profile]?.['word-building-grade-1'];
    check(wsess && !('rewards' in wsess) && wsess.hints === 2 && wsess.mistakes['look-alike'] === 1, 'word session saved: rewards moved out, hints and letter mistakes kept');
    check(wall && wall.v === 1 && wall.words.map(x => x.wordId).join() === 'w-cat,w-dog', `word wall stored once per word, junk and unknown kinds dropped: ${JSON.stringify(wall && wall.words.map(x => x.wordId))}`);
    check(!ws.walls?.[firstProfile]?.['word-building-grade-1'], "the other child's wall is untouched");
    await page.locator('[data-play]').click({ force: true });
    await page.locator('#player-picker .pick').nth(1).click();
    const w2 = await hostInit();
    check(JSON.stringify(w2.wall) === '{"words":["w-cat","w-dog"]}', `next HostInit shows the wall, oldest first: ${JSON.stringify(w2.wall)}`);
    await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
    await page.locator('.overlay').waitFor({ state: 'hidden' });
  } else {
    skip('word game HostInit carries an empty wall and no garden');
    skip('word game GameCompleted stores word cards once per word (play round trip)');
    skip('next HostInit shows the wall, oldest first');
  }
  // Pond Hop and Addition Garden must still get exactly what they got before the wall existed.
  await page.goto(origin + BASE + 'math-games/subtraction-for-grade-1/');
  await page.locator('[data-play]').click({ force: true });
  await page.locator('#player-picker .pick').nth(1).click();
  const pondAgain = await hostInit();
  check(!('wall' in pondAgain) && !('garden' in pondAgain), 'Pond Hop HostInit still carries no wall and no garden');
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });


  // ---------- Quilt Picnic: category page, game page, navigation, sitemap (no game build needed) ----------
  await page.goto(origin + BASE + 'logic-games/');
  check((await page.locator('h1').innerText()).includes('memory and logic games'), 'logic category page: H1');
  check(await page.locator('.site-header a[aria-current="page"]').innerText() === 'Memory games', 'logic category page: Memory games is the current nav item');
  check(await page.locator(`.crumbs a.back[href="${BASE}"]`).count() === 1 && (await page.locator('.crumbs [aria-current=page]').innerText()) === 'Memory games',
    'logic category page: breadcrumbs Home > Memory games with a back button');
  check(await page.locator(`.grid a.game-card[href="${BASE}logic-games/memory-match-for-preschool/"]`).count() === 1, 'logic category page: lists the memory game');
  const logicSoon = await page.locator('.soon-list').innerText();
  check(!/Memory flip cards/.test(logicSoon) && /Odd one out/.test(logicSoon), 'logic category page: Memory flip cards is off the coming-soon list');
  const logicWords = await words('main');
  check(logicWords >= 500 && logicWords <= 1100, `logic category page: ${logicWords} words of text (target 500 to 1000 of prose)`);
  check(await page.locator(`main section.prose a[href="${BASE}logic-games/memory-match-for-preschool/"]`).count() >= 1 &&
    await page.locator(`main section.prose a[href="${BASE}language-games/word-building-for-grade-1/"]`).count() >= 1 &&
    await page.locator(`main section.prose a[href="${BASE}math-games/addition-for-grade-1/"]`).count() >= 1, 'logic category page: links to the memory game, Letter Workshop and Addition Garden');
  await page.goto(origin + BASE + 'logic-games/memory-match-for-preschool/');
  check(await page.locator('h1').innerText() === 'Memory Games for Preschool and Kindergarten', 'memory game page: H1 is the keyword title');
  check((await page.title()).startsWith('Memory Games for Preschool and Kindergarten'), `memory game page: title "${await page.title()}"`);
  check(await page.locator('.site-header a[aria-current="page"]').innerText() === 'Memory games', 'memory game page: Memory games is the current nav item');
  check(await page.locator(`.crumbs a.back[href="${BASE}logic-games/"]`).count() === 1, 'memory game page: back button goes to Memory games');
  const memWords = await words('main section.prose');
  check(memWords >= 300 && memWords <= 600, `memory game page: ${memWords} words of text (target 300 to 600)`);
  check(await page.locator(`[data-game-player][data-game="${MEMORY}"][data-reward="quilt"]`).count() === 1, 'memory game page: player is wired with reward "quilt"');
  check(await page.locator(`[data-game-player][data-src$="/play/${MEMORY}/index.html"]`).count() === 1, 'memory game page: play path is /play/memory-match-prek/');
  check(await page.locator('.player img').getAttribute('src') === `${BASE}play/${MEMORY}/poster.webp` && await page.locator('.player img').getAttribute('width') === '1200',
    'memory game page: poster image with fixed size (no layout shift)');
  const memOrder = await page.evaluate(() => {
    const text = document.querySelector('main section.prose'), player = document.querySelector('[data-game-player]');
    return !!(player.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  check(memOrder && await page.locator('iframe').count() === 0, 'memory game page: text comes after the player and no game frame exists before Play');
  check(await page.locator(`main a[href="${BASE}language-games/word-building-for-grade-1/"]`).count() >= 1 &&
    await page.locator(`main a[href="${BASE}math-games/addition-for-grade-1/"]`).count() >= 1 &&
    await page.locator(`main a[href="${BASE}logic-games/"]`).count() >= 1, 'memory game page: links to Letter Workshop, Addition Garden and the category');
  const memText = await page.locator('main').innerText();
  check(/quilt/i.test(memText) && /Nothing is sent anywhere/.test(memText), 'memory game page: explains the quilt stays on this device');
  check(!/\u2014/.test(memText), 'memory game page: no em dashes');
  const sitemap2 = fs.readdirSync(DIST).filter(f => /^sitemap-\d+\.xml$/.test(f)).map(f => fs.readFileSync(path.join(DIST, f), 'utf8')).join('');
  check(sitemap2.includes('/logic-games/</loc>') && sitemap2.includes('/logic-games/memory-match-for-preschool/</loc>') && !sitemap2.includes('/play/'),
    'sitemap lists the logic category and the memory game page, and no /play/ files');
  await page.goto(origin + BASE + 'privacy/');
  check(/Quilt Picnic quilt/.test(await page.locator('main').innerText()), 'privacy page mentions the quilt');

  // ---------- Quilt Picnic: play round trip ----------
  // Same pattern as the word checks. With the real build (MEMORY_SYNCED) the REAL game frame sends GameReady. Until the
  // sync, a STAND-IN stands in for the game: the frame opens on the site's own 404 page (same origin, same sandbox, so
  // player.ts's real origin and source checks apply) and posts GameReady itself. This proves the WEBSITE side of the
  // contract (HostInit.quilt, patch rewards, misses) but NOT the game. Re-run after the sync for the real thing.
  const memLabel = MEMORY_SYNCED ? 'real game frame' : 'STAND-IN frame (game build not synced)';
  const openMemory = async () => {
    await page.goto(origin + BASE + 'logic-games/memory-match-for-preschool/');
    await page.locator('[data-play]').click({ force: true });
    await page.locator('#player-picker .pick').nth(1).click();
    if (!MEMORY_SYNCED) {
      await page.locator('.overlay iframe').waitFor();
      const f = page.frames().filter(fr => fr.url().includes('/play/')).at(-1);
      await f.waitForLoadState('load');
      await f.evaluate(() => parent.postMessage({ type: 'GameReady' }, location.origin));
    }
    return hostInit();
  };
  const q1 = await openMemory();
  check(JSON.stringify(q1.quilt) === '{"patches":[]}' && !('garden' in q1) && !('wall' in q1), `[${memLabel}] HostInit carries an empty quilt and no garden or wall: ${JSON.stringify(q1.quilt)}`);
  check(!JSON.stringify(q1).includes('p_'), `[${memLabel}] HostInit for a quilt game carries no profile id`);
  check(q1.protocol === 1, `[${memLabel}] HostInit protocol stays 1`);
  await gameFrame().evaluate(() => {
    const at = new Date().toISOString();
    const session = { id: 's_e2equilt', game: 'memory-match-prek', gameVersion: '1.0.0', skill: 'logic-memory.memory.matching-pairs',
      startedAt: at, durationSec: 150, questions: 5, firstTry: 4, levelStart: 1, levelEnd: 5, maxDifficulty: 5, completed: true,
      missed: [], mistakes: {}, hints: 1, misses: 3, dragPath: [1],
      rewards: [
        { id: 's_e2equilt-0', kind: 'patch', patch: 'gingham-red', at }, { id: 's_e2equilt-1', kind: 'patch', patch: 'dots-blue', at },
        { id: 's_e2equilt-2', kind: 'patch', patch: 'gingham-red', at }, // the same pattern again: a normal repeat, kept
        { id: 's_e2equilt-3', kind: 'patch', patch: '<b>', at }, { id: 's_e2equilt-4', kind: 'sticker', patch: 'dots-blue', at },
        { id: 's_e2equilt-0', kind: 'patch', patch: 'flower-yellow', at }, // the same reward id twice: kept once
      ] };
    parent.postMessage({ type: 'GameCompleted', session }, location.origin);
    parent.postMessage({ type: 'GameCompleted', session }, location.origin); // a repeated message must not stitch twice
    parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin);
  });
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  const qs = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  const qsess = qs.sessions.find(x => x.id === 's_e2equilt');
  const qquilt = qs.quilts?.[qsess?.profile]?.['memory-match-prek'];
  check(qsess && qsess.misses === 3 && qsess.hints === 1 && !('rewards' in qsess) && !('dragPath' in qsess) && !qsess.seeds,
    `[${memLabel}] quilt session saved: misses and hints kept, rewards moved out, unknown field dropped`);
  check(qquilt && qquilt.v === 1 && qquilt.patches.map(x => x.patch).join() === 'gingham-red,dots-blue,gingham-red',
    `[${memLabel}] quilt stored once per reward id, a repeated pattern kept, junk and unknown kinds dropped: ${JSON.stringify(qquilt && qquilt.patches.map(x => x.patch))}`);
  check(!qs.quilts?.[firstProfile]?.['memory-match-prek'], `[${memLabel}] the other child's quilt is untouched`);
  check(!Object.values(qs.walls || {}).some(w => w['memory-match-prek']) && !Object.values(qs.gardens || {}).some(gd => gd['memory-match-prek']),
    `[${memLabel}] a quilt game makes no garden and no word wall`);
  const q2 = await openMemory();
  check(JSON.stringify(q2.quilt) === '{"patches":["gingham-red","dots-blue","gingham-red"]}', `[${memLabel}] next HostInit shows the quilt, oldest first: ${JSON.stringify(q2.quilt)}`);
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  if (!MEMORY_SYNCED) skip('Quilt Picnic real game frame: the build sends GameReady, HostInit.quilt reaches it and its own GameCompleted stores patches (run after sync-game)');
  // The other games must still get exactly what they got before the quilt existed.
  await page.goto(origin + BASE + 'math-games/subtraction-for-grade-1/');
  await page.locator('[data-play]').click({ force: true });
  await page.locator('#player-picker .pick').nth(1).click();
  const pondQuilt = await hostInit();
  check(!('quilt' in pondQuilt), 'Pond Hop HostInit still carries no quilt');
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });

  // ---------- Coral Cove: discovery, game page, and progress registration ----------
  const shapePath = 'math-games/shape-matching-for-preschool/';
  await page.goto(origin + BASE);
  check(await page.locator(`main a.game-card[href="${BASE}${shapePath}"]`).count() === 1, 'home page lists Coral Cove');
  await page.goto(origin + BASE + 'math-games/');
  check(await page.locator(`.grid a.game-card[href="${BASE}${shapePath}"]`).count() === 1, 'math category lists Coral Cove');
  await page.goto(origin + BASE + shapePath);
  check(await page.locator('h1').innerText() === 'Shape Matching for Preschool', 'shape game page: H1 is the keyword title');
  check(await page.locator('[data-game-player][data-game="shape-match-prek"][data-reward="reef"]').count() === 1,
    'shape game page: player is wired with the session reef');
  check(await page.locator('[data-progress][data-skill="math.geometry.shape-matching"][data-top="3"]').count() === 1,
    'shape game page registers progress for three levels of shape matching');
  check(await page.locator('.player img').getAttribute('src') === `${BASE}play/shape-match-prek/poster.webp`,
    'shape game page uses the Coral Cove poster');
  check(sitemap.includes(`/${shapePath}</loc>`), 'sitemap lists Coral Cove');

  // ---------- Hedgehog Picnic: math category, game page, home, sitemap, privacy (no game build needed) ----------
  await page.goto(origin + BASE);
  check(await page.locator(`main a.game-card[href="${BASE}math-games/counting-for-preschool/"]`).count() === 1, 'home page lists Hedgehog Picnic');
  await page.goto(origin + BASE + 'math-games/');
  check(await page.locator(`.grid a.game-card[href="${BASE}math-games/counting-for-preschool/"]`).count() === 1, 'math category page: lists the counting game');
  check(await page.locator('.site-header a[aria-current="page"]').innerText() === 'Math games', 'math category page: Math games is the current nav item');
  const mathSoon = await page.locator('.soon-list').innerText();
  check(!/Count objects/.test(mathSoon) && !/Shape matching/.test(mathSoon), 'math category page: Counting and shape matching are off the coming-soon list');
  const mathWords = await words('main section.prose');
  check(mathWords >= 500 && mathWords <= 1000, `math category page: ${mathWords} words of prose (target 500 to 1000)`);
  check(await page.locator(`main section.prose a[href="${BASE}math-games/counting-for-preschool/"]`).count() >= 1, 'math category page: the Pre-K text links to the counting game');
  await page.goto(origin + BASE + 'math-games/counting-for-preschool/');
  check(await page.locator('h1').innerText() === 'Counting Games for Preschool', 'counting game page: H1 is the keyword title');
  const countTitle = await page.title();
  check(countTitle.startsWith('Counting Games for Preschool') && /Ages 3 to 5/.test(countTitle) && /Count to 10/.test(countTitle), `counting game page: title has keyword, age and benefit "${countTitle}"`);
  check(await page.locator('.site-header a[aria-current="page"]').innerText() === 'Math games', 'counting game page: Math games is the current nav item');
  check(await page.locator(`.crumbs a.back[href="${BASE}math-games/"]`).count() === 1, 'counting game page: back button goes to Math games');
  const countWords = await words('main section.prose');
  check(countWords >= 300 && countWords <= 600, `counting game page: ${countWords} words of text (target 300 to 600)`);
  check(await page.locator(`[data-game-player][data-game="${COUNT}"][data-reward="parade"]`).count() === 1, 'counting game page: player is wired with reward "parade"');
  check(await page.locator(`[data-game-player][data-src$="/play/${COUNT}/index.html"]`).count() === 1, 'counting game page: play path is /play/count-objects-prek/');
  check(await page.locator('.player img').getAttribute('src') === `${BASE}play/${COUNT}/poster.webp` && await page.locator('.player img').getAttribute('width') === '1200',
    'counting game page: poster image with fixed size (no layout shift)');
  const countOrder = await page.evaluate(() => {
    const text = document.querySelector('main section.prose'), player = document.querySelector('[data-game-player]');
    return !!(player.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  check(countOrder && await page.locator('iframe').count() === 0, 'counting game page: text comes after the player and no game frame exists before Play');
  check(await page.locator(`main a[href="${BASE}math-games/"]`).count() >= 1 &&
    await page.locator(`main a[href="${BASE}logic-games/memory-match-for-preschool/"]`).count() >= 1, 'counting game page: links to the category and to Quilt Picnic');
  const countText = await page.locator('main').innerText();
  check(/parade/i.test(countText) && /kept on this device only/.test(countText), 'counting game page: explains the parade stays on this device');
  check(!/[\u2013\u2014]/.test(countText), 'counting game page: no em dashes or en dashes');
  check(!/price|subscribe|\$\d|https?:\/\//i.test(countText) && await page.locator('main a[href^="http"]').count() === 0, 'counting game page: no prices and no external links');
  const sitemap3 = fs.readdirSync(DIST).filter(f => /^sitemap-\d+\.xml$/.test(f)).map(f => fs.readFileSync(path.join(DIST, f), 'utf8')).join('');
  check(sitemap3.includes('/math-games/counting-for-preschool/</loc>') && !sitemap3.includes('/play/'), 'sitemap lists the counting game page, and no /play/ files');
  // A link that starts a new source line loses the space before it in the built HTML ("pairs inMemory"). Guard every page.
  const glued = [];
  const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) { if (f !== 'play') walk(p); }
    else if (f.endsWith('.html')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/[A-Za-z,.:;!?)]<a href|<\/a>[A-Za-z(]/g)) glued.push(`${path.relative(DIST, p)}: ${m[0]}`); } };
  walk(DIST);
  check(glued.length === 0, `no words glued to a link in any built page${glued.length ? ': ' + glued.join(' | ') : ''}`);
  await page.goto(origin + BASE + 'privacy/');
  check(/Hedgehog Picnic parade/.test(await page.locator('main').innerText()), 'privacy page mentions the parade');

  // ---------- Hedgehog Picnic: play round trip ----------
  // Same STAND-IN trick as Quilt Picnic: until the sync, the frame is the site's own 404 page (same origin and sandbox)
  // posting GameReady itself. It proves the WEBSITE side (HostInit.parade, animal rewards) but NOT the game.
  const countLabel = COUNT_SYNCED ? 'real game frame' : 'STAND-IN frame (game build not synced)';
  const openCount = async () => {
    await page.goto(origin + BASE + 'math-games/counting-for-preschool/');
    await page.locator('[data-play]').click({ force: true });
    await page.locator('#player-picker .pick').nth(1).click();
    if (!COUNT_SYNCED) {
      await page.locator('.overlay iframe').waitFor();
      const f = page.frames().filter(fr => fr.url().includes('/play/')).at(-1);
      await f.waitForLoadState('load');
      await f.evaluate(() => parent.postMessage({ type: 'GameReady' }, location.origin));
    }
    return hostInit();
  };
  const c1 = await openCount();
  check(JSON.stringify(c1.parade) === '{"animals":[]}' && !('garden' in c1) && !('wall' in c1) && !('quilt' in c1),
    `[${countLabel}] HostInit carries an empty parade and no garden, wall or quilt: ${JSON.stringify(c1.parade)}`);
  check(!JSON.stringify(c1).includes('p_'), `[${countLabel}] HostInit for a parade game carries no profile id`);
  check(c1.protocol === 1, `[${countLabel}] HostInit protocol stays 1`);
  await gameFrame().evaluate(() => {
    const at = new Date().toISOString();
    const session = { id: 's_e2ecount', game: 'count-objects-prek', gameVersion: '1.0.0', skill: 'math.counting.count-objects',
      startedAt: at, durationSec: 160, questions: 6, firstTry: 4, levelStart: 1, levelEnd: 3, maxDifficulty: 3, completed: true,
      missed: ['n-7'], mistakes: { skipped: 1, 'off-by-one': 1 }, hints: 2, tapPath: [1],
      rewards: [
        { id: 's_e2ecount-0', kind: 'animal', animal: 'chick', at }, { id: 's_e2ecount-1', kind: 'animal', animal: 'lamb', at },
        { id: 's_e2ecount-2', kind: 'animal', animal: 'calf', at }, { id: 's_e2ecount-3', kind: 'animal', animal: 'chick', at }, // a repeat animal: kept
        { id: 's_e2ecount-4', kind: 'animal', animal: '<b>', at }, { id: 's_e2ecount-5', kind: 'pet', animal: 'goat', at },
        { id: 's_e2ecount-0', kind: 'animal', animal: 'goat', at }, // the same reward id twice: kept once
      ] };
    parent.postMessage({ type: 'GameCompleted', session }, location.origin);
    parent.postMessage({ type: 'GameCompleted', session }, location.origin); // a repeated message must not march twice
    parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin);
  });
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  const cs = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  const csess = cs.sessions.find(x => x.id === 's_e2ecount');
  const cparade = cs.parades?.[csess?.profile]?.['count-objects-prek'];
  check(csess && csess.hints === 2 && csess.mistakes.skipped === 1 && !('rewards' in csess) && !('tapPath' in csess) && !csess.seeds,
    `[${countLabel}] counting session saved: hints and the skipped mistake kept, rewards moved out, unknown field dropped`);
  check(cparade && cparade.v === 1 && cparade.animals.map(x => x.animal).join() === 'chick,lamb,calf,chick',
    `[${countLabel}] parade stored once per reward id, a repeated animal kept, junk and unknown kinds dropped: ${JSON.stringify(cparade && cparade.animals.map(x => x.animal))}`);
  check(!cs.parades?.[firstProfile]?.['count-objects-prek'], `[${countLabel}] the other child's parade is untouched`);
  check(!Object.values(cs.walls || {}).some(w => w['count-objects-prek']) && !Object.values(cs.gardens || {}).some(gd => gd['count-objects-prek']) &&
    !Object.values(cs.quilts || {}).some(q => q['count-objects-prek']), `[${countLabel}] a parade game makes no garden, word wall or quilt`);
  const c2 = await openCount();
  check(JSON.stringify(c2.parade) === '{"animals":["chick","lamb","calf","chick"]}', `[${countLabel}] next HostInit shows the parade, oldest first: ${JSON.stringify(c2.parade)}`);
  check(c2.startLevel === 2 && JSON.stringify(c2.practiceItems) === '["n-7"]', `[${countLabel}] next HostInit starts one level lower and brings back the missed count: ${c2.startLevel} ${JSON.stringify(c2.practiceItems)}`);
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  if (!COUNT_SYNCED) skip('Hedgehog Picnic real game frame: the build sends GameReady, HostInit.parade reaches it and its own GameCompleted stores animals (run after sync-game)');
  // The quilt game must not get a parade.
  const q3 = await openMemory();
  check(!('parade' in q3), `[${memLabel}] Quilt Picnic HostInit carries no parade`);
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });

  // ---------- Bead Parlor: logic category, game page, home, sitemap, privacy (no game build needed) ----------
  await page.goto(origin + BASE);
  check(await page.locator(`main a.game-card[href="${BASE}logic-games/pattern-repeat-for-kindergarten/"]`).count() === 1, 'home page lists Bead Parlor');
  await page.goto(origin + BASE + 'logic-games/');
  check(await page.locator(`.grid a.game-card[href="${BASE}logic-games/pattern-repeat-for-kindergarten/"]`).count() === 1 &&
    await page.locator('.grid a.game-card').count() === 2, 'logic category page: lists Bead Parlor next to Quilt Picnic (2 games)');
  const logicSoon2 = await page.locator('.soon-list').innerText();
  check(!/Color pattern repeat/.test(logicSoon2) && /Odd one out/.test(logicSoon2), 'logic category page: Color pattern repeat is off the coming-soon list');
  check(await page.locator(`main section.prose a[href="${BASE}logic-games/pattern-repeat-for-kindergarten/"]`).count() >= 1, 'logic category page: the text links to the pattern game');
  await page.goto(origin + BASE + 'logic-games/pattern-repeat-for-kindergarten/');
  check(await page.locator('h1').count() === 1 && await page.locator('h1').innerText() === 'Pattern Games for Kindergarten', 'bead game page: one H1, the keyword title');
  const beadTitle = await page.title();
  check(beadTitle.startsWith('Pattern Games for Kindergarten') && /Ages 5 to 6/.test(beadTitle) && /Pattern Game/.test(beadTitle) && beadTitle.includes('EduLearnLabs'), `bead game page: title has keyword, age and brand "${beadTitle}"`);
  check((await page.locator('meta[name=description]').getAttribute('content') || '').length > 80, 'bead game page: has a meta description');
  check(await page.locator('.site-header a[aria-current="page"]').innerText() === 'Memory games', 'bead game page: Memory games is the current nav item');
  check(await page.locator(`.crumbs a.back[href="${BASE}logic-games/"]`).count() === 1, 'bead game page: back button goes to Memory games');
  const beadWords = await words('main section.prose');
  check(beadWords >= 300 && beadWords <= 600, `bead game page: ${beadWords} words of text (target 300 to 600)`);
  check(await page.locator(`[data-game-player][data-game="${BEADS}"][data-reward="bracelet"]`).count() === 1, 'bead game page: player is wired with reward "bracelet"');
  check(await page.locator(`[data-game-player][data-src$="/play/${BEADS}/index.html"]`).count() === 1, 'bead game page: play path is /play/pattern-repeat-k/');
  check(await page.locator('.player img').getAttribute('src') === `${BASE}play/${BEADS}/poster.webp` && await page.locator('.player img').getAttribute('width') === '1200',
    'bead game page: poster image with fixed size (no layout shift)');
  const beadOrder = await page.evaluate(() => {
    const text = document.querySelector('main section.prose'), player = document.querySelector('[data-game-player]');
    return !!(player.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  check(beadOrder && await page.locator('iframe').count() === 0, 'bead game page: text comes after the player and no game frame exists before Play');
  check(await page.locator(`main a[href="${BASE}logic-games/"]`).count() >= 1 &&
    await page.locator(`main a[href="${BASE}logic-games/memory-match-for-preschool/"]`).count() >= 1 &&
    await page.locator(`main a[href="${BASE}math-games/counting-for-preschool/"]`).count() >= 1, 'bead game page: links to the category, Quilt Picnic and the counting game');
  const beadText = await page.locator('main').innerText();
  check(/bracelet/i.test(beadText) && /kept on this device only/.test(beadText), 'bead game page: explains the bracelet shelf stays on this device');
  check(/shape/i.test(beadText) && /color blind/i.test(beadText) && /algebra/i.test(beadText), 'bead game page: says patterns are early algebra and that every bead has a shape for color-blind children');
  check(!/[\u2013\u2014]/.test(beadText), 'bead game page: no em dashes or en dashes');
  check(!/price|subscri|\$\d|https?:\/\/|\bads?\b|advert/i.test(beadText) && await page.locator('main a[href^="http"]').count() === 0, 'bead game page: no prices, no ads and no external links');
  const sitemap4 = fs.readdirSync(DIST).filter(f => /^sitemap-\d+\.xml$/.test(f)).map(f => fs.readFileSync(path.join(DIST, f), 'utf8')).join('');
  check(sitemap4.includes('/logic-games/pattern-repeat-for-kindergarten/</loc>') && !sitemap4.includes('/play/'), 'sitemap lists the bead game page, and no /play/ files');
  await page.goto(origin + BASE + 'privacy/');
  check(/Bead Parlor shelf/.test(await page.locator('main').innerText()) && /bracelets/.test(await page.locator('main').innerText()), 'privacy page mentions the Bead Parlor bracelets');

  // ---------- Bead Parlor: play round trip ----------
  // Same STAND-IN trick as the other games: until the sync, the frame is the site's own 404 page posting GameReady itself.
  // It proves the WEBSITE side (HostInit.bracelets, bracelet rewards) but NOT the game.
  const beadLabel = BEADS_SYNCED ? 'real game frame' : 'STAND-IN frame (game build not synced)';
  const openBeads = async () => {
    await page.goto(origin + BASE + 'logic-games/pattern-repeat-for-kindergarten/');
    await page.locator('[data-play]').click({ force: true });
    await page.locator('#player-picker .pick').nth(1).click();
    if (!BEADS_SYNCED) {
      await page.locator('.overlay iframe').waitFor();
      const f = page.frames().filter(fr => fr.url().includes('/play/')).at(-1);
      await f.waitForLoadState('load');
      await f.evaluate(() => parent.postMessage({ type: 'GameReady' }, location.origin));
    }
    return hostInit();
  };
  const b1 = await openBeads();
  check(JSON.stringify(b1.bracelets) === '{"bracelets":[]}' && !('garden' in b1) && !('wall' in b1) && !('quilt' in b1) && !('parade' in b1),
    `[${beadLabel}] HostInit carries an empty shelf and no garden, wall, quilt or parade: ${JSON.stringify(b1.bracelets)}`);
  check(!JSON.stringify(b1).includes('p_'), `[${beadLabel}] HostInit for a bracelet game carries no profile id`);
  check(b1.protocol === 1, `[${beadLabel}] HostInit protocol stays 1`);
  await gameFrame().evaluate(() => {
    const at = new Date().toISOString();
    const session = { id: 's_e2ebeads', game: 'pattern-repeat-k', gameVersion: '1.0.0', skill: 'logic-memory.patterns.repeat',
      startedAt: at, durationSec: 170, questions: 5, firstTry: 3, levelStart: 1, levelEnd: 3, maxDifficulty: 3, completed: true,
      missed: ['p-abab'], mistakes: { 'unit-order': 1, 'outside-unit': 2 }, hints: 2, dragPath: [1],
      rewards: [
        { id: 's_e2ebeads-0', kind: 'bracelet', beads: ['red', 'blue', 'red', 'blue'], at },
        { id: 's_e2ebeads-1', kind: 'bracelet', beads: ['red', 'red', 'blue', 'red', 'red', 'blue', 'red'], at },
        { id: 's_e2ebeads-2', kind: 'bracelet', beads: ['red', 'blue', 'red', 'blue'], at }, // the same bead sequence again: kept
        { id: 's_e2ebeads-3', kind: 'bracelet', beads: ['<b>'], at }, { id: 's_e2ebeads-4', kind: 'bracelet', beads: [], at },
        { id: 's_e2ebeads-5', kind: 'bracelet', beads: ['a', 'a', 'a', 'a', 'a', 'a', 'a', 'a'], at }, // 8 beads: too long
        { id: 's_e2ebeads-6', kind: 'charm', beads: ['red'], at },
        { id: 's_e2ebeads-0', kind: 'bracelet', beads: ['green'], at }, // the same reward id twice: kept once
      ] };
    parent.postMessage({ type: 'GameCompleted', session }, location.origin);
    parent.postMessage({ type: 'GameCompleted', session }, location.origin); // a repeated message must not add twice
    parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin);
  });
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  const bs = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  const bsess = bs.sessions.find(x => x.id === 's_e2ebeads');
  const bshelf = bs.bracelets?.[bsess?.profile]?.['pattern-repeat-k'];
  check(bsess && bsess.hints === 2 && bsess.mistakes['unit-order'] === 1 && bsess.mistakes['outside-unit'] === 2 && !('rewards' in bsess) && !('dragPath' in bsess) && !bsess.seeds,
    `[${beadLabel}] bead session saved: hints and both mistake kinds kept, rewards moved out, unknown field dropped`);
  check(bshelf && bshelf.v === 1 && bshelf.bracelets.map(x => x.beads.join('-')).join() === 'red-blue-red-blue,red-red-blue-red-red-blue-red,red-blue-red-blue',
    `[${beadLabel}] shelf stored once per reward id, a repeated bead sequence kept, junk and unknown kinds dropped: ${JSON.stringify(bshelf && bshelf.bracelets.map(x => x.beads.join('-')))}`);
  check(!bs.bracelets?.[firstProfile]?.['pattern-repeat-k'], `[${beadLabel}] the other child's shelf is untouched`);
  check(!Object.values(bs.walls || {}).some(w => w['pattern-repeat-k']) && !Object.values(bs.gardens || {}).some(gd => gd['pattern-repeat-k']) &&
    !Object.values(bs.quilts || {}).some(q => q['pattern-repeat-k']) && !Object.values(bs.parades || {}).some(q => q['pattern-repeat-k']),
    `[${beadLabel}] a bracelet game makes no garden, word wall, quilt or parade`);
  const b2 = await openBeads();
  check(JSON.stringify(b2.bracelets) === '{"bracelets":[["red","blue","red","blue"],["red","red","blue","red","red","blue","red"],["red","blue","red","blue"]]}',
    `[${beadLabel}] next HostInit shows the shelf as bead id arrays, oldest first: ${JSON.stringify(b2.bracelets)}`);
  check(b2.startLevel === 2 && JSON.stringify(b2.practiceItems) === '["p-abab"]', `[${beadLabel}] next HostInit starts one level lower and brings back the missed pattern: ${b2.startLevel} ${JSON.stringify(b2.practiceItems)}`);
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  if (!BEADS_SYNCED) skip('Bead Parlor real game frame: the build sends GameReady, HostInit.bracelets reaches it and its own GameCompleted stores bracelets (run after sync-game)');
  // The parade and quilt games must not get bracelets.
  const c3 = await openCount();
  check(!('bracelets' in c3), `[${countLabel}] Hedgehog Picnic HostInit carries no bracelets`);
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });
  const q4 = await openMemory();
  check(!('bracelets' in q4), `[${memLabel}] Quilt Picnic HostInit carries no bracelets`);
  await gameFrame().evaluate(() => parent.postMessage({ type: 'GameExit', reason: 'home' }, location.origin));
  await page.locator('.overlay').waitFor({ state: 'hidden' });

  // ---------- Word wall store round trip through the built site (no game build needed) ----------
  // A store saved by this code's future self: a wall, a garden, a wall with a newer sub-schema and letter mistakes.
  // The Grown-ups page loads it, saves it (adding a player), and must keep every wall byte for byte.
  const seeded = await page.evaluate(() => {
    const at = '2026-11-13T10:00:00.000Z';
    const prof = id => ({ id, avatar: 'fox', color: 'orange', createdAt: at });
    const sess = (id, mistakes) => ({ id, game: 'word-building-grade-1', gameVersion: '1.0.0', skill: 'language.phonics.word-building',
      startedAt: at, durationSec: 90, questions: 8, firstTry: 5, levelStart: 1, levelEnd: 2, maxDifficulty: 2, completed: true,
      missed: [], mistakes, hints: 1, profile: 'p_wall' });
    const doc = { schema: 1, updatedAt: at, activeProfile: 'p_wall', settings: { audio: true, music: true, reducedMotion: false },
      profiles: { p_wall: prof('p_wall') }, sessions: [sess('s_w1', { 'look-alike': 2 }), sess('s_w2', { 'look-alike': 1, 'letter-order': 1 })],
      totals: {}, gardens: { p_wall: { 'addition-grade-1': { v: 1, items: [{ id: 'g1', species: 'tulip', at, session: 's_x' }], meadow: {} } } },
      walls: { p_wall: {
        'word-building-grade-1': { v: 1, words: [{ wordId: 'w-cat', at, session: 's_w1' }, { wordId: 'w-frog', at, session: 's_w2' }] },
        'spelling-grade-2': { v: 9, anything: ['newer code wrote this'] } } },
      quilts: { p_wall: {
        'memory-match-prek': { v: 1, patches: [{ id: 's_q1-0', patch: 'gingham-red', at, session: 's_q1' }, { id: 's_q1-1', patch: 'gingham-red', at, session: 's_q1' }], folded: 3 },
        'memory-match-k': { v: 7, squares: ['newer code wrote this'] } } },
      parades: { p_wall: {
        'count-objects-prek': { v: 1, animals: [{ id: 's_c1-0', animal: 'chick', at, session: 's_c1' }, { id: 's_c1-1', animal: 'chick', at, session: 's_c1' }], folded: 4 },
        'count-to-20-k': { v: 5, herd: ['newer code wrote this'] } } },
      bracelets: { p_wall: {
        'pattern-repeat-k': { v: 1, bracelets: [{ id: 's_b1-0', beads: ['red', 'blue', 'red', 'blue'], at, session: 's_b1' },
          { id: 's_b1-1', beads: ['red', 'blue', 'red', 'blue'], at, session: 's_b1' }], folded: 2 },
        'pattern-repeat-g1': { v: 4, strings: ['newer code wrote this'] } } } };
    doc.sessions.push({ id: 's_b1', game: 'pattern-repeat-k', gameVersion: '1.0.0', skill: 'logic-memory.patterns.repeat', startedAt: at,
      durationSec: 150, questions: 5, firstTry: 2, levelStart: 2, levelEnd: 2, maxDifficulty: 2, completed: true, missed: [],
      mistakes: { 'unit-order': 3 }, hints: 3, profile: 'p_wall' });
    doc.sessions.push({ id: 's_c1', game: 'count-objects-prek', gameVersion: '1.0.0', skill: 'math.counting.count-objects', startedAt: at,
      durationSec: 150, questions: 6, firstTry: 3, levelStart: 3, levelEnd: 3, maxDifficulty: 3, completed: true, missed: [],
      mistakes: { skipped: 3 }, hints: 3, profile: 'p_wall' });
    localStorage.setItem('ell:v1', JSON.stringify(doc));
    return doc;
  });
  await page.goto(origin + BASE + 'grown-ups/');
  const guWords = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  check(guWords.includes('Word building') && guWords.includes('look alike'), 'Grown-ups shows the Word building skill and the look-alike tip');
  await page.getByRole('button', { name: '+ Add a player' }).click();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  check(JSON.stringify(after.quilts) === JSON.stringify(seeded.quilts), 'quilt store round trip: load and save keep quilts (a repeated pattern, the folded count and a newer-v quilt) byte for byte');
  check(guWords.includes('Matching pairs'), 'Grown-ups shows the Matching pairs skill');
  check(JSON.stringify(after.parades) === JSON.stringify(seeded.parades), 'parade store round trip: load and save keep parades (a repeated animal, the folded count and a newer-v parade) byte for byte');
  check(guWords.includes('Counting objects') && guWords.includes('count them all'), 'Grown-ups shows the Counting objects skill and the skipped tip');
  check(JSON.stringify(after.bracelets) === JSON.stringify(seeded.bracelets), 'bracelet store round trip: load and save keep bracelets (a repeated bead sequence, the folded count and a newer-v shelf) byte for byte');
  check(guWords.includes('Color and shape patterns') && guWords.includes('working out the order'), 'Grown-ups shows the Color and shape patterns skill and the unit-order tip');
  check(after.schema === 1 && Object.keys(after.profiles).length === 2 && JSON.stringify(after.walls) === JSON.stringify(seeded.walls) &&
    JSON.stringify(after.gardens) === JSON.stringify(seeded.gardens), 'word wall store round trip: load and save keep walls (and a newer-v wall) and gardens unchanged');
  const delBtn = page.locator('[data-delete="p_wall"]');
  await delBtn.evaluate(b => b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  page.once('dialog', d => d.accept());
  await page.waitForTimeout(3400);
  const gone = await page.evaluate(() => JSON.parse(localStorage.getItem('ell:v1')));
  check(!gone.profiles.p_wall && !gone.walls.p_wall && !gone.gardens.p_wall && !gone.sessions.some(x => x.profile === 'p_wall'),
    'deleting a player (hold to confirm) deletes their word wall, garden and sessions');
  check(!gone.quilts.p_wall, 'deleting a player (hold to confirm) deletes their quilt too');
  check(gone.parades && !gone.parades.p_wall, 'deleting a player (hold to confirm) deletes their parade too');
  check(gone.bracelets && !gone.bracelets.p_wall, 'deleting a player (hold to confirm) deletes their bracelets too');

  if (!WORD_SYNCED || !MEMORY_SYNCED || !COUNT_SYNCED || !BEADS_SYNCED) console.log(`SKIPPED: game build not synced: ${skipped.length} play check(s) skipped, ${unsyncedMisses} request(s) for the missing build answered 404 and were not counted as errors.`);
  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  console.log(failures ? `\n${failures} check(s) failed` : '\nPASS');
  await browser.close(); server.close();
  process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error('FAILED', e.message); server.close(); process.exit(1); });
