// Tests full screen in Chromium, Firefox and WebKit, on a page with a strict Content Security Policy.
// iPhones and old Safari versions are imitated by removing parts of the Fullscreen API.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright-core';

const PAGE = `<!doctype html><html lang="en"><link rel="stylesheet" href="/page.css"><title>Test</title>
<div class="moved"><div id="box">Box</div></div><div id="over">Over</div>
<video id="video"></video><div id="host"></div><button id="button">Go</button>
<iframe id="frame" src="FRAME"></iframe><p id="long"></p>`;
const CSS = `.moved { transform: translate(50px, 50px); overflow: hidden; width: 90px; height: 40px; }
#box { color: green; width: 50px; padding: 7px; border: 3px solid blue; margin: 5px; }
#over { position: fixed; inset: 0 auto auto 0; z-index: 2147483647; background: yellow; }
#button { position: fixed; right: 0; bottom: 0; z-index: 2147483647; }
#long { height: 3000px; }`;

const server = createServer(async ({ url }, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'self'; frame-src *");
  const script = /^\/(?:compare\/index|\w+)\.js$/.test(url);
  if (url === '/page.css') response.setHeader('Content-Type', 'text/css').end(CSS);
  else if (script) {
    const file = url.startsWith('/compare') ? '../node_modules/screenfull/index.js' : `../dist${url}`;
    response.setHeader('Content-Type', 'text/javascript').end(await readFile(new URL(file, import.meta.url)));
  } else
    response
      .setHeader('Content-Type', 'text/html')
      .end(url === '/frame' ? '<!doctype html><div id="inner">Inner</div>' : PAGE.replace('FRAME', frameAddress));
});
await new Promise((resolve) => server.listen(0, resolve));
const address = `http://127.0.0.1:${server.address().port}/`;
// Another origin, so that the frame has no permission for full screen.
const frameAddress = `${address.replace('127.0.0.1', 'localhost')}frame`;

/** Removes the standard names, and the old names too for an iPhone. */
function removeApi(all) {
  const remove = (target, pattern) => {
    for (const name of Object.getOwnPropertyNames(target)) if (pattern.test(name)) Reflect.deleteProperty(target, name);
  };
  const pattern = all ? /fullscreen/i : /^(?:on)?(?:request|exit)?fullscreen/i;
  for (const { prototype } of [Document, Element, HTMLElement, HTMLVideoElement, ShadowRoot])
    remove(prototype, pattern);
}

/** Runs code in a click handler, because browsers allow full screen only there. */
async function click(page, code, argument) {
  await page.evaluate(
    ([source, value]) => {
      const run = window[source];
      document.querySelector('#button').onclick = () => {
        window.result = Promise.resolve(run(value)).catch((error) => `${error.name}: ${error.message}`);
      };
    },
    [code, argument],
  );
  const { x, y, width, height } = await page.locator('#button').boundingBox();
  await page.mouse.click(x + width / 2, y + height / 2);
  return page.evaluate(() => window.result);
}

const same = (a, b) => assert.deepEqual(a, b);
const state = async (page, count) => {
  // The event of the browser can come after the promise, and late on slow machines.
  await page
    .waitForFunction((expected) => window.changes.length >= expected, count, { timeout: 5000 })
    .catch(() => undefined);
  await page.waitForTimeout(150);
  return page.evaluate(() => {
    const element = window.fullscreen.fullscreenElement();
    return [element?.id ?? null, window.changes.splice(0)];
  });
};
const isTop = (page) =>
  page.evaluate(() => {
    const box = document.querySelector('#box');
    const { x, y, width, height } = box.getBoundingClientRect();
    const points = [
      [2, 2],
      [innerWidth - 2, 2],
      [innerWidth / 2, innerHeight / 2],
    ];
    return (
      [x, y, width, height].join() === [0, 0, innerWidth, innerHeight].join() &&
      points.every(([a, b]) => document.elementFromPoint(a, b) === box)
    );
  });

