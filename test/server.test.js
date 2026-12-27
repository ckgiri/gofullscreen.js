import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fullscreenElement, fullscreenMode, isFullscreen, leaveFullscreen, onFullscreenChange } from 'gofullscreen';
import screenfull from 'gofullscreen/screenfull';

// The rest needs a browser: npm run test:browser
test('can be imported and asked on a server', async () => {
  assert.equal(fullscreenMode(), null);
  assert.equal(fullscreenElement(), null);
  assert.equal(isFullscreen(), false);
  onFullscreenChange(() => {})();
  await leaveFullscreen();
  assert.equal(screenfull.isEnabled, false);
  assert.equal(screenfull.isFullscreen, false);
  screenfull.on('change', () => {});
});
