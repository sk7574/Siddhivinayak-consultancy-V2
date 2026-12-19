export const SCROLL_DIRECTION_THRESHOLD_PX = 6;
export const SCROLL_TOP_VISIBLE_THRESHOLD_PX = 12;
export const SCROLL_STOP_SHOW_DELAY_MS = 1000;
export const KEYBOARD_HEIGHT_DROP_THRESHOLD_PX = 120;
export const KEYBOARD_HEIGHT_RESTORE_THRESHOLD_PX = 80;

export interface ScrollTransitionResult {
  nextScrollHidden: boolean;
  nextAnchorY: number;
  shouldScheduleShowTimer: boolean;
  shouldClearShowTimer: boolean;
}

/**
 * Pure scroll-direction state transition for floating action icons.
 * - Scrolling down past threshold hides icons and starts/resets the 1s idle timer.
 * - Scrolling up past threshold (or reaching top) immediately shows icons and clears timer.
 * - Micro-jitter below threshold preserves current visibility without resetting anchor.
 */
export function evaluateScrollTransition(
  prevAnchorY: number,
  rawScrollY: number,
  currentlyScrollHidden: boolean
): ScrollTransitionResult {
  const currentY = Math.max(0, Number.isFinite(rawScrollY) ? rawScrollY : 0);
  const anchorY = Math.max(0, Number.isFinite(prevAnchorY) ? prevAnchorY : 0);

  if (currentY <= SCROLL_TOP_VISIBLE_THRESHOLD_PX) {
    return {
      nextScrollHidden: false,
      nextAnchorY: currentY,
      shouldScheduleShowTimer: false,
      shouldClearShowTimer: currentlyScrollHidden,
    };
  }

  const delta = currentY - anchorY;

  if (delta >= SCROLL_DIRECTION_THRESHOLD_PX) {
    return {
      nextScrollHidden: true,
      nextAnchorY: currentY,
      shouldScheduleShowTimer: true,
      shouldClearShowTimer: false,
    };
  }

  if (delta <= -SCROLL_DIRECTION_THRESHOLD_PX) {
    return {
      nextScrollHidden: false,
      nextAnchorY: currentY,
      shouldScheduleShowTimer: false,
      shouldClearShowTimer: true,
    };
  }

  return {
    nextScrollHidden: currentlyScrollHidden,
    nextAnchorY: anchorY,
    shouldScheduleShowTimer: currentlyScrollHidden,
    shouldClearShowTimer: false,
  };
}

export interface EditableElementLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
}

const NON_TYPING_INPUT_TYPES = new Set([
  'button',
  'submit',
  'reset',
  'checkbox',
  'radio',
  'file',
  'image',
  'range',
  'color',
  'hidden',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
]);

/**
 * Returns true when focus is inside a text/number input field that opens an on-screen keyboard.
 */
export function isEditableTextElement(el: EditableElementLike | null | undefined): boolean {
  if (!el) return false;
  if (el.disabled || el.readOnly) return false;
  if (el.isContentEditable) return true;

  const tag = (el.tagName ?? '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag !== 'INPUT') return false;

  const inputType = (el.type ?? 'text').toLowerCase();
  return !NON_TYPING_INPUT_TYPES.has(inputType);
}

export function isVirtualKeyboardHeightOpen(
  baselineHeight: number,
  currentVisualHeight: number
): boolean {
  if (!Number.isFinite(baselineHeight) || !Number.isFinite(currentVisualHeight)) {
    return false;
  }
  return baselineHeight - currentVisualHeight > KEYBOARD_HEIGHT_DROP_THRESHOLD_PX;
}

export function isVirtualKeyboardHeightRestored(
  baselineHeight: number,
  currentVisualHeight: number
): boolean {
  if (!Number.isFinite(baselineHeight) || !Number.isFinite(currentVisualHeight)) {
    return true;
  }
  return baselineHeight - currentVisualHeight <= KEYBOARD_HEIGHT_RESTORE_THRESHOLD_PX;
}

export function shouldShowFloatingScheduleActions(state: {
  scrollHidden: boolean;
  keyboardOpen: boolean;
}): boolean {
  return !state.scrollHidden && !state.keyboardOpen;
}
