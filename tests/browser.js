// Drives the Chrome that is already installed. No packages needed.
// Chrome is started with every outside address blocked, so tests never touch the real internet.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(f => fs.existsSync(f));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launch() {
  if (!CHROME) throw Error('Google Chrome was not found. Set CHROME to its full path.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-test-'));
  const args = ['--headless=new', '--remote-debugging-pipe', '--user-data-dir=' + dir, '--no-first-run', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'];
  if (process.env.CI) args.push('--no-sandbox');
  const chrome = spawn(CHROME, [...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const waiting = new Map(), listeners = new Map();
  let id = 0, buffer = '';
  chrome.stdio[4].setEncoding('utf8').on('data', d => {
    buffer += d;
    for (let i; (i = buffer.indexOf('\0')) >= 0; buffer = buffer.slice(i + 1)) {
      const m = JSON.parse(buffer.slice(0, i));
      if (m.id) { const [ok, no] = waiting.get(m.id); waiting.delete(m.id); m.error ? no(Error(m.error.message)) : ok(m.result); }
      else (listeners.get(m.sessionId) || []).forEach(f => f(m.method, m.params));
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    waiting.set(++id, [ok, no]);
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });

  // Opens a page and records anything that goes wrong on it.
  async function open(url, { width = 1440, height = 900 } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId), problems = [];
    let loaded;
    const load = new Promise(r => { loaded = r; });
    listeners.set(sessionId, [(m, p) => {
      if (m === 'Page.loadEventFired') loaded();
      if (m === 'Runtime.exceptionThrown') problems.push('script error: ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text));
      if (m === 'Network.responseReceived' && p.response.status >= 400) problems.push(p.response.status + ' ' + p.response.url);
    }]);
    for (const d of ['Page', 'Runtime', 'Network']) await s(d + '.enable');
    await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await s('Page.navigate', { url });
    await Promise.race([load, sleep(20000).then(() => problems.push('page did not finish loading'))]);
    const run = async code => {
      const r = await s('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    return {
      problems, run,
      // Waits until the expression is true; the message says what never happened.
      until: async (code, message, ms = 10000) => {
        for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await run(`!!(${code})`)) return;
        throw Error('Never happened: ' + message);
      },
      mouse: (type, x, y) => s('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }),
      close: () => send('Target.disposeBrowserContext', { browserContextId }),
    };
  }
  const close = async () => {
    const gone = new Promise(r => chrome.once('exit', r));
    send('Browser.close').catch(() => {});
    await Promise.race([gone, sleep(3000)]);
    chrome.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  };
  return { open, close };
}
module.exports = { launch, sleep };
