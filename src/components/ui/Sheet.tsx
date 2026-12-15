import { useEffect, useId, useRef, type ReactNode } from 'react';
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
}

/**
 * Open sheets, innermost last. Escape closes only the top one, so a confirm
 * dialog opened over another sheet doesn't close both, and body scrolling is
 * restored only when the last sheet closes.
 */
const stack: symbol[] = [];

/** Bottom sheet on phones, centred dialog on wider screens. Children unmount when closed, which resets form state. */
export function Sheet({ open, onClose, title, children, footer, layoutId }: SheetProps) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const token = Symbol('sheet');
    stack.push(token);
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === token) {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(token), 1);
      if (stack.length === 0) document.body.style.overflow = '';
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
      <div className="flex-1 overflow-y-auto px-5 pt-2 pb-5">{children}</div>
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
          <MorphFrame key="sheet" layoutId={layoutId} titleId={titleId} onClose={onClose}>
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
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="animate-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-lg border border-line bg-surface shadow-float sm:max-w-md sm:rounded-lg"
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
  children,
}: {
  layoutId: string;
  titleId: string;
  onClose: () => void;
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
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden border border-line bg-surface shadow-float sm:max-w-md"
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
