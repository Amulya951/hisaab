import type { ReactNode } from 'react';
import { Sheet } from './Sheet';
import { btn } from './styles';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmation step for destructive actions (delete expense / group / member). */
export function ConfirmDialog({ open, title, message, confirmLabel = 'Delete', onConfirm, onCancel }: ConfirmDialogProps) {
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
          <button type="button" className={btn.danger} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      <div className="text-muted">{message}</div>
    </Sheet>
  );
}
