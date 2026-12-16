import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m, useIsPresent, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { DUR, EASE_OUT } from '../../motion/tokens';
import { useMediaQuery } from '../../utils/useMediaQuery';
import { btn } from './styles';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Sticky footer, usually the primary action button. */
  footer?: ReactNode;
  /**
   * Morph from (and back into) the button with the same motion layoutId, instead of sliding up.
   * Used by "Add expense" only; every other sheet slides in as before.
   */
  layoutId?: string;
  /**
   * For sheets of plain text with nothing to tab to (e.g. Privacy & Terms):
   * names the scrolling body and makes it focusable, so it can be scrolled
   * with the keyboard.
   */
  readingLabel?: string;
}

/**
 * Open sheets, innermost last. Escape closes only the top one, so a confirm
 * dialog opened over another sheet doesn't close both, and body scrolling is
 * restored only when the last sheet closes.
 */
const stack: symbol[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keyboard-reachable elements inside `root`, in tab order (hidden ones skipped). */
function focusables(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
}

/** Tab and Shift+Tab go round the sheet's own controls instead of escaping to the page behind. */
function trapTab(e: KeyboardEvent, root: HTMLElement) {
  const items = focusables(root);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    e.preventDefault();
    return;
  }
  const active = document.activeElement;
  const inside = active instanceof Node && root.contains(active);
  if (e.shiftKey && (!inside || active === first || active === root)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (!inside || active === last)) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * The latest focus move: the element focus went to and the one it came from. A field with
 * autoFocus (the amount, a confirm's Cancel) takes focus while its sheet is being added to the
 * page, before the sheet's effect runs; by then the opener is only known from here.
 */
let lastMove: { to: EventTarget | null; from: EventTarget | null } = { to: null, from: null };
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', (e) => (lastMove = { to: e.target, from: e.relatedTarget }), true);
}

/** The element that had focus just before the sheet opened. */
function openerOf(dialog: HTMLElement | null): HTMLElement | null {
  const active = document.activeElement;
  if (dialog && active && dialog.contains(active)) {
    const { to, from } = lastMove;
    return to === active && from instanceof HTMLElement && !dialog.contains(from) ? from : null;
  }
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * Puts focus back on what opened the sheet, so keyboard and screen-reader users carry on where
 * they were. Focus left inside the closing sheet counts as nowhere (Add expense keeps its sheet
 * on the page while it shrinks back into the button). Retries briefly, but never takes focus
 * from something the person has moved to since.
 */
function restoreFocus(el: HTMLElement | null, closing: HTMLElement | null) {
  if (!el) return;
  const attempt = () => {
    const a = document.activeElement;
    const nowhere = a === null || a === document.body || (closing?.contains(a) ?? false);
    if (el.isConnected && nowhere) el.focus({ preventScroll: true });
  };
  attempt();
  requestAnimationFrame(attempt);
  setTimeout(attempt, 450);
}

/** Bottom sheet on phones, centred dialog on wider screens. Children unmount when closed, which resets form state. */
export function Sheet({ open, onClose, title, children, footer, layoutId, readingLabel }: SheetProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const token = Symbol('sheet');
    stack.push(token);
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current;
    const opener = openerOf(dialog);

    // Focus goes into the sheet: a field with autoFocus keeps it; otherwise the sheet itself takes
    // it, so a screen reader announces its title and the next Tab reaches its first control.
    const raf = requestAnimationFrame(() => {
      const d = dialogRef.current;
      if (d && !d.contains(document.activeElement)) d.focus({ preventScroll: true });
    });

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== token) return; // only the top sheet listens
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'Tab' && dialogRef.current) {
        trapTab(e, dialogRef.current);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(token), 1);
      if (stack.length === 0) document.body.style.overflow = '';
      restoreFocus(opener, dialog);
    };
  }, [open]);

  const inner = (
    <>
      {/* Drag-handle look on phones (visual only) */}
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />
      <div className="flex items-center justify-between gap-2 px-5 pt-2 pb-1 sm:pt-4">
        <h2 id={titleId} className="font-display text-lg font-medium">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className={btn.icon}>
          <X className="size-5" />
        </button>
      </div>
      <div
        className="flex-1 overflow-y-auto px-5 pt-2 pb-5"
        {...(readingLabel ? { tabIndex: 0, role: 'region', 'aria-label': readingLabel } : {})}
      >
        {children}
      </div>
      {footer && (
        <div className="border-t border-line px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>
      )}
    </>
  );

  if (layoutId) {
    // Always rendered, so the closing morph can play before the contents unmount.
    return createPortal(
      <AnimatePresence>
        {open && (
          <MorphFrame key="sheet" layoutId={layoutId} titleId={titleId} onClose={onClose} dialogRef={dialogRef}>
            {inner}
          </MorphFrame>
        )}
      </AnimatePresence>,
      document.body,
    );
  }

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="animate-fade absolute inset-0 bg-scrim backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="animate-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-lg border border-line bg-surface shadow-float outline-none sm:max-w-md sm:rounded-lg"
      >
        {inner}
      </div>
    </div>,
    document.body,
  );
}

/**
 * The sheet as the second half of a shared-element morph: motion animates its
 * box from the button's (transform only, 400ms), the contents fade in once
 * it has mostly grown, and on close it shrinks and cross-fades back into the button. Typing
 * works from the first frame (the amount field is already focused). While
 * closing it ignores taps, so nothing under it is blocked.
 */
function MorphFrame({
  layoutId,
  titleId,
  onClose,
  dialogRef,
  children,
}: {
  layoutId: string;
  titleId: string;
  onClose: () => void;
  dialogRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const present = useIsPresent();
  const reduce = useReducedMotion() ?? false;
  const wide = useMediaQuery('(min-width: 40rem)'); // Tailwind `sm`: centred dialog
  const instant = { duration: 0 };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      style={present ? undefined : { pointerEvents: 'none' }}
    >
      <m.div
        className="absolute inset-0 bg-scrim backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={reduce ? instant : { duration: DUR.base }}
      />
      <m.div
        // Reduced motion: no shared layout at all, so the first frame is already the full sheet.
        layoutId={reduce ? undefined : layoutId}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden border border-line bg-surface shadow-float outline-none sm:max-w-md"
        // Radius in style (not a class) so motion keeps the corners round while the box scales.
        style={{ borderRadius: wide ? 16 : '16px 16px 0 0' }}
        transition={{ layout: reduce ? instant : { duration: DUR.morph, ease: EASE_OUT } }}
      >
        <m.div
          className="flex min-h-0 flex-1 flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: reduce ? instant : { delay: 0.12, duration: DUR.base } }}
          // No exit fade: the contents stay as the sheet shrinks and cross-fades into the button
        >
          {children}
        </m.div>
      </m.div>
    </div>
  );
}
