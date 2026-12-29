import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  footer,
  children,
}: DrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      const body = dialog.querySelector('.rd-drawer-body');
      const target = body?.querySelector<HTMLElement>(
        '[autofocus], input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled)'
      );
      if (target) {
        target.focus({ preventScroll: true });
      } else {
        dialog.focus({ preventScroll: true });
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      closedby="any"
      className="rd-drawer"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const outside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (e.target === ref.current && outside) {
          onClose();
        }
      }}
    >
      <div className="rd-drawer-header">
        <h2 id={titleId} className="rd-dialog-title">
          {title}
        </h2>
        <button
          type="button"
          className="rd-icon-btn"
          aria-label="Close panel"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>
      <div className="rd-drawer-body">{children}</div>
      {footer && <div className="rd-drawer-footer">{footer}</div>}
    </dialog>
  );
}
