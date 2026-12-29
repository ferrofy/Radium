import { VIEW_EMOJIS, VIEW_TITLES } from '../Common/constants';
import type { NavView } from '../Common/types';
import './header.css';

export interface HeaderProps {
  activeView: NavView;
}

export function Header({ activeView }: HeaderProps) {
  return (
    <header className="rd-header">
      <div className="rd-header-lead">
        <span className="rd-header-emoji" aria-hidden="true">
          {VIEW_EMOJIS[activeView]}
        </span>
        <h1 className="rd-header-title">{VIEW_TITLES[activeView]}</h1>
      </div>
    </header>
  );
}
