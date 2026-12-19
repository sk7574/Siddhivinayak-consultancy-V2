import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCROLL_STOP_SHOW_DELAY_MS,
  evaluateScrollTransition,
  isEditableTextElement,
  isVirtualKeyboardHeightOpen,
  isVirtualKeyboardHeightRestored,
  shouldShowFloatingScheduleActions,
} from './floatingActionsVisibility';

test('evaluateScrollTransition hides on scroll down and requests 1s idle show timer', () => {
  const down = evaluateScrollTransition(100, 140, false);
  assert.equal(down.nextScrollHidden, true);
  assert.equal(down.nextAnchorY, 140);
  assert.equal(down.shouldScheduleShowTimer, true);
  assert.equal(down.shouldClearShowTimer, false);
  assert.equal(SCROLL_STOP_SHOW_DELAY_MS, 1000);
});

test('evaluateScrollTransition shows immediately on scroll up and clears idle timer', () => {
  const up = evaluateScrollTransition(240, 210, true);
  assert.equal(up.nextScrollHidden, false);
  assert.equal(up.nextAnchorY, 210);
  assert.equal(up.shouldScheduleShowTimer, false);
  assert.equal(up.shouldClearShowTimer, true);
});

test('evaluateScrollTransition keeps icons visible near top of page and ignores small jitter', () => {
  const nearTop = evaluateScrollTransition(25, 8, true);
  assert.equal(nearTop.nextScrollHidden, false);
  assert.equal(nearTop.shouldClearShowTimer, true);

  const jitter = evaluateScrollTransition(200, 203, false);
  assert.equal(jitter.nextScrollHidden, false);
  assert.equal(jitter.nextAnchorY, 200);
  assert.equal(jitter.shouldScheduleShowTimer, false);
});

test('isEditableTextElement identifies typing fields vs non-keyboard controls', () => {
  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'text'}), true);
  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'number'}), true);
  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'search'}), true);
  assert.equal(isEditableTextElement({tagName: 'TEXTAREA'}), true);
  assert.equal(isEditableTextElement({tagName: 'DIV', isContentEditable: true}), true);

  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'checkbox'}), false);
  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'radio'}), false);
  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'date'}), false);
  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'file'}), false);
  assert.equal(isEditableTextElement({tagName: 'INPUT', type: 'text', disabled: true}), false);
  assert.equal(isEditableTextElement({tagName: 'BUTTON'}), false);
  assert.equal(isEditableTextElement(null), false);
});

test('virtual keyboard height helpers detect open and restored viewport heights cleanly', () => {
  assert.equal(isVirtualKeyboardHeightOpen(800, 500), true);
  assert.equal(isVirtualKeyboardHeightOpen(800, 760), false);
  assert.equal(isVirtualKeyboardHeightRestored(800, 760), true);
  assert.equal(isVirtualKeyboardHeightRestored(800, 500), false);
});

test('shouldShowFloatingScheduleActions shows only when neither scrollHidden nor keyboardOpen', () => {
  assert.equal(shouldShowFloatingScheduleActions({scrollHidden: false, keyboardOpen: false}), true);
  assert.equal(shouldShowFloatingScheduleActions({scrollHidden: true, keyboardOpen: false}), false);
  assert.equal(shouldShowFloatingScheduleActions({scrollHidden: false, keyboardOpen: true}), false);
  assert.equal(shouldShowFloatingScheduleActions({scrollHidden: true, keyboardOpen: true}), false);
});
