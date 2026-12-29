import {
  FileText,
  Film,
  Layers,
  LogOut,
  Pin,
  PlayCircle,
  Settings,
} from 'lucide-react';
import { getAvatarUrl } from '../Common/api';
import { APP_VERSION, NAV_ITEMS } from '../Common/constants';
import { Logo } from '../Common/Logo';
import type { Account, NavView } from '../Common/types';
import './sidebar.css';

export interface SidebarProps {
  activeView: NavView;
  account: Account;
  scriptCount: number;
  instructionCount: number;
  outputCount: number;
  onNavigate: (view: NavView) => void;
  onLogout: () => void;
}

const VIEW_ICONS: Record<NavView, typeof FileText> = {
  scripts: FileText,
  instructions: Pin,
  skills: Layers,
  references: Film,
  output: PlayCircle,
  settings: Settings,
};

export function Sidebar({
  activeView,
  account,
  scriptCount,
  instructionCount,
  outputCount,
  onNavigate,
  onLogout,
}: SidebarProps) {
  return (
    <aside className="rd-sidebar" aria-label="Workspace navigation">
      <div className="rd-sidebar-brand">
        <Logo size={24} />
        <span className="rd-sidebar-wordmark">Radium</span>
        <span className="rd-sidebar-version">v{APP_VERSION}</span>
      </div>

      <div className="rd-sidebar-account" title={account.path}>
        <img
          src={getAvatarUrl(account.avatar)}
          alt=""
          className="rd-sidebar-avatar"
        />
        <span className="rd-sidebar-account-name">{account.name}</span>
        <span
          className="rd-dot"
          style={{ background: account.accent }}
        />
      </div>

      <nav className="rd-nav">
        {NAV_ITEMS.map((item) => {
          const Icon = VIEW_ICONS[item.id];
          const isActive = activeView === item.id;
          const count =
            item.id === 'scripts'
              ? scriptCount
              : item.id === 'instructions'
                ? instructionCount
                : item.id === 'output'
                  ? outputCount
                  : null;
          return (
            <button
              key={item.id}
              type="button"
              className={`rd-nav-item ${isActive ? 'is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <span className="rd-nav-icon">
                <Icon size={16} strokeWidth={1.9} />
              </span>
              <span className="rd-nav-label">{item.label}</span>
              <span className="rd-nav-emoji" aria-hidden="true">
                {item.emoji}
              </span>
              {count !== null && count > 0 && (
                <span className="rd-nav-count">{count}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="rd-sidebar-spacer" />

      <div className="rd-sidebar-footer">
        <button
          type="button"
          className={`rd-foot-btn ${activeView === 'settings' ? 'is-active' : ''}`}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          onClick={() => onNavigate('settings')}
        >
          <Settings size={15} strokeWidth={1.9} />
          <span>Settings</span>
        </button>
        <button
          type="button"
          className="rd-foot-btn rd-foot-logout"
          onClick={onLogout}
          aria-label="Log out"
          title="Log out"
        >
          <LogOut size={15} strokeWidth={1.9} />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
