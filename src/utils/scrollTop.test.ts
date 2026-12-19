import assert from 'node:assert/strict';
import test from 'node:test';
import {scrollElementAndWindowToTop} from './scrollTop';

test('scrollElementAndWindowToTop resets container, documentElement, body, and window scroll instantly', () => {
  const container = {scrollTop: 840};
  const docEl = {scrollTop: 1200};
  const body = {scrollTop: 600};
  const calls: Array<{top: number; left: number; behavior: ScrollBehavior}> = [];

  scrollElementAndWindowToTop(container, {
    scrollTo: (opts) => calls.push(opts),
    documentElement: docEl,
    body,
  });

  assert.equal(container.scrollTop, 0);
  assert.equal(docEl.scrollTop, 0);
  assert.equal(body.scrollTop, 0);
  assert.deepEqual(calls, [{top: 0, left: 0, behavior: 'auto'}]);
});

test('scrollElementAndWindowToTop handles null container gracefully', () => {
  const calls: Array<{top: number; left: number; behavior: ScrollBehavior}> = [];
  scrollElementAndWindowToTop(null, {
    scrollTo: (opts) => calls.push(opts),
    documentElement: null,
    body: null,
  });
  assert.deepEqual(calls, [{top: 0, left: 0, behavior: 'auto'}]);
});
