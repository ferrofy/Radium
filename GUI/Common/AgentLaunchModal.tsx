import type { ReactNode } from 'react';
import { Sparkles, Terminal } from 'lucide-react';
import { Modal } from './Modal';
import './agent-launch-modal.css';

export type AgentProvider = 'codex' | 'antigravity';

export interface AgentLaunchModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  busy?: boolean;
  topSlot?: ReactNode;
  onSelect: (agent: AgentProvider) => void | Promise<void>;
}

export function AgentLaunchModal({
  open,
  onClose,
  title,
  busy = false,
  topSlot,
  onSelect,
}: AgentLaunchModalProps) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={title}
      size="sm"
      className="rd-agent-modal"
    >
      <div className="rd-agent-modal-content">
        {topSlot}
        <div className="rd-agent-grid">
          <button
            type="button"
            className="rd-agent-btn"
            disabled={busy}
            onClick={() => void onSelect('codex')}
          >
            <span className="rd-agent-btn-icon" aria-hidden="true">
              <Terminal size={20} strokeWidth={2} />
            </span>
            <span className="rd-agent-btn-label">Codex</span>
          </button>
          <button
            type="button"
            className="rd-agent-btn"
            disabled={busy}
            onClick={() => void onSelect('antigravity')}
          >
            <span className="rd-agent-btn-icon" aria-hidden="true">
              <Sparkles size={20} strokeWidth={2} />
            </span>
            <span className="rd-agent-btn-label">Antigravity</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
