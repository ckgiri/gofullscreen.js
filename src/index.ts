import { exitNative, findNames, isAllowed, nativeElement, requestNative } from './native.js';
import { coverWindow, type Cover } from './window.js';

/**
 * How an element is shown:
 * - `'screen'`: the real full screen mode.
 * - `'video'`: the video player of the iPhone.
 * - `'window'`: the element covers the browser window.
 */
export type FullscreenMode = 'screen' | 'video' | 'window';

export interface GoFullscreenOptions {
  /** Cover the browser window when there is no full screen mode. Default: true. */
  fallback?: boolean;
  /** Show or hide the navigation buttons of the device. The browser decides by default. */
  navigationUI?: FullscreenNavigationUI;
}

/** iPhones can show videos in full screen, and no other elements. */
interface PhoneVideo extends HTMLVideoElement {
  webkitEnterFullscreen(): void;
  webkitExitFullscreen(): void;
  readonly webkitDisplayingFullscreen: boolean;
}

type Listener = (element: Element | null) => void;

const listeners = new Set<Listener>();
let cover: Cover | undefined;
let video: PhoneVideo | undefined;

const isPhoneVideo = (element: Element): element is PhoneVideo =>
  element.localName === 'video' && typeof (element as PhoneVideo).webkitEnterFullscreen === 'function';

const notify = () => {
  const element = fullscreenElement();
  for (const listener of [...listeners]) listener(element);
};

/** Tells what `goFullscreen()` can do with an element. Gives null when it can do nothing. */
export function fullscreenMode(element?: Element): FullscreenMode | null {
  if (typeof document === 'undefined') return null;
  if (isAllowed()) return 'screen';
  if (!element) return null;
  if (isPhoneVideo(element)) return 'video';
  // The page already fills the window.
  return element instanceof HTMLElement && element !== document.documentElement ? 'window' : null;
}

/** Gives the element that is in full screen now, or null. */
export function fullscreenElement(): Element | null {
  return nativeElement() ?? cover?.element ?? (video?.webkitDisplayingFullscreen ? video : null);
}

/** Tells if an element is in full screen now. Without an element, any one counts. */
export function isFullscreen(element?: Element): boolean {
  const current = fullscreenElement();
  return element ? current === element : current !== null;
}

function playVideo(element: PhoneVideo): Promise<void> {
  if (element.webkitDisplayingFullscreen) return Promise.resolve();
  return new Promise((resolve) => {
    const onBegin = () => {
      video = element;
      notify();
      resolve();
    };
    const onEnd = () => {
      element.removeEventListener('webkitbeginfullscreen', onBegin);
      element.removeEventListener('webkitendfullscreen', onEnd);
      video = undefined;
      notify();
    };
    element.addEventListener('webkitbeginfullscreen', onBegin);
    element.addEventListener('webkitendfullscreen', onEnd);
    try {
      element.webkitEnterFullscreen();
    } catch (error) {
      element.removeEventListener('webkitbeginfullscreen', onBegin);
      element.removeEventListener('webkitendfullscreen', onEnd);
      throw error;
    }
  });
}

/**
 * Shows an element in full screen, or the whole page without one. Browsers allow it only in a click or key handler.
 * Gives the mode that was used.
 */
export async function goFullscreen(
  element?: Element | null,
  options: GoFullscreenOptions = {},
): Promise<FullscreenMode> {
  if (element === null) throw new TypeError('gofullscreen: the element does not exist.');
  const target = element ?? document.documentElement;
  const mode = fullscreenMode(target);
  // No "await" may come before the request, or the browser forgets the click.
  if (mode === 'screen') {
    const { navigationUI } = options;
    cover?.remove();
    await requestNative(target, navigationUI ? { navigationUI } : undefined);
    return mode;
  }
  if (mode === 'video') {
    await playVideo(target as PhoneVideo);
    return mode;
  }
  if (mode === null || options.fallback === false) {
    throw new Error('gofullscreen: this browser cannot show the element in full screen.');
  }
  if (cover?.element === target) return mode;
  if (!target.isConnected) throw new TypeError('gofullscreen: the element is not in the page.');
  cover?.remove();
  cover = coverWindow(target as HTMLElement, () => {
    cover = undefined;
    notify();
  });
  notify();
  return mode;
}

/** Ends the full screen mode. It does nothing when no element is in full screen. */
export async function leaveFullscreen(): Promise<void> {
  cover?.remove();
  if (video?.webkitDisplayingFullscreen) video.webkitExitFullscreen();
  await exitNative();
}

/** Shows an element in full screen, or ends the mode when this element is shown already. Gives the new mode, or null. */
export async function toggleFullscreen(
  element?: Element | null,
  options?: GoFullscreenOptions,
): Promise<FullscreenMode | null> {
  if (element === null || !isFullscreen(element ?? document.documentElement)) return goFullscreen(element, options);
  await leaveFullscreen();
  return null;
}

/**
 * Calls a function after each change, with the element in full screen or null. The Escape key counts too.
 * Gives a function that stops it.
 */
export function onFullscreenChange(listener: Listener): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const event = findNames()?.fullscreenchange;
  // An own function for each call, so that the same listener can be added twice.
  const own: Listener = (element) => listener(element);
  if (event && listeners.size === 0) document.addEventListener(event, notify);
  listeners.add(own);
  return () => {
    listeners.delete(own);
    if (event && listeners.size === 0) document.removeEventListener(event, notify);
  };
}