const tests = {
  async 'real full screen mode'(page) {
    same(await page.evaluate(() => window.fullscreen.fullscreenMode()), 'screen');
    same(await click(page, 'go', '#box'), 'screen');
    assert.equal(await page.evaluate(() => document.fullscreenElement?.id), 'box');
    same(await state(page, 1), ['box', ['box']]);
    same(await page.evaluate(() => window.fullscreen.toggleFullscreen(document.querySelector('#box'))), null);
    same(await state(page, 1), [null, [null]]);
    await page.evaluate(() => window.fullscreen.leaveFullscreen());
    same(await click(page, 'go', undefined), 'screen');
    assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true);
  },
  async 'elements in a shadow root'(page) {
    same(await click(page, 'goShadow'), 'screen');
    assert.equal((await state(page, 1))[0], 'deep');
  },
  async 'errors arrive'(page) {
    const message = await page.evaluate(() => window.go('#box').catch((error) => error.name));
    // Some test browsers allow full screen without a click.
    assert.ok(['TypeError', 'screen', 'NotAllowedError'].includes(message), message);
    assert.match(
      await page.evaluate(() => window.fullscreen.goFullscreen(null).catch(String)),
      /element does not exist/,
    );
  },
  async 'a frame without permission gets the fallback'(page) {
    const frame = page.frames().find((one) => one.url().endsWith('/frame'));
    const result = await frame.evaluate(async () => {
      const { fullscreenMode, goFullscreen } = await import('/index.js');
      const inner = document.querySelector('#inner');
      return [
        fullscreenMode(),
        fullscreenMode(inner),
        await goFullscreen(inner),
        inner.getBoundingClientRect().height === innerHeight,
      ];
    });
    same(result, [null, 'window', 'window', true]);
  },
  async 'same results as screenfull'(page) {
    const run = async (name) => {
      const list = [await click(page, 'compare', [name, 'request'])];
      await page.waitForTimeout(300);
      list.push(await page.evaluate((lib) => window.report(lib), name));
      list.push(await page.evaluate((lib) => window.compare([lib, 'toggle']), name));
      await page.waitForTimeout(300);
      list.push(await page.evaluate((lib) => window.report(lib), name));
      return list;
    };
    const expected = await run('original');
    assert.equal(expected[1][1], 'box');
    same(await run('replacement'), expected);
  },

  async 'iphone: the element covers the window'(page) {
    same(
      await page.evaluate(() => [
        window.fullscreen.fullscreenMode(),
        window.fullscreen.fullscreenMode(document.querySelector('#box')),
      ]),
      [null, 'window'],
    );
    const before = await page.evaluate(() => [
      document.querySelector('#box').outerHTML,
      document.documentElement.outerHTML.slice(0, 40),
    ]);
    const size = await page.locator('#box').boundingBox();
    same(await click(page, 'go', '#box'), 'window');
    assert.equal(await isTop(page), true);
    same(await state(page, 1), ['box', ['box']]);
    const style = await page.evaluate(() => {
      const { color, paddingTop, borderTopWidth, backgroundColor, display } = getComputedStyle(
        document.querySelector('#box'),
      );
      return [
        color,
        paddingTop,
        borderTopWidth,
        backgroundColor,
        display,
        getComputedStyle(document.documentElement).overflow,
      ];
    });
    same(style, ['rgb(0, 128, 0)', '7px', '3px', 'rgb(0, 0, 0)', 'block', 'hidden']);
    // Going again changes nothing.
    same(await page.evaluate(() => window.go('#box')), 'window');
    await page.keyboard.press('Escape');
    same(await state(page, 1), [null, [null]]);
    same(
      await page.evaluate(() => [
        document.querySelector('#box').outerHTML,
        document.documentElement.outerHTML.slice(0, 40),
      ]),
      before,
    );
    same(await page.locator('#box').boundingBox(), size);
  },
  async 'iphone: styles changed in between stay, and a removed element ends the mode'(page) {
    await page.evaluate(() => window.go('#box'));
    await page.evaluate(() => (document.querySelector('#box').style.color = 'red'));
    await page.evaluate(() => window.fullscreen.leaveFullscreen());
    await page.evaluate(() => window.go('#box'));
    await page.evaluate(() => window.go('#over'));
    same(await state(page, 5), ['over', ['box', null, 'box', null, 'over']]);
    await page.evaluate(() => document.querySelector('#over').remove());
    same(await state(page, 1), [null, [null]]);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'visible');
    assert.match(
      await page.evaluate(() => window.fullscreen.goFullscreen(document.createElement('p')).catch(String)),
      /not in the page/,
    );
  },
  async 'iphone: works without popovers, before iOS 17'(page) {
    const result = await page.evaluate(async () => {
      delete HTMLElement.prototype.showPopover;
      const over = document.querySelector('#over');
      const before = over.outerHTML;
      await window.go('#over');
      const { width, height } = over.getBoundingClientRect();
      const covers = width === innerWidth && height === innerHeight && document.elementFromPoint(9, 9) === over;
      await window.fullscreen.leaveFullscreen();
      return [covers, over.outerHTML === before];
    });
    same(result, [true, true]);
  },
  async 'iphone: no fallback for the page, or when it is switched off'(page) {
    assert.match(await page.evaluate(() => window.fullscreen.goFullscreen().catch(String)), /cannot show the element/);
    assert.match(
      await page.evaluate(() => window.go('#box', { fallback: false }).catch(String)),
      /cannot show the element/,
    );
    same(await state(page, 0), [null, []]);
  },
  async 'iphone: videos open in the player'(page) {
    const result = await page.evaluate(async () => {
      const video = document.querySelector('#video');
      const player = (active, event) => () => {
        Object.defineProperty(video, 'webkitDisplayingFullscreen', { value: active, configurable: true });
        setTimeout(() => video.dispatchEvent(new Event(event)), 5);
      };
      video.webkitEnterFullscreen = player(true, 'webkitbeginfullscreen');
      video.webkitExitFullscreen = player(false, 'webkitendfullscreen');
      const list = [
        window.fullscreen.fullscreenMode(video),
        await window.go('#video'),
        window.fullscreen.isFullscreen(video),
        await window.go('#video'),
      ];
      await window.fullscreen.leaveFullscreen();
      await new Promise((resolve) => setTimeout(resolve, 30));
      return [...list, window.fullscreen.isFullscreen(video)];
    });
    same(result, ['video', 'video', true, 'video', false]);
    same(await state(page, 2), [null, ['video', null]]);
  },

  async 'old safari: names with a prefix'(page) {
    same(await page.evaluate(() => ['requestFullscreen' in document.body, window.fullscreen.fullscreenMode()]), [
      false,
      'screen',
    ]);
    same(await click(page, 'go', '#box'), 'screen');
    same(await state(page, 1), ['box', ['box']]);
    await page.evaluate(() => window.fullscreen.leaveFullscreen());
    same(await state(page, 1), [null, [null]]);
  },
};

