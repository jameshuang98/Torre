#!/usr/bin/env node
// Drives the running Torre app in headless Chrome or Edge, the way a user does.
//
//   node .claude/skills/verify-torre/drive.mjs doctor
//   node .claude/skills/verify-torre/drive.mjs <journey> [<journey> ...]
//   node .claude/skills/verify-torre/drive.mjs all
//
// <journey> is a name in journeys/ (ascent, board, library, practice, puzzles, quest, review, tower) or a path to an .mjs file.
// It needs no packages: Node's own WebSocket talks to the browser over the DevTools protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const URL_BASE = (process.env.TORRE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const TIMEOUT = 8000; // one wait
const JOURNEY_TIMEOUT = 75000; // a whole journey, so a stuck one still closes its browser. It can export its own `timeout`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const env = process.env;
  const candidates = [
    env.TORRE_BROWSER,
    env.ProgramFiles && `${env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    env['ProgramFiles(x86)'] && `${env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
    env['ProgramFiles(x86)'] && `${env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
    env.ProgramFiles && `${env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  return candidates.find((c) => c && existsSync(c)) ?? null;
}

/** Read-only: is there a browser, and is the server up and serving THIS checkout? */
async function doctor() {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail });
  add('node has WebSocket', typeof WebSocket === 'function', process.version);
  const browser = findBrowser();
  add('browser found', browser !== null, browser ?? 'install Chrome or Edge, or set TORRE_BROWSER');
  try {
    const html = await (await fetch(`${URL_BASE}/`, { signal: AbortSignal.timeout(TIMEOUT) })).text();
    add('server is Torre', html.includes('<title>Torre</title>'), URL_BASE);
    // Vite's dev build records each file's absolute path, which says which checkout this is.
    const app = await (await fetch(`${URL_BASE}/src/App.tsx`, { signal: AbortSignal.timeout(TIMEOUT) })).text();
    const served = /_jsxFileName = "([^"]+)\/src\/App\.tsx"/.exec(app)?.[1] ?? null;
    const same = served !== null && path.resolve(served).toLowerCase() === REPO.toLowerCase();
    add('server serves this checkout', same, served ?? 'unknown (not the dev server?)');
  } catch (error) {
    add('server answers', false, `${URL_BASE}: ${error.cause?.code ?? error.message}. Start it: see Launch in SKILL.md`);
  }
  for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}: ${c.detail}`);
  return checks.every((c) => c.ok);
}

/** A browser with its own empty profile, so it can't see or change anyone's saved progress. */
async function launchBrowser() {
  const profile = mkdtempSync(path.join(tmpdir(), 'verify-torre-'));
  const child = spawn(
    findBrowser(),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-sync',
      '--window-size=1280,1000',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const exited = new Promise((r) => child.once('exit', r));
  process.once('exit', () => child.kill()); // backstop if this script dies early
  let send = null;
  const close = async () => {
    await Promise.race([send?.('Browser.close').catch(() => {}), sleep(1000)]);
    await Promise.race([exited, sleep(3000)]);
    if (child.exitCode === null) child.kill(); // only ever the process started above
    await Promise.race([exited, sleep(2000)]);
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (error) {
      console.log(`note: could not remove the temp profile ${profile}: ${error.code}`);
    }
  };
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    const deadline = Date.now() + 15000;
    let lines = [];
    while (lines.length < 2) {
      if (Date.now() > deadline || child.exitCode !== null) throw new Error('the browser did not start');
      if (existsSync(portFile)) lines = readFileSync(portFile, 'utf8').trim().split('\n');
      await sleep(50);
    }
    const ws = new WebSocket(`ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error('could not connect to the browser'));
    });
    let id = 0;
    const waiting = new Map();
    const listeners = new Set();
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      const call = waiting.get(msg.id);
      if (call) {
        waiting.delete(msg.id);
        if (msg.error) call.reject(new Error(`${call.method}: ${msg.error.message}`));
        else call.resolve(msg.result);
      } else for (const listener of listeners) listener(msg);
    };
    ws.onclose = () => {
      for (const call of waiting.values()) call.reject(new Error(`${call.method}: the browser closed`));
      waiting.clear();
    };
    send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        waiting.set(++id, { resolve, reject, method });
        ws.send(JSON.stringify({ id, method, params, sessionId }));
      });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    return { send: (method, params) => send(method, params, sessionId), on: (fn) => listeners.add(fn), close };
  } catch (error) {
    await close();
    throw error;
  }
}

