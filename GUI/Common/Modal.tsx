import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
  hideHeader?: boolean;
  className?: string;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  size = 'md',
  footer,
  hideHeader = false,
  className = '',
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      const body = dialog.querySelector('.rd-dialog-body');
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

  const sizeClass =
    size === 'sm'
      ? 'rd-dialog-sm'
      : size === 'lg'
        ? 'rd-dialog-lg'
        : size === 'xl'
          ? 'rd-dialog-xl'
          : '';

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={!hideHeader ? titleId : undefined}
      closedby="any"
      className={`rd-dialog ${sizeClass} ${className}`.trim()}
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
      {!hideHeader && (
        <div className="rd-dialog-header">
          <h2 id={titleId} className="rd-dialog-title">
            {title}
          </h2>
          <button
            type="button"
            className="rd-icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="rd-dialog-body">{children}</div>
      {footer && <div className="rd-dialog-footer">{footer}</div>}
    </dialog>
  );
}
