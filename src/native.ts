/** The names of the Fullscreen API in a browser. Safari before 16.4 uses names of its own. */
export interface Names {
  readonly requestFullscreen: string;
  readonly exitFullscreen: string;
  readonly fullscreenElement: string;
  readonly fullscreenEnabled: string;
  readonly fullscreenchange: string;
  readonly fullscreenerror: string;
}

const STANDARD: Names = {
  requestFullscreen: 'requestFullscreen',
  exitFullscreen: 'exitFullscreen',
  fullscreenElement: 'fullscreenElement',
  fullscreenEnabled: 'fullscreenEnabled',
  fullscreenchange: 'fullscreenchange',
  fullscreenerror: 'fullscreenerror',
};
const WEBKIT: Names = {
  requestFullscreen: 'webkitRequestFullscreen',
  exitFullscreen: 'webkitExitFullscreen',
  fullscreenElement: 'webkitFullscreenElement',
  fullscreenEnabled: 'webkitFullscreenEnabled',
  fullscreenchange: 'webkitfullscreenchange',
  fullscreenerror: 'webkitfullscreenerror',
};

/** Gives undefined on a server and on iPhones without the Fullscreen API. */
export function findNames(): Names | undefined {
  if (typeof document === 'undefined') return undefined;
  return [STANDARD, WEBKIT].find(
    (names) => names.exitFullscreen in document && names.requestFullscreen in document.documentElement,
  );
}

const read = (target: object, name: string) => (target as Record<string, unknown>)[name];

/** False in a frame without permission for full screen. */
export function isAllowed(): boolean {
  const names = findNames();
  return names !== undefined && read(document, names.fullscreenEnabled) === true;
}

export function nativeElement(): Element | null {
  const names = findNames();
  if (!names) return null;
  let element = read(document, names.fullscreenElement) as Element | null | undefined;
  // For an element inside of a shadow root, the document only knows the host.
  for (;;) {
    const inner =
      element?.shadowRoot && (read(element.shadowRoot, names.fullscreenElement) as Element | null | undefined);
    if (!inner || inner === element) return element ?? null;
    element = inner;
  }
}

/** Calls a method of the API. The older names give no promise, so their events tell the result. */
function call(target: object, method: string, names: Names, options?: FullscreenOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    const clean = () => {
      document.removeEventListener(names.fullscreenchange, done);
      document.removeEventListener(names.fullscreenerror, fail);
    };
    const done = () => {
      clean();
      resolve();
    };
    const fail = () => {
      clean();
      reject(new TypeError('gofullscreen: the browser refused. Call it directly in a click or key handler.'));
    };
    const result = (read(target, method) as (options?: FullscreenOptions) => Promise<void> | undefined).call(
      target,
      options,
    );
    if (result) {
      result.then(resolve, reject);
      return;
    }
    document.addEventListener(names.fullscreenchange, done);
    document.addEventListener(names.fullscreenerror, fail);
  });
}

export function requestNative(element: Element, options?: FullscreenOptions): Promise<void> {
  const names = findNames();
  if (!names) return Promise.reject(new Error('gofullscreen: this browser has no full screen mode.'));
  return call(element, names.requestFullscreen, names, options);
}

export async function exitNative(): Promise<void> {
  const names = findNames();
  if (!names || !nativeElement()) return;
  try {
    await call(document, names.exitFullscreen, names);
  } catch (error) {
    // The Escape key can be faster. Then there is nothing left to do.
    if (nativeElement()) throw error;
  }
}