let failed = 0;
await Promise.all(
  [chromium, firefox, webkit].map(async (type) => {
    const browser = await type.launch();
    for (const [name, run] of Object.entries(tests)) {
      // Firefox has never needed the names with a prefix.
      if (name.startsWith('old safari') && type === firefox) continue;
      const page = await browser.newPage();
      page.setDefaultTimeout(8000);
      const problems = [];
      page.on('pageerror', (error) => problems.push(error.message));
      try {
        await page.goto(address);
        if (/^(?:iphone|old)/.test(name)) await page.evaluate(removeApi, name.startsWith('iphone'));
        await page.evaluate(async () => {
          window.fullscreen = await import('/index.js');
          const libraries = {
            original: (await import('/compare/index.js')).default,
            replacement: (await import('/screenfull.js')).default,
          };
          window.changes = [];
          window.fullscreen.onFullscreenChange((element) => window.changes.push(element?.id ?? null));
          const get = (selector) => (selector ? document.querySelector(selector) : undefined);
          window.go = (selector, options) => window.fullscreen.goFullscreen(get(selector), options);
          window.goShadow = () => {
            const deep = document.createElement('div');
            deep.id = 'deep';
            get('#host').attachShadow({ mode: 'open' }).append(deep);
            return window.fullscreen.goFullscreen(deep);
          };
          const events = { original: 0, replacement: 0 };
          for (const [key, library] of Object.entries(libraries)) library.on?.('change', () => events[key]++);
          window.compare = ([key, method]) => libraries[key][method](get('#box'));
          window.report = (key) => {
            const { isFullscreen, element, isEnabled, raw } = libraries[key];
            const count = events[key];
            events.original = events.replacement = 0;
            return [isFullscreen, element?.id ?? null, isEnabled, Object.entries(raw), count];
          };
        });
        await run(page);
        assert.deepEqual(problems, []);
        console.log(`✔ ${type.name()}: ${name}`);
      } catch (error) {
        failed++;
        console.log(`✖ ${type.name()}: ${name}\n${error.message}`);
      }
      await page.close();
    }
    await browser.close();
  }),
);
server.close();
server.closeAllConnections();
if (failed > 0) process.exitCode = 1;
