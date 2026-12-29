import type {
  Account,
  LaunchersMap,
  OutputVideo,
  ReferenceItem,
  ScriptItem,
  Skill,
  StyleEntity,
  ThemeMode,
} from './types';

export interface LoginViewProps {
  accounts: Account[];
  defaultAvatars: string[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLoggedIn: (account: Account) => void;
  onAccountCreated: (account: Account) => void;
}

export interface AccountViewProps {
  account: Account;
  theme: ThemeMode;
  launchers: LaunchersMap;
  scripts: ScriptItem[];
  skills: Skill[];
  references: ReferenceItem[];
  entities: StyleEntity[];
  outputs: OutputVideo[];
  onRefreshAccount: () => Promise<void>;
  onRefreshScripts: () => Promise<void>;
  onRefreshSkills: () => Promise<void>;
  onRefreshReferences: () => Promise<void>;
  onRefreshEntities: () => Promise<void>;
  onRefreshOutputs: () => Promise<void>;
  onAccountUpdated: (account: Account) => void;
  onAccountDeleted: (deletedId: string) => void;
  onAccountCreated: (account: Account) => void;
  onToggleTheme: () => void;
  onOpenAntigravity: (prompt?: string) => Promise<void>;
  onOpenCodex: (prompt?: string) => Promise<void>;
}

export interface CreateAccountModalProps {
  open: boolean;
  defaultAvatars: string[];
  onClose: () => void;
  onCreated: (account: Account) => void;
}