/** Runs in the page before any of its code: the same clock, set ahead. */
function shiftClock(ms) {
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...args) {
      if (args.length > 0) super(...args);
      else super(Real.now() + ms);
    }
    static now() {
      return Real.now() + ms;
    }
  };
}

/** What a journey gets as `t`. Every action is real mouse or keyboard input. */
async function createDriver(cdp, outDir, print) {
  const log = [];
  const problems = [];
  const note = (line) => {
    log.push(line);
    print(`  ${line}`);
  };
  cdp.on(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') {
      problems.push(`exception: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      problems.push(`console.error: ${params.args.map((a) => a.value ?? a.description).join(' ')}`);
    } else if (method === 'Network.responseReceived' && params.response.status >= 400) {
      problems.push(`HTTP ${params.response.status}: ${params.response.url}`);
    }
  });
  for (const domain of ['Page', 'Runtime', 'Network', 'DOM', 'Accessibility']) await cdp.send(`${domain}.enable`);
  // Phone widths act like a phone: scrollbars lie over the page instead of taking width from it.
  const resize = (width, height) =>
    cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await resize(1280, 1000);

  /** Runs a function in the page. Read with this; never change app state with it. */
  const read = async (fn, ...args) => {
    const res = await cdp.send('Runtime.evaluate', {
      expression: `(${fn})(...${JSON.stringify(args)})`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    return res.result.value;
  };

  /** Polls until check() is truthy and returns that value. A timeout fails the journey. */
  const until = async (what, check, timeout = TIMEOUT) => {
    const deadline = Date.now() + timeout;
    let lastError = null;
    for (;;) {
      try {
        const value = await check();
        if (value) return value;
        lastError = null;
      } catch (error) {
        lastError = error; // e.g. the page is navigating
      }
      if (Date.now() > deadline) {
        throw new Error(`timed out waiting for: ${what}${lastError ? ` (${lastError.message})` : ''}`);
      }
      await sleep(40);
    }
  };

  const expect = async (what, check, timeout) => {
    const value = await until(what, check, timeout);
    note(`ok   ${what}`);
    return value;
  };

  const mouse = (type, x, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });
  const clickAt = async (x, y) => {
    await mouse('mouseMoved', x, y, { button: 'none' });
    await mouse('mousePressed', x, y, { buttons: 1, clickCount: 1 });
    await mouse('mouseReleased', x, y, { clickCount: 1 });
  };

  /** Finds one visible, enabled element by ARIA role and exact accessible name, scrolled into view. */
  const locate = (role, name) =>
    until(`${role} "${name}"`, async () => {
      const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
      const { nodes } = await cdp.send('Accessibility.queryAXTree', { nodeId: root.nodeId, role, accessibleName: name });
      for (const node of nodes) {
        if (node.ignored || node.properties?.some((p) => p.name === 'disabled' && p.value.value)) continue;
        const target = { backendNodeId: node.backendDOMNodeId };
        try {
          await cdp.send('DOM.scrollIntoViewIfNeeded', target);
          const { model } = await cdp.send('DOM.getBoxModel', target);
          const q = model.border;
          return { ...target, x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2 };
        } catch {
          // Not rendered: try the next match.
        }
      }
      return null;
    });

  const squareCenter = (square) =>
    until(`square ${square}`, () =>
      read((s) => {
        const el = document.querySelector(`[data-square="${s}"]`);
        if (!el) return null;
        el.scrollIntoView({ block: 'nearest' });
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, square),
    );

  const clock = { days: 0, script: null };

  const ready = () => until('the page to render', () => read(() => document.querySelector('main')?.childElementCount > 0));

  const t = {
    note,
    read,
    until,
    expect,
    async goto(route) {
      note(`do   open ${route}`);
      await cdp.send('Page.navigate', { url: `${URL_BASE}${route}` });
      await until(`${route} to load`, () =>
        read((r) => document.readyState === 'complete' && location.pathname + location.search === r, route),
      );
      await ready();
    },
    async reload() {
      note('do   reload the page');
      await read(() => void (window.__beforeReload = true));
      await cdp.send('Page.reload');
      await until('the reload', () => read(() => !window.__beforeReload && document.readyState === 'complete'));
      await ready();
    },
    /** Moves the page's clock ahead, as if you came back that many days later, and reloads. Calls add up. */
    async travel(days) {
      note(`do   come back ${days} ${days === 1 ? 'day' : 'days'} later`);
      if (clock.script) await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: clock.script });
      clock.days += days;
      const source = `(${shiftClock})(${clock.days * 864e5})`;
      clock.script = (await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source })).identifier;
      await t.reload();
    },
    /** Sets the viewport, e.g. 375 by 812 for a phone. It starts at 1280 by 1000. */
    async resize(width, height) {
      note(`do   resize to ${width}x${height}`);
      await resize(width, height);
    },
    async click(role, name) {
      note(`do   click ${role} "${name}"`);
      const { x, y } = await locate(role, name);
      await clickAt(x, y);
    },
    async fill(role, name, value) {
      note(`do   type "${value}" into ${role} "${name}"`);
      const { x, y } = await locate(role, name);
      await clickAt(x, y);
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2, commands: ['selectAll'] });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2 });
      await cdp.send('Input.insertText', { text: value });
    },
    /** key is a DOM key name: ArrowLeft, ArrowRight, Escape, Tab, Enter. */
    async press(key) {
      note(`do   press ${key}`);
      const code = { ArrowLeft: 37, ArrowRight: 39, Escape: 27, Tab: 9, Enter: 13 }[key];
      if (!code) throw new Error(`press() does not know the key ${key}`);
      const event = { key, code: key, windowsVirtualKeyCode: code, ...(key === 'Enter' ? { text: '\r' } : {}) };
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    },
    /** Click-to-move: click the piece, then the target square. */
    async move(from, to) {
      note(`do   move ${from}-${to} by clicking`);
      for (const square of [from, to]) {
        const { x, y } = await squareCenter(square);
        await clickAt(x, y);
      }
    },
    async drag(from, to) {
      note(`do   drag ${from}-${to}`);
      const a = await squareCenter(from);
      const b = await squareCenter(to);
      await mouse('mouseMoved', a.x, a.y, { button: 'none' });
      await mouse('mousePressed', a.x, a.y, { buttons: 1, clickCount: 1 });
      for (let i = 1; i <= 8; i++) {
        await mouse('mouseMoved', a.x + ((b.x - a.x) * i) / 8, a.y + ((b.y - a.y) * i) / 8, { buttons: 1 });
        await sleep(20);
      }
      await mouse('mouseReleased', b.x, b.y, { clickCount: 1 });
      await sleep(80); // the board's drag library ignores clicks for 50 ms after a drop, faster than a hand
    },
    /** The board as drawn, in FEN piece-placement form. */
    board: () =>
      read(() => {
        let fen = '';
        for (let rank = 8; rank >= 1; rank--) {
          let empty = 0;
          for (const file of 'abcdefgh') {
            const piece = document.querySelector(`[data-square="${file}${rank}"] [data-piece]`)?.dataset.piece;
            if (!piece) {
              empty++;
              continue;
            }
            fen += (empty || '') + (piece[0] === 'w' ? piece[1].toUpperCase() : piece[1].toLowerCase());
            empty = 0;
          }
          fen += (empty || '') + (rank > 1 ? '/' : '');
        }
        return fen;
      }),
    expectBoard: (what, placement) => expect(what, async () => (await t.board()) === placement),
    /** Visible text of the page or of the first visible match of a selector, with whitespace collapsed. */
    text: (selector = 'main') =>
      read((s) => {
        const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length > 0);
        return el ? el.innerText.replace(/\s+/g, ' ').trim() : '';
      }, selector),
    /** Ignores case, because the CSS shows some labels in capitals. */
    expectText: (text, selector) =>
      expect(`${selector ?? 'page'} shows "${text}"`, async () =>
        (await t.text(selector)).toLowerCase().includes(text.toLowerCase()),
      ),
    /** Read-only check of a side effect: the saved value, parsed. */
    stored: (key) => read((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key),
    /** Saves <name>.png and <name>.aria.txt as evidence. */
    async snap(name) {
      await sleep(250); // let the 160 ms piece animation finish
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, 'base64'));
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const lines = nodes
        .filter((n) => !n.ignored && n.name?.value && !['InlineTextBox', 'StaticText'].includes(n.role?.value))
        .map((n) => `${n.role.value} "${n.name.value}"`);
      const status = await t.text('.study__panel [role=status]');
      const page = await t.text();
      writeFileSync(
        path.join(outDir, `${name}.aria.txt`),
        [`url: ${await read(() => location.href)}`, `status: ${status}`, `board: ${await t.board()}`, `text: ${page}`, '', ...lines, ''].join('\n'),
      );
      note(`snap ${name}.png, ${name}.aria.txt`);
    },
  };
  return { t, log, problems };
}

async function runJourney(name, print) {
  const file = name.endsWith('.mjs') ? path.resolve(name) : path.join(HERE, 'journeys', `${name}.mjs`);
  if (!existsSync(file)) throw new Error(`no journey "${name}"`);
  const { default: journey, timeout = JOURNEY_TIMEOUT } = await import(pathToFileURL(file).href);
  const label = path.basename(file, '.mjs');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join(HERE, 'evidence', `${label}-${stamp}`);
  mkdirSync(outDir, { recursive: true });
  print(`\n${label}`);

  const browser = await launchBrowser();
  let driver = null;
  let error = null;
  let timer;
  try {
    driver = await createDriver(browser, outDir, print);
    const tooLong = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`still running after ${timeout / 1000} s`)), timeout);
    });
    const run = journey(driver.t);
    run.catch(() => {}); // after a timeout, its late failure is expected
    await Promise.race([run, tooLong]);
    if (driver.problems.length > 0) throw new Error(`the page reported problems:\n${driver.problems.join('\n')}`);
  } catch (e) {
    error = e;
    await driver?.t.snap('failure').catch(() => {});
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
  const verdict = error ? `FAIL ${label}: ${error.message}` : `PASS ${label}`;
  const report = [verdict, `url: ${URL_BASE}`, `checkout: ${REPO}`, '', ...(driver?.log ?? []), '', 'page problems:', ...(driver?.problems.length ? driver.problems : ['none']), ''];
  writeFileSync(path.join(outDir, 'report.txt'), report.join('\n'));
  print(`${verdict}\nevidence: ${path.relative(process.cwd(), outDir)}`);
  return !error;
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.log('usage: drive.mjs doctor | all | <journey> [<journey> ...]');
  process.exitCode = 2;
} else if (!(await doctor())) {
  process.exitCode = 1;
} else if (args[0] !== 'doctor') {
  const names =
    args[0] === 'all' ? readdirSync(path.join(HERE, 'journeys')).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)) : args;
  // Each journey has its own browser and profile, so several run at once. Their output is held back until each ends.
  const results = await Promise.all(
    names.map(async (name) => {
      const held = [];
      const print = names.length === 1 ? console.log : (line) => held.push(line);
      try {
        return await runJourney(name, print);
      } catch (error) {
        print(`FAIL ${name}: ${error.message}`);
        return false;
      } finally {
        if (held.length) console.log(held.join('\n'));
      }
    }),
  );
  process.exitCode = results.every(Boolean) ? 0 : 1;
}
