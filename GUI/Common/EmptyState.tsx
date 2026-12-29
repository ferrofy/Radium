import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  actions,
}: EmptyStateProps) {
  return (
    <div className="rd-empty">
      <div className="rd-empty-icon">{icon}</div>
      <h3 className="rd-empty-title">{title}</h3>
      {description && <p className="rd-empty-desc">{description}</p>}
      {actions && <div className="rd-empty-actions">{actions}</div>}
    </div>
  );
}
