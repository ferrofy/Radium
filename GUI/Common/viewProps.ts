import type {
  Account,
  AgentJob,
  AgentProvider,
  InstructionItem,
  LaunchOptions,
  LaunchersMap,
  NavView,
  OutputVideo,
  ReferenceItem,
  ScriptItem,
  Skill,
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
  defaultLauncher: AgentProvider;
  scripts: ScriptItem[];
  instructions: InstructionItem[];
  skills: Skill[];
  references: ReferenceItem[];
  outputs: OutputVideo[];
  onRefreshAccount: () => Promise<void>;
  onRefreshScripts: () => Promise<void>;
  onRefreshInstructions: () => Promise<void>;
  onRefreshSkills: () => Promise<void>;
  onRefreshReferences: () => Promise<void>;
  onRefreshOutputs: () => Promise<void>;
  onAccountUpdated: (account: Account) => void;
  onAccountDeleted: (deletedId: string) => void;
  onAccountCreated: (account: Account) => void;
  onToggleTheme: () => void;
  onChangeDefaultLauncher: (launcher: AgentProvider) => Promise<void>;
  onNavigate: (view: NavView) => void;
  onOpenAntigravity: (prompt?: string, options?: LaunchOptions) => Promise<void>;
  onOpenChatGPT: (prompt?: string, options?: LaunchOptions) => Promise<void>;
  activeJobs: AgentJob[];
  onStartAnalyzeJob: (refId: string) => Promise<AgentJob | null>;
  onStartCreateVideoJob: (options?: LaunchOptions) => Promise<AgentJob | null>;
  onOpenJobOverlay: (jobId: string) => void;
}

export interface CreateAccountModalProps {
  open: boolean;
  defaultAvatars: string[];
  onClose: () => void;
  onCreated: (account: Account) => void;
}
