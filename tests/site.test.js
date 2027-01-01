// Checks the whole site. Run from the repo folder:  node --test tests/
// Requirement: "replicate it exactly as it currently is now online, make it where I can run it
// locally to verify everything works as expected".
const { test } = require('node:test');
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { launch, sleep } = require('./browser.js');
const { start } = require('../tools/serve.js');

const DOCS = path.join(__dirname, '..', 'docs');
// Every address that worked on the Squarespace site
const PAGES = ['', 'home', '2007', '2008', 'will', 'cysticfibrosis', 'fsae-steering', 'fsae-kinematics', 'hunt-for-a-cure', 'food',
  'me210-1', 'decision', 'how-to-decide', 'donate-a-day', 'formula-sae', 'fsae-driving', 'fsae-resources', 'driver-coaching',
  'racing-coach-contact', 'partnership', 'racing', 'resume', 'projects'];
const read = p => fs.readFileSync(path.join(DOCS, (p || 'index') + '.html'), 'utf8');
const exists = f => fs.existsSync(path.join(DOCS, f));

test('every page of the old site exists', () => {
  for (const p of PAGES) assert.ok(exists((p || 'index') + '.html'), p);
});

test('every link between pages, picture, video, style and script exists', () => {
  for (const p of PAGES) {
    const html = read(p), refs = [...html.matchAll(/\s(?:href|src|poster)="([^"]+)"/g)].map(m => m[1]);
    for (const m of html.matchAll(/srcset="([^"]+)"/g)) refs.push(...m[1].split(',').map(s => s.trim().split(' ')[0]));
    for (const r of refs) {
      if (/^(https?:|mailto:|tel:|#)/.test(r)) continue;
      // Links without a leading slash also work at username.github.io/wthprojects/
      assert.ok(!r.startsWith('/'), `${p}: ${r} should not start with a slash`);
      const f = r.split(/[?#]/)[0];
      assert.ok(f === './' || exists(f) || exists(f + '.html'), `${p}: ${r} is missing`);
    }
  }
  for (const css of ['fonts', 'theme', 'local']) {
    for (const [, u] of fs.readFileSync(path.join(DOCS, `assets/css/${css}.css`), 'utf8').matchAll(/url\(\s*['"]?(?!data:|#)([^'")]+)/g)) {
      assert.ok(exists(path.join('assets/css', u)), `${css}.css: ${u} is missing`);
    }
  }
});

test('nothing is loaded from Squarespace or Adobe', () => {
  const files = [...PAGES.map(p => (p || 'index') + '.html'), 'assets/css/theme.css', 'assets/css/fonts.css', 'assets/css/local.css', 'assets/js/site.js'];
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(DOCS, f), 'utf8'), /(squarespace(-cdn)?|sqspcdn|typekit)\.(com|net)/, f);
});

test('every file is within the GitHub limit of 100 MB', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : path.join(d, e.name));
  for (const f of walk(DOCS)) assert.ok(fs.statSync(f).size < 100e6, f);
});

test('the old /decide address goes to the working Decide app', () => {
  assert.match(read('decide'), /http-equiv="refresh" content="0; url=https:\/\/decide-2vvi\.onrender\.com"/);
});

// One Chrome is shared by all the checks below; four run at a time.
test('in a real browser', { concurrency: 4 }, async t => {
  const server = await start(0), chrome = await launch();
  const base = `http://localhost:${server.address().port}/`;
  const running = [];
  const check = (name, f) => running.push(t.test(name, f));
  const visit = async (p, options, steps) => {
    const page = await chrome.open(base + p, options);
    try { await steps(page); assert.deepEqual(page.problems, []); } finally { await page.close(); }
  };
  const phone = { width: 390, height: 800 };
  const active = `[...document.querySelectorAll('.sqs-gallery .sqs-active-slide')].map(e => [...e.parentElement.children].indexOf(e)).join()`;

  for (const [size, options] of [['computer', {}], ['phone', phone]]) {
    for (const p of PAGES) {
      check(`/${p} opens on a ${size} with its text, header and pictures`, () => visit(p, options, async page => {
        await page.until(`document.querySelector('.site-header.show')`, 'the header appears');
        assert.equal(await page.run(`document.body.classList.contains('mobile-style-nav')`), size === 'phone', 'menu button only on phones');
        await page.run(`document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; })`);
        await page.until(`[...document.images].every(i => i.complete)`, 'all pictures finish loading');
        assert.deepEqual(await page.run(`[...document.images].filter(i => !i.naturalWidth).map(i => i.src)`), [], 'broken pictures');
        const top = await page.run(`(() => { const e = document.querySelector('.main-content :is(.html-block, .gallery-block, .image-block, .collection-nav)'); return e.getBoundingClientRect().height; })()`);
        assert.ok(top > 0, 'content is visible');
        assert.ok(await page.run(`document.fonts.ready.then(() => [...document.fonts].some(f => f.family.includes('Lato') && f.status === 'loaded'))`), 'Lato font loads');
      }));
    }
  }

  check('headings use the Garamond stored on this site', () => visit('driver-coaching', {}, page =>
    page.until(`[...document.fonts].some(f => f.family.includes('EB Garamond') && f.status === 'loaded')`, 'EB Garamond loads')));

  check('the header hides when scrolling down and returns when scrolling up', () => visit('resume', {}, async page => {
    const hidden = `document.querySelector('.site-header').classList.contains('hide-header')`;
    const clickable = `[...document.querySelectorAll('.site-header a')].some(a => { const r = a.getBoundingClientRect(); return r.width > 0 && a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })`;
    await page.until(clickable, 'header links can be clicked');
    await page.run('scrollTo(0, 900)');
    await page.until(hidden, 'header hides');
    // Checked straight away, while the header is still fading and its links are still on the screen
    assert.equal(await page.run(clickable), false, 'hidden header links cannot be clicked');
    await page.run('scrollTo(0, 600)');
    await page.until('!' + hidden, 'header returns');
    await page.until(clickable, 'header links can be clicked again');
  }));

  check('the phone menu opens, shows its links, and closes', () => visit('will', phone, async page => {
    const seen = `(() => { const a = document.querySelector('.overlay-nav-wrapper a[href="formula-sae"]'), r = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`;
    await page.until(`document.querySelector('.site-header.show')`, 'header appears');
    assert.equal(await page.run(seen), false);
    await page.run(`document.querySelector('.nav-toggle').click()`);
    await page.until(seen, 'menu link can be tapped');
    await page.run(`document.querySelector('.nav-toggle').click()`);
    await page.until('!' + seen, 'menu closes');
  }));

  check('pointing at a home page link shows its picture', () => visit('', {}, async page => {
    const shown = `document.querySelector('.image-container.active').dataset.urlId`;
    assert.equal(await page.run(shown), 'racing');
    const [x, y] = await page.run(`(() => { const r = document.querySelector('.collection-nav a.projects span').getBoundingClientRect(); return [r.x + 5, r.y + 5]; })()`);
    await page.mouse('mouseMoved', x, y);
    await page.until(`${shown} === 'projects'`, 'projects picture shows');
    await page.mouse('mouseMoved', 10, 300);
    await page.until(`${shown} === 'racing'`, 'first picture comes back');
  }));

  // Requirement: "can you make the transitions between photos on the home page smoother?"
  check('home page pictures fade smoothly into each other', () => visit('', {}, async page => {
    // Reads how visible each picture is, on every frame, while the links are pointed at in turn
    const frames = await page.run(`(async () => {
      const imgs = [...document.querySelectorAll('.image-container[data-url-id] img')], frames = [];
      const point = id => document.querySelector('.collection-nav [data-url-id=' + id + ']').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      const record = async ms => { for (const end = performance.now() + ms; performance.now() < end;) {
        await new Promise(requestAnimationFrame);
        frames.push(imgs.map(i => Number(getComputedStyle(i).opacity)));
      } };
      point('projects'); await record(500);
      point('resume'); await record(2000);
      return frames;
    })()`);
    assert.ok(frames.some(f => f.filter(v => v > 0.05 && v < 0.95).length >= 2), 'two pictures are partly visible during the change');
    for (const f of frames) assert.ok(Math.abs(f[0] + f[1] + f[2] - 1) < 0.03, `visibility adds up to 100%: ${f}`);
    assert.deepEqual(frames.at(-1), [0, 1, 0], 'only the chosen picture is left');
  }));

  check('home page pictures change by themselves', () => visit('', {}, page =>
    page.until(`document.querySelector('.image-container.active').dataset.urlId === 'resume'`, 'second picture shows', 8000)));

  for (const p of ['2007', '2008', 'hunt-for-a-cure', 'racing']) {
    check(`gallery arrows work on /${p}, including wrapping around`, () => visit(p, {}, async page => {
      const first = `+(${active}).split(',')[0]`, last = await page.run(`document.querySelector('.sqs-gallery .sqs-active-slide').parentElement.children.length - 1`);
      await page.run(`document.querySelector('.sqs-gallery-controls .next').click()`);
      assert.equal(await page.run(first), 1);
      await page.run(`document.querySelector('.sqs-gallery-controls .previous').click()`);
      await page.run(`document.querySelector('.sqs-gallery-controls .previous').click()`);
      assert.equal(await page.run(first), last);
      // The chosen picture really is the one in view
      await page.until(`(() => { const s = document.querySelector('.sqs-gallery .sqs-active-slide').getBoundingClientRect(), g = document.querySelector('.sqs-gallery').getBoundingClientRect(); return s.left < g.left + g.width / 2 && s.right > g.left + g.width / 2 || Math.abs(s.left - g.left) < 2; })()`, 'chosen picture is in view');
    }));
  }

  check('galleries move on by themselves', () => visit('racing', {}, page => page.until(`(${active}).startsWith('1')`, 'second picture shows', 8000)));

  check('gallery thumbnails choose a picture', () => visit('me210-1', {}, async page => {
    await page.run(`document.querySelectorAll('.sqs-gallery-thumbnails img')[4].click()`);
    assert.equal(await page.run(active), '4');
    await page.until(`getComputedStyle(document.querySelector('.sqs-gallery .sqs-active-slide')).opacity === '1'`, 'picture fades in');
  }));

  for (const [p, n, host] of [['2007', 1, 'livestream.com'], ['racing', 2, 'www.youtube.com']]) {
    check(`clicking a video cover on /${p} loads its player`, () => visit(p, {}, async page => {
      assert.equal(await page.run(`document.querySelectorAll('.sqs-video-overlay').length`), n);
      await page.run(`document.querySelector('.sqs-video-overlay').click()`);
      assert.equal(await page.run(`new URL(document.querySelector('[data-embed] iframe').src).host`), host);
    }));
  }

  for (const p of ['fsae-driving', 'racing']) {
    check(`the video stored on this site plays on /${p}`, () => visit(p, {}, async page => {
      await page.run(`document.querySelector('.site-video button').click()`);
      await page.until(`document.querySelector('.site-video video').currentTime > 0.2`, 'video plays');
      assert.equal(await page.run(`document.querySelector('.site-video button').hidden`), true);
      await page.run(`document.querySelector('.site-video video').currentTime = 30`);
      await page.until(`document.querySelector('.site-video video').currentTime > 30`, 'video can skip ahead');
    }));
  }

  // Requirement: forms should "open visitor's email app" with the message filled in.
  const fill = `(n, v) => { document.querySelector('form [name="' + n + '"]').value = v; }`;
  const submit = `document.querySelector('.form-submit-button').click()`;
  const noteHidden = `document.querySelector('.form-note').hidden`;
  check('the coaching form asks for missing answers, then prepares the email', () => visit('racing-coach-contact', {}, async page => {
    await page.run(submit);
    assert.equal(await page.run(noteHidden), true, 'an empty form is not accepted');
    await page.run(`(${fill})('First name', 'Test'); (${fill})('Last name', 'Driver & Co'); (${fill})('Email', 'test@example.com'); (${fill})('What are you looking to improve?', 'Braking')`);
    await page.run(submit);
    assert.equal(await page.run(noteHidden), true, 'a coaching type is required');
    await page.run(`document.querySelectorAll('form input[type=checkbox]')[1].click(); document.querySelectorAll('form input[type=checkbox]')[2].click()`);
    await page.run(submit);
    assert.equal(await page.run(noteHidden), false);
    const mail = new URL(await page.run(`document.querySelector('.form-note a').href`));
    assert.equal('mailto:' + mail.pathname, await page.run(`document.querySelector('.SocialLinks-link.email').getAttribute('href')`));
    assert.equal(mail.searchParams.get('subject'), 'Racing Coach Contact Form');
    assert.equal(mail.searchParams.get('body'), ['First name: Test', 'Last name: Driver & Co', 'Email: test@example.com',
      'What are you looking to improve?: Braking', 'What type of coaching are you interested in?: Autocross, Track Day'].join('\r\n\r\n'));
  }));

  check('the FSAE form prepares the email', () => visit('fsae-resources', phone, async page => {
    await page.run(`(${fill})('First name', 'Test'); (${fill})('Last name', 'Student'); (${fill})('Email', 'test@example.com'); (${fill})('What?', 'Hello')`);
    await page.run(submit);
    assert.equal(await page.run(noteHidden), false);
    const mail = new URL(await page.run(`document.querySelector('.form-note a').href`));
    assert.equal(mail.searchParams.get('subject'), 'FSAE Contact');
    assert.match(mail.searchParams.get('body'), /What\?: Hello$/);
  }));

  check('a wrong address shows the not-found page', async () => {
    const page = await chrome.open(base + 'no-such-page');
    try {
      assert.match(await page.run('document.body.textContent'), /couldn’t find the page/);
      assert.ok(page.problems.some(x => x.startsWith('404')));
    } finally { await page.close(); }
  });

  await Promise.all(running);
  await chrome.close();
  server.closeAllConnections();
  server.close();
});
