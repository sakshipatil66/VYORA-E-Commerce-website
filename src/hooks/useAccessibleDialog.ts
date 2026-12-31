import { RefObject, useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'object',
  'embed',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

interface ActiveDialogEntry {
  id: number;
  container: HTMLElement;
  previousFocus: HTMLElement | null;
}

interface BackgroundLockState {
  count: number;
  wasInert: boolean;
  previousAriaHidden: string | null;
}

const activeDialogStack: ActiveDialogEntry[] = [];
const lockedElements = new WeakMap<HTMLElement, BackgroundLockState>();

let nextDialogId = 1;
let scrollLockCount = 0;
let previousBodyOverflow = '';
let previousBodyPaddingRight = '';

function isToastLiveRegion(el: HTMLElement): boolean {
  return (
    el.getAttribute('role') === 'status' &&
    el.getAttribute('aria-live') === 'polite' &&
    el.getAttribute('aria-atomic') === 'false'
  );
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest('[hidden], [inert]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => el.tabIndex >= 0 && isElementVisible(el));
}

function lockBackgroundForDialog(container: HTMLElement): HTMLElement[] {
  const touched: HTMLElement[] = [];
  let current: HTMLElement | null = container;

  while (current && current !== document.body) {
    const parent: HTMLElement | null = current.parentElement;
    if (!parent) break;

    for (const child of Array.from(parent.children)) {
      if (child === current || !(child instanceof HTMLElement)) continue;
      if (child.tagName === 'SCRIPT' || child.tagName === 'STYLE') continue;
      if (isToastLiveRegion(child)) continue;

      const existing = lockedElements.get(child);
      if (existing) {
        existing.count += 1;
      } else {
        lockedElements.set(child, {
          count: 1,
          wasInert: Boolean(child.inert),
          previousAriaHidden: child.getAttribute('aria-hidden')
        });
        child.inert = true;
        child.setAttribute('aria-hidden', 'true');
      }
      touched.push(child);
    }

    current = parent;
  }

  return touched;
}

function unlockBackgroundElements(elements: HTMLElement[]): void {
  for (const el of elements) {
    const state = lockedElements.get(el);
    if (!state) continue;
    state.count -= 1;
    if (state.count <= 0) {
      el.inert = state.wasInert;
      if (state.previousAriaHidden === null) {
        el.removeAttribute('aria-hidden');
      } else {
        el.setAttribute('aria-hidden', state.previousAriaHidden);
      }
      lockedElements.delete(el);
    }
  }
}

function lockBodyScroll(): void {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    previousBodyPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      const computedPaddingRight =
        Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;
    }
  }
  scrollLockCount += 1;
}

function unlockBodyScroll(): void {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    document.body.style.paddingRight = previousBodyPaddingRight;
  }
}

export interface UseAccessibleDialogOptions {
  isOpen: boolean;
  containerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  disableEscape?: boolean;
}

/**
 * Provides Escape dismissal, Tab/Shift+Tab focus trapping, ref-counted
 * background inert/aria-hidden locking, body scroll locking with scrollbar
 * compensation, and safe focus restoration for accessible dialogs/drawers.
 */
export function useAccessibleDialog({
  isOpen,
  containerRef,
  onClose,
  initialFocusRef,
  disableEscape = false
}: UseAccessibleDialogOptions): void {
  const onCloseRef = useRef(onClose);
  const disableEscapeRef = useRef(disableEscape);
  const initialFocusRefRef = useRef(initialFocusRef);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    disableEscapeRef.current = disableEscape;
  }, [disableEscape]);

  useEffect(() => {
    initialFocusRefRef.current = initialFocusRef;
  }, [initialFocusRef]);

  useEffect(() => {
    if (!isOpen) return;

    const container = containerRef.current;
    if (!container) return;

    const id = nextDialogId++;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const entry: ActiveDialogEntry = { id, container, previousFocus };
    activeDialogStack.push(entry);

    const lockedSiblings = lockBackgroundForDialog(container);
    lockBodyScroll();

    const rafId = window.requestAnimationFrame(() => {
      const top = activeDialogStack[activeDialogStack.length - 1];
      if (!top || top.id !== id) return;

      const requestedTarget = initialFocusRefRef.current?.current;
      if (requestedTarget && requestedTarget.isConnected && isElementVisible(requestedTarget)) {
        requestedTarget.focus({ preventScroll: true });
        return;
      }

      if (!container.contains(document.activeElement)) {
        container.focus({ preventScroll: true });
      }
    });

    const isTopDialog = () => activeDialogStack[activeDialogStack.length - 1]?.id === id;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopDialog()) return;

      if (event.key === 'Escape') {
        if (!disableEscapeRef.current) {
          event.preventDefault();
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = getFocusableElements(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || !container.contains(active) || active === container || active === first) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else {
        if (!active || !container.contains(active) || active === last) {
          event.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!isTopDialog()) return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (container.contains(target)) return;

      const focusable = getFocusableElements(container);
      if (focusable.length > 0) {
        focusable[0].focus({ preventScroll: true });
      } else {
        container.focus({ preventScroll: true });
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', handleFocusIn, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', handleFocusIn, true);

      const idx = activeDialogStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        activeDialogStack.splice(idx, 1);
      }

      unlockBackgroundElements(lockedSiblings);
      unlockBodyScroll();

      const hasNewerTop = activeDialogStack.length > 0;
      const currentTop = hasNewerTop ? activeDialogStack[activeDialogStack.length - 1] : null;
      const canRestore =
        previousFocus &&
        previousFocus.isConnected &&
        !previousFocus.closest('[inert]') &&
        (!currentTop || currentTop.container.contains(previousFocus));

      if (canRestore) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [isOpen, containerRef]);
}
