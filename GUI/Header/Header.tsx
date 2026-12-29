import { VIEW_TITLES } from '../Common/constants';
import type { NavView } from '../Common/types';
import './header.css';

export interface HeaderProps {
  activeView: NavView;
}

export function Header({ activeView }: HeaderProps) {
  return (
    <header className="rd-header">
      <h1 className="rd-header-title">{VIEW_TITLES[activeView]}</h1>
    </header>
  );
}
