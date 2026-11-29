"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Keyboard primitives for the manager's hand-rolled modals (drawer, AI
 * popover). Native <dialog> already traps Tab and restores focus, so the
 * dialogs that can use one do; the drawer and anchored popover cannot.
 */

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "object",
  "embed",
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter((el) => el.getClientRects().length > 0);
}

/**
 * Index of the next element when Tab (or Shift+Tab) leaves `activeIndex`.
 * Returns -1 for an empty list. Pure so the wrap rules are unit-testable.
 */
export function nextTabIndex(
  activeIndex: number,
  count: number,
  shift: boolean
): number {
  if (count <= 0) return -1;
  if (activeIndex < 0 || activeIndex >= count) {
    return shift ? count - 1 : 0;
  }
  return shift ? (activeIndex - 1 + count) % count : (activeIndex + 1) % count;
}

export function useModalFocus<T extends HTMLElement>({
  open,
  containerRef,
  initialFocusRef,
  returnFocusRef,
  onEscape,
}: {
  open: boolean;
  containerRef: RefObject<T | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Preferred focus target on close; falls back to whatever was active. */
  returnFocusRef?: RefObject<HTMLElement | null>;
  onEscape?: () => void;
}) {
  const escapeRef = useRef(onEscape);

  useEffect(() => {
    escapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!open) return;
    const container = containerRef.current;
    if (!container) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const returnTarget = returnFocusRef?.current ?? null;
    const initial =
      initialFocusRef?.current ??
      focusableWithin(container)[0] ??
      container;
    // Wait one frame so the dialog/drawer has been painted and laid out.
    const raf = requestAnimationFrame(() => initial.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        escapeRef.current?.();
        return;
      }
      if (event.key !== "Tab") return;

      const items = focusableWithin(container);
      if (items.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const active = document.activeElement as HTMLElement | null;
      const activeIndex = active ? items.indexOf(active) : -1;
      const targetIndex = nextTabIndex(activeIndex, items.length, event.shiftKey);
      const naturalIndex = event.shiftKey ? activeIndex - 1 : activeIndex + 1;

      if (targetIndex !== naturalIndex) {
        event.preventDefault();
        items[targetIndex]?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown, true);
      const target =
        returnTarget && returnTarget.isConnected
          ? returnTarget
          : previouslyFocused;
      if (target && target.isConnected) target.focus();
    };
  }, [open, containerRef, initialFocusRef, returnFocusRef]);
}
