import React, { useRef, useState, useCallback } from 'react';
import { getAdjacentPages, NavPageItem } from '../utils/pageNavigation';

export interface SwipeHintState {
  direction: 'next' | 'prev';
  target: NavPageItem;
  ready: boolean;
}

interface UseMobilePageSwipeOptions {
  currentTab: string;
  onNavigate: (tabId: string) => void;
  onPrefetchTab?: (tabId: string) => void;
  disabled?: boolean;
}

const SWIPE_LOCK_THRESHOLD_PX = 24;
const SWIPE_COMMIT_THRESHOLD_PX = 75;
const QUICK_FLICK_THRESHOLD_PX = 58;
const QUICK_FLICK_MAX_MS = 380;

function shouldIgnoreSwipeTarget(target: EventTarget | null, root: HTMLElement | null): boolean {
  if (!(target instanceof Element)) return false;

  if (
    target.closest(
      'input, textarea, select, option, canvas, [contenteditable="true"], [role="slider"], [role="dialog"], [aria-modal="true"], [data-no-swipe="true"]'
    )
  ) {
    return true;
  }

  let el: HTMLElement | null = target as HTMLElement;
  while (el && el !== root) {
    if (el.scrollWidth - el.clientWidth > 6) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return true;
      }
    }
    el = el.parentElement;
  }

  return false;
}

/**
 * Book-style mobile touch-swipe navigation across portal pages:
 * - Finger swiped LEFT (dx < 0) -> Next Page (पुढील पान)
 * - Finger swiped RIGHT (dx > 0) -> Previous Page (मागील पान)
 */
export function useMobilePageSwipe({
  currentTab,
  onNavigate,
  onPrefetchTab,
  disabled = false,
}: UseMobilePageSwipeOptions) {
  const [swipeHint, setSwipeHint] = useState<SwipeHintState | null>(null);

  const gestureRef = useRef<{
    active: boolean;
    cancelled: boolean;
    lockedHorizontal: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startTime: number;
    prefetchedId: string | null;
  }>({
    active: false,
    cancelled: false,
    lockedHorizontal: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTime: 0,
    prefetchedId: null,
  });

  const resetGesture = useCallback(() => {
    gestureRef.current.active = false;
    gestureRef.current.cancelled = false;
    gestureRef.current.lockedHorizontal = false;
    gestureRef.current.prefetchedId = null;
    setSwipeHint(null);
  }, []);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (disabled || e.touches.length !== 1) {
        resetGesture();
        return;
      }

      if (shouldIgnoreSwipeTarget(e.target, e.currentTarget)) {
        gestureRef.current.active = false;
        gestureRef.current.cancelled = true;
        return;
      }

      const touch = e.touches[0];
      gestureRef.current = {
        active: true,
        cancelled: false,
        lockedHorizontal: false,
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
        startTime: Date.now(),
        prefetchedId: null,
      };
    },
    [disabled, resetGesture]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const g = gestureRef.current;
      if (!g.active || g.cancelled || disabled) return;

      if (e.touches.length !== 1) {
        resetGesture();
        return;
      }

      const touch = e.touches[0];
      g.lastX = touch.clientX;
      g.lastY = touch.clientY;

      const dx = g.lastX - g.startX;
      const dy = g.lastY - g.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      // Yield early to normal vertical page scrolling
      if (!g.lockedHorizontal) {
        if (absDy > 14 && absDy > absDx * 0.85) {
          g.cancelled = true;
          setSwipeHint(null);
          return;
        }
        if (absDx >= SWIPE_LOCK_THRESHOLD_PX && absDx > absDy * 1.45) {
          g.lockedHorizontal = true;
        } else {
          return;
        }
      }

      // Book-page turn: finger LEFT (dx < 0) => NEXT page; finger RIGHT (dx > 0) => PREVIOUS page
      const direction: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
      const adjacent = getAdjacentPages(currentTab);
      const target = direction === 'next' ? adjacent.next : adjacent.prev;

      if (g.prefetchedId !== target.id) {
        g.prefetchedId = target.id;
        onPrefetchTab?.(target.id);
      }

      const ready = absDx >= SWIPE_COMMIT_THRESHOLD_PX;
      setSwipeHint((prev) => {
        if (prev && prev.direction === direction && prev.target.id === target.id && prev.ready === ready) {
          return prev;
        }
        return { direction, target, ready };
      });
    },
    [currentTab, disabled, onPrefetchTab, resetGesture]
  );

  const handleTouchEnd = useCallback(() => {
    const g = gestureRef.current;
    if (!g.active || g.cancelled || disabled) {
      resetGesture();
      return;
    }

    const dx = g.lastX - g.startX;
    const dy = g.lastY - g.startY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const elapsed = Date.now() - g.startTime;

    const isClearHorizontal = absDx > absDy * 1.45;
    const isCommittedSwipe =
      isClearHorizontal &&
      (absDx >= SWIPE_COMMIT_THRESHOLD_PX ||
        (elapsed <= QUICK_FLICK_MAX_MS && absDx >= QUICK_FLICK_THRESHOLD_PX));

    if (isCommittedSwipe) {
      const adjacent = getAdjacentPages(currentTab);
      const target = dx < 0 ? adjacent.next : adjacent.prev;
      resetGesture();
      onNavigate(target.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    resetGesture();
  }, [currentTab, disabled, onNavigate, resetGesture]);

  const handleTouchCancel = useCallback(() => {
    resetGesture();
  }, [resetGesture]);

  return {
    swipeHint,
    swipeHandlers: {
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: handleTouchCancel,
    },
  };
}
