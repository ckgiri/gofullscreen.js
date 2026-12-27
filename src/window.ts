/** Lets an element cover the whole browser window, for browsers without a full screen mode. */
export interface Cover {
  readonly element: HTMLElement;
  /** Puts everything back. */
  remove(): void;
}

/** Sets inline styles and gives a function that brings the old ones back. Other inline styles stay as they are. */
function setStyles(element: HTMLElement, styles: Record<string, string>): () => void {
  const { style } = element;
  const hadStyle = element.hasAttribute('style');
  const old = Object.keys(styles).map(
    (name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const,
  );
  for (const [name, value] of Object.entries(styles)) style.setProperty(name, value, 'important');
  return () => {
    for (const [name, value, priority] of old) {
      if (value) style.setProperty(name, value, priority);
      else style.removeProperty(name);
    }
    // Chromium keeps an empty attribute if it is removed without reading it first.
    if (!hadStyle && !element.getAttribute('style')) element.removeAttribute('style');
  };
}

export function coverWindow(element: HTMLElement, onRemove: () => void): Cover {
  const undo: (() => void)[] = [];
  const styles: Record<string, string> = {
    position: 'fixed',
    top: '0',
    right: '0',
    bottom: '0',
    left: '0',
    'z-index': '2147483647',
    width: '100%',
    height: '100%',
    'min-width': '0',
    'min-height': '0',
    'max-width': 'none',
    'max-height': 'none',
    margin: '0',
    'box-sizing': 'border-box',
    transform: 'none',
    // Pictures and videos keep their shape, like in the real full screen mode.
    'object-fit': 'contain',
  };
  const { backgroundColor, color, padding, border, overflow, display } = getComputedStyle(element);
  // The real mode has a black background behind the element.
  styles['background-color'] = /^(?:transparent|rgba\(.*, 0\))$/.test(backgroundColor) ? '#000' : backgroundColor;

  // The top layer of the browser ignores transforms and stacking of the parents.
  const canRaise =
    typeof element.showPopover === 'function' && !element.hasAttribute('popover') && element.localName !== 'dialog';
  // The browser gives popovers styles of its own, so the present ones are kept.
  if (canRaise) Object.assign(styles, { color, padding, border, overflow, display });

  undo.push(setStyles(element, styles));
  undo.push(setStyles(document.documentElement, { overflow: 'hidden' }));
  element.setAttribute('data-fullscreen', '');
  undo.push(() => element.removeAttribute('data-fullscreen'));
  if (canRaise) {
    element.popover = 'manual';
    undo.push(() => element.removeAttribute('popover'));
    try {
      element.showPopover();
    } catch {
      element.removeAttribute('popover');
    }
  }

  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    for (const step of undo.reverse()) step();
    onRemove();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return;
    event.preventDefault();
    remove();
  };
  document.addEventListener('keydown', onKey);
  undo.push(() => document.removeEventListener('keydown', onKey));

  // The real mode ends when the element leaves the page. Without this, the page could not be scrolled any more.
  const observer = new MutationObserver(() => {
    if (!element.isConnected) remove();
  });
  observer.observe(document, { childList: true, subtree: true });
  // Changes inside of a shadow root are not seen from the document.
  observer.observe(element.getRootNode(), { childList: true, subtree: true });
  undo.push(() => observer.disconnect());

  return { element, remove };
}
