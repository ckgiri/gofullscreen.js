import { exitNative, findNames, isAllowed, nativeElement, requestNative, type Names } from './native.js';

export type RawEventNames = Names;
export type EventName = 'change' | 'error';
type Handler = (event: Event) => void;

const nameOf = (event: EventName): string | undefined => {
  const names = findNames();
  return { change: names?.fullscreenchange, error: names?.fullscreenerror }[event];
};

/** Works like the `screenfull` package, version 6. */
const screenfull = {
  get isFullscreen(): boolean {
    return nativeElement() !== null;
  },
  get element(): Element | undefined {
    return nativeElement() ?? undefined;
  },
  get isEnabled(): boolean {
    return isAllowed();
  },
  get raw(): RawEventNames {
    return findNames() as RawEventNames;
  },
  request(element: Element = document.documentElement, options?: FullscreenOptions): Promise<void> {
    return requestNative(element, options);
  },
  exit(): Promise<void> {
    return exitNative();
  },
  toggle(element?: Element, options?: FullscreenOptions): Promise<void> {
    return screenfull.isFullscreen ? screenfull.exit() : screenfull.request(element, options);
  },
  on(event: EventName, handler: Handler): void {
    const name = nameOf(event);
    if (name) document.addEventListener(name, handler);
  },
  off(event: EventName, handler: Handler): void {
    const name = nameOf(event);
    if (name) document.removeEventListener(name, handler);
  },
  onchange(handler: Handler): void {
    screenfull.on('change', handler);
  },
  onerror(handler: Handler): void {
    screenfull.on('error', handler);
  },
};

export default screenfull;
