import React, {useEffect, useRef, useState} from 'react';
import {Eye, RotateCcw} from 'lucide-react';
import {
  SCROLL_STOP_SHOW_DELAY_MS,
  evaluateScrollTransition,
  isEditableTextElement,
  isVirtualKeyboardHeightOpen,
  isVirtualKeyboardHeightRestored,
  shouldShowFloatingScheduleActions,
} from '../../utils/floatingActionsVisibility';

interface FloatingScheduleActionsProps {
  onClearAll: () => void;
  onPreview: () => void;
}

export const FloatingScheduleActions: React.FC<FloatingScheduleActionsProps> = ({
  onClearAll,
  onPreview,
}) => {
  const [scrollHidden, setScrollHidden] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const lastAnchorYRef = useRef(0);
  const scrollHiddenRef = useRef(false);
  const showTimerRef = useRef<number | null>(null);
  const baselineHeightRef = useRef(0);
  const baselineWidthRef = useRef(0);
  const sawViewportShrinkRef = useRef(false);

  useEffect(() => {
    scrollHiddenRef.current = scrollHidden;
  }, [scrollHidden]);

  useEffect(() => {
    const readScrollY = () =>
      Math.max(
        0,
        window.scrollY ||
          window.pageYOffset ||
          document.documentElement.scrollTop ||
          document.body.scrollTop ||
          0
      );

    lastAnchorYRef.current = readScrollY();

    const clearShowTimer = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };

    const scheduleShowTimer = () => {
      clearShowTimer();
      showTimerRef.current = window.setTimeout(() => {
        showTimerRef.current = null;
        scrollHiddenRef.current = false;
        setScrollHidden(false);
      }, SCROLL_STOP_SHOW_DELAY_MS);
    };

    const handleScroll = () => {
      const currentY = readScrollY();
      const transition = evaluateScrollTransition(
        lastAnchorYRef.current,
        currentY,
        scrollHiddenRef.current
      );

      lastAnchorYRef.current = transition.nextAnchorY;
      if (transition.nextScrollHidden !== scrollHiddenRef.current) {
        scrollHiddenRef.current = transition.nextScrollHidden;
        setScrollHidden(transition.nextScrollHidden);
      }

      if (transition.shouldClearShowTimer) {
        clearShowTimer();
      } else if (transition.shouldScheduleShowTimer) {
        scheduleShowTimer();
      }
    };

    const vv = window.visualViewport;
    baselineHeightRef.current = vv?.height ?? window.innerHeight;
    baselineWidthRef.current = vv?.width ?? window.innerWidth;

    const handleViewportResize = () => {
      const currentHeight = vv?.height ?? window.innerHeight;
      const currentWidth = vv?.width ?? window.innerWidth;

      // Orientation change or window width resize resets baseline height cleanly
      if (Math.abs(currentWidth - baselineWidthRef.current) > 40) {
        baselineWidthRef.current = currentWidth;
        baselineHeightRef.current = currentHeight;
        sawViewportShrinkRef.current = false;
        setKeyboardOpen(isEditableTextElement(document.activeElement as HTMLElement | null));
        return;
      }

      if (currentHeight > baselineHeightRef.current) {
        baselineHeightRef.current = currentHeight;
      }

      if (isVirtualKeyboardHeightOpen(baselineHeightRef.current, currentHeight)) {
        sawViewportShrinkRef.current = true;
        setKeyboardOpen(true);
      } else if (
        sawViewportShrinkRef.current &&
        isVirtualKeyboardHeightRestored(baselineHeightRef.current, currentHeight)
      ) {
        sawViewportShrinkRef.current = false;
        setKeyboardOpen(false);
        clearShowTimer();
        scrollHiddenRef.current = false;
        setScrollHidden(false);
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (isEditableTextElement(target)) {
        setKeyboardOpen(true);
      }
    };

    const handleFocusOut = () => {
      window.requestAnimationFrame(() => {
        const active = document.activeElement as HTMLElement | null;
        if (isEditableTextElement(active)) {
          setKeyboardOpen(true);
          return;
        }
        const currentHeight = vv?.height ?? window.innerHeight;
        const viewportStillShrunk =
          sawViewportShrinkRef.current &&
          isVirtualKeyboardHeightOpen(baselineHeightRef.current, currentHeight);
        setKeyboardOpen(viewportStillShrunk);
        if (!viewportStillShrunk) {
          clearShowTimer();
          scrollHiddenRef.current = false;
          setScrollHidden(false);
        }
      });
    };

    window.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('focusout', handleFocusOut);
    if (vv) {
      vv.addEventListener('resize', handleViewportResize);
    } else {
      window.addEventListener('resize', handleViewportResize);
    }

    return () => {
      clearShowTimer();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
      if (vv) {
        vv.removeEventListener('resize', handleViewportResize);
      } else {
        window.removeEventListener('resize', handleViewportResize);
      }
    };
  }, []);

  const isVisible = shouldShowFloatingScheduleActions({scrollHidden, keyboardOpen});

  return (
    <div
      data-testid="schedule-floating-actions"
      data-visible={isVisible ? 'true' : 'false'}
      aria-hidden={!isVisible}
      className={`fixed right-[max(1rem,var(--safe-right))] bottom-[calc(80px+var(--safe-bottom))] md:right-[max(1.5rem,var(--safe-right))] md:bottom-[calc(1.5rem+var(--safe-bottom))] z-40 flex flex-col items-center gap-3 transition-[transform,opacity] duration-[250ms] ease-out motion-reduce:transition-none ${
        isVisible
          ? 'translate-y-0 scale-100 opacity-100 pointer-events-auto'
          : 'translate-y-4 scale-95 opacity-0 pointer-events-none'
      }`}
    >
      <button
        type="button"
        data-testid="new-schedule-clear-all-button"
        aria-label="New Schedule / Clear All"
        title="New Schedule / Clear All"
        tabIndex={isVisible ? 0 : -1}
        onClick={onClearAll}
        className="flex h-12 w-12 items-center justify-center rounded-full border border-[#5C0A1E]/35 bg-[#FFF8EC] text-[#5C0A1E] shadow-lg shadow-[#2B2118]/15 transition-colors hover:bg-[#5C0A1E] hover:text-[#FFF8EC] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
      >
        <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
      </button>

      <button
        type="button"
        data-testid="preview-a4-button"
        aria-label="Preview A4 Schedule"
        title="Preview A4 Schedule"
        tabIndex={isVisible ? 0 : -1}
        onClick={onPreview}
        className="flex h-14 w-14 items-center justify-center rounded-full border border-[#C9A227]/60 bg-[#5C0A1E] text-[#FFF8EC] shadow-xl shadow-[#2B2118]/25 transition-colors hover:bg-[#5C0A1E]/90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
      >
        <Eye className="h-6 w-6 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );
};
