import type { ReactNode } from 'react';
import { Sheet } from './Sheet';
import { btn } from './styles';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  /** For a helpful next step rather than a destructive one: not red. */
  safe?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmation step for destructive actions (delete expense / group / member). */
export function ConfirmDialog({ open, title, message, confirmLabel = 'Delete', safe = false, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={`${btn.secondary} h-12`} onClick={onCancel} autoFocus>
            Cancel
          </button>
          <button type="button" className={safe ? btn.primary : btn.danger} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      <div className="text-muted">{message}</div>
    </Sheet>
  );
}
