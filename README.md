# gofullscreen.js

Shows any element of a web page in full screen, also on iPhones.

[![npm version](https://img.shields.io/npm/v/gofullscreen?color=cb3837&logo=npm)](https://www.npmjs.com/package/gofullscreen)
[![CI](https://github.com/ckgiri/gofullscreen.js/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/gofullscreen.js/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**[Try the demo](https://ckgiri.github.io/gofullscreen.js/)**

- iPhones have no full screen mode for elements. There, the element covers the browser window instead.
- The same happens in frames that have no permission for full screen.
- Videos on iPhones open in the full screen player of the phone.
- It works in Safari versions before 16.4, which use older names.
- It can be imported on a server, and it has TypeScript types and zero dependencies.
- It can replace `screenfull` with one changed line.

```sh
npm install gofullscreen
```

## Use

```js
import { goFullscreen, leaveFullscreen, onFullscreenChange } from 'gofullscreen';

const player = document.querySelector('#player');

button.addEventListener('click', () => goFullscreen(player));

onFullscreenChange((element) => {
  button.textContent = element ? 'Close' : 'Full screen';
});
```

Browsers allow full screen only directly after a click or a key press. Call `goFullscreen` first in the handler, before any `await`.

## Functions

| Function                         | Meaning                                                                                       |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| `goFullscreen(element, options)` | Shows the element, or the whole page without one. Gives the mode that was used                |
| `leaveFullscreen()`              | Ends full screen. Does nothing when nothing is in full screen                                 |
| `toggleFullscreen(element)`      | Shows the element, or ends full screen when it is shown already                               |
| `isFullscreen(element)`          | Tells if the element is in full screen. Without an element, any one counts                    |
| `fullscreenElement()`            | Gives the element in full screen, or `null`                                                   |
| `onFullscreenChange(listener)`   | Calls the listener after each change, also for the Escape key. Gives a function that stops it |
| `fullscreenMode(element)`        | Tells which mode the element would get, or `null` for none                                    |

`goFullscreen` rejects when the browser refuses, so handle the error if that matters to your page.

### Modes

| Mode       | What people see                                            |
| ---------- | ---------------------------------------------------------- |
| `'screen'` | The real full screen mode                                  |
| `'video'`  | The video player of the iPhone                             |
| `'window'` | The element covers the page, and browser bars stay visible |

### Options

| Option         | Meaning                                                                     |
| -------------- | --------------------------------------------------------------------------- |
| `fallback`     | `false` rejects instead of covering the window. Default: `true`             |
| `navigationUI` | `'hide'` or `'show'` for the navigation buttons of the device, in real mode |

## Covering the window

The Escape key ends this mode, but phones have no such key. Put a close button inside of the element:

```js
closeButton.addEventListener('click', () => leaveFullscreen());
```

The element gets the attribute `data-fullscreen`, which you can use in CSS. It also gets inline styles, and your own come back at the end. The page behind it does not scroll.

```css
#player[data-fullscreen] {
  padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
}
```

Limits of this mode:

- The whole page cannot use it, because it fills the window already. `goFullscreen()` without an element rejects on iPhones.
- Inside of a frame, the element fills the frame. Add `allow="fullscreen"` to the `<iframe>` to get the real mode.
- Before iOS 17, a parent with `transform`, `filter` or `z-index` in its CSS can hold the element back.

## Change from screenfull

```diff
-import screenfull from 'screenfull';
+import screenfull from 'gofullscreen/screenfull';
```

It has the same methods and properties, and the tests compare it with `screenfull` 6. It uses the real mode only. Two things differ:

- Without a full screen mode, `request()` rejects. In `screenfull`, the method does not exist.
- Names of Firefox before 64 and of Internet Explorer are not supported.

## Tested

The tests run in Chromium, Firefox and WebKit under a strict Content Security Policy. iPhones and old Safari versions are imitated by removing parts of the browser. The package has not been tested on a real iPhone.

## License

[MIT](LICENSE)
