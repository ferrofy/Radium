import type {
  Account,
  AgentJob,
  AgentProvider,
  AppSettings,
  BootstrapState,
  CreateAccountInput,
  CreateInstructionInput,
  CreateScriptInput,
  CreateSkillInput,
  InstructionItem,
  LaunchAttachment,
  LaunchOptions,
  LaunchResult,
  LaunchersMap,
  OutputVideo,
  ReferenceItem,
  ScriptItem,
  Skill,
  ThemeMode,
  UpdateAccountInput,
  UpdateInstructionInput,
  UpdateScriptInput,
  UploadKind,
} from './types';

async function parseApiResponse<T>(response: Response, fallback: string): Promise<T> {
  let body: { data?: T; error?: string } | null = null;
  try {
    body = (await response.json()) as { data?: T; error?: string };
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new Error(body?.error || `${fallback} (${response.status})`);
  }

  return body?.data as T;
}

async function callApi<T>(method: string, payload?: unknown): Promise<T> {
  const response = await fetch(`/api/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
  return parseApiResponse<T>(response, 'Request failed');
}

async function callRest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  return parseApiResponse<T>(response, 'Request failed');
}

async function uploadRaw<T>(
  kind: UploadKind,
  file: File,
  accountId?: string,
  extraParams?: Record<string, string>,
  extraHeaders?: Record<string, string>
): Promise<T> {
  const params = new URLSearchParams({
    kind,
    name: file.name,
  });
  if (accountId) {
    params.set('accountId', accountId);
  }
  if (extraParams) {
    for (const [key, value] of Object.entries(extraParams)) {
      params.set(key, value);
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': file.type || 'application/octet-stream',
    'X-Kind': kind,
    'X-File-Name': encodeURIComponent(file.name),
  };
  if (accountId) {
    headers['X-Account-Id'] = accountId;
  }
  if (extraHeaders) {
    Object.assign(headers, extraHeaders);
  }

  const response = await fetch(`/api/upload?${params.toString()}`, {
    method: 'POST',
    headers,
    body: file,
  });
  return parseApiResponse<T>(response, 'Upload failed');
}

export const radiumApi = {
  getBootstrap: (): Promise<BootstrapState> => callApi<BootstrapState>('getBootstrap'),
  saveTheme: (theme: ThemeMode): Promise<AppSettings> =>
    callApi<AppSettings>('saveTheme', { theme }),
  saveDefaultLauncher: (launcher: AgentProvider): Promise<AppSettings> =>
    callApi<AppSettings>('saveDefaultLauncher', { launcher }),

  listAccounts: (): Promise<Account[]> => callApi<Account[]>('listAccounts'),
  createAccount: (input: CreateAccountInput): Promise<Account> =>
    callApi<Account>('createAccount', input),
  verifyAccountPassword: (
    accountId: string,
    password: string
  ): Promise<{ valid: boolean }> =>
    callApi<{ valid: boolean }>('verifyAccountPassword', { accountId, password }),
  updateAccount: (accountId: string, patch: UpdateAccountInput): Promise<Account> =>
    callApi<Account>('updateAccount', { accountId, ...patch }),
  setAccountPassword: (
    accountId: string,
    currentPassword: string | undefined,
    newPassword: string | null
  ): Promise<Account> =>
    callApi<Account>('setAccountPassword', {
      accountId,
      currentPassword,
      newPassword,
    }),
  duplicateAccount: (accountId: string, newName?: string): Promise<Account> =>
    callApi<Account>('duplicateAccount', { accountId, newName }),
  deleteAccount: (accountId: string): Promise<{ deletedId: string }> =>
    callApi<{ deletedId: string }>('deleteAccount', { accountId }),
  pickAccountAvatar: (accountId?: string): Promise<{ avatar: string | null }> =>
    callApi<{ avatar: string | null }>('pickAccountAvatar', { accountId }),
  uploadAccountAvatar: (
    file: File,
    accountId?: string
  ): Promise<{ avatar: string }> =>
    uploadRaw<{ avatar: string }>('avatar', file, accountId),

  listScripts: (accountId: string): Promise<ScriptItem[]> =>
    callApi<ScriptItem[]>('listScripts', { accountId }),
  readScript: (accountId: string, scriptId: string): Promise<ScriptItem> =>
    callApi<ScriptItem>('readScript', { accountId, scriptId }),
  createScript: (
    accountId: string,
    input: CreateScriptInput
  ): Promise<ScriptItem> =>
    callApi<ScriptItem>('createScript', { accountId, ...input }),
  updateScript: (
    accountId: string,
    scriptId: string,
    patch: UpdateScriptInput
  ): Promise<ScriptItem> =>
    callApi<ScriptItem>('updateScript', { accountId, scriptId, ...patch }),
  reorderScripts: (
    accountId: string,
    orderedIds: string[]
  ): Promise<ScriptItem[]> =>
    callApi<ScriptItem[]>('reorderScripts', { accountId, orderedIds }),
  linkScripts: (accountId: string, scriptIds: string[]): Promise<ScriptItem[]> =>
    callApi<ScriptItem[]>('linkScripts', { accountId, scriptIds }),
  unlinkScripts: (
    accountId: string,
    scriptIds: string[]
  ): Promise<ScriptItem[]> =>
    callApi<ScriptItem[]>('unlinkScripts', { accountId, scriptIds }),
  pickAndAddScripts: (accountId: string): Promise<ScriptItem[]> =>
    callApi<ScriptItem[]>('pickAndAddScripts', { accountId }),
  uploadScript: (accountId: string, file: File): Promise<ScriptItem> =>
    uploadRaw<ScriptItem>('script', file, accountId),
  deleteScript: (
    accountId: string,
    scriptId: string
  ): Promise<{ deletedId: string }> =>
    callApi<{ deletedId: string }>('deleteScript', { accountId, scriptId }),

  listInstructions: (accountId: string): Promise<InstructionItem[]> =>
    callRest<InstructionItem[]>(
      `/api/instructions?accountId=${encodeURIComponent(accountId)}`
    ),
  createInstruction: (
    accountId: string,
    input: CreateInstructionInput
  ): Promise<InstructionItem> =>
    callRest<InstructionItem>('/api/instructions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, ...input }),
    }),
  reorderInstructions: (
    accountId: string,
    orderedIds: string[]
  ): Promise<InstructionItem[]> =>
    callRest<InstructionItem[]>('/api/instructions/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, orderedIds }),
    }),
  updateInstruction: (
    accountId: string,
    instructionId: string,
    patch: UpdateInstructionInput
  ): Promise<InstructionItem> =>
    callRest<InstructionItem>(
      `/api/instructions/${encodeURIComponent(instructionId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId, ...patch }),
      }
    ),
  deleteInstruction: (
    accountId: string,
    instructionId: string
  ): Promise<{ deletedId: string }> =>
    callRest<{ deletedId: string }>(
      `/api/instructions/${encodeURIComponent(instructionId)}?accountId=${encodeURIComponent(accountId)}`,
      { method: 'DELETE' }
    ),

  listSkills: (accountId: string): Promise<Skill[]> =>
    callApi<Skill[]>('listSkills', { accountId }),
  readSkill: (
    accountId: string,
    skillId: string
  ): Promise<{ skill: Skill; content: string }> =>
    callApi<{ skill: Skill; content: string }>('readSkill', {
      accountId,
      skillId,
    }),
  createSkill: (accountId: string, input: CreateSkillInput): Promise<Skill> =>
    callApi<Skill>('createSkill', { accountId, ...input }),
  assignSkill: (
    accountId: string,
    skillId: string,
    assigned: boolean
  ): Promise<Skill[]> =>
    callApi<Skill[]>('assignSkill', { accountId, skillId, assigned }),
  pickAndImportSkills: (
    accountId: string,
    mode: 'files' | 'folder'
  ): Promise<Skill[]> =>
    callApi<Skill[]>('pickAndImportSkills', { accountId, mode }),
  uploadSkill: (accountId: string, file: File): Promise<Skill> =>
    uploadRaw<Skill>('skill', file, accountId),
  deleteSkill: (
    accountId: string,
    skillId: string
  ): Promise<{ deletedId: string }> =>
    callApi<{ deletedId: string }>('deleteSkill', { accountId, skillId }),

  listReferences: (accountId: string): Promise<ReferenceItem[]> =>
    callApi<ReferenceItem[]>('listReferences', { accountId }),
  readReferenceMd: (
    accountId: string,
    refId: string
  ): Promise<{ reference: ReferenceItem; content: string }> =>
    callApi<{ reference: ReferenceItem; content: string }>('readReferenceMd', {
      accountId,
      refId,
    }),
  saveReferenceMd: (
    accountId: string,
    refId: string,
    content: string
  ): Promise<{ reference: ReferenceItem; content: string }> =>
    callApi<{ reference: ReferenceItem; content: string }>('saveReferenceMd', {
      accountId,
      refId,
      content,
    }),
  addReferenceUrl: (
    accountId: string,
    name: string,
    url: string
  ): Promise<ReferenceItem> =>
    callApi<ReferenceItem>('addReferenceUrl', { accountId, name, url }),
  pickAndAddReferenceVideos: (accountId: string): Promise<ReferenceItem[]> =>
    callApi<ReferenceItem[]>('pickAndAddReferenceVideos', { accountId }),
  uploadReference: (accountId: string, file: File): Promise<ReferenceItem> =>
    uploadRaw<ReferenceItem>('reference', file, accountId),
  deleteReference: (
    accountId: string,
    refId: string
  ): Promise<{ deletedId: string }> =>
    callApi<{ deletedId: string }>('deleteReference', { accountId, refId }),
  buildReferenceAnalysisPrompt: (
    accountId: string,
    refId: string
  ): Promise<{ prompt: string }> =>
    callApi<{ prompt: string }>('buildReferenceAnalysisPrompt', {
      accountId,
      refId,
    }),

  listLaunchAttachments: (accountId: string): Promise<LaunchAttachment[]> =>
    callRest<LaunchAttachment[]>(
      `/api/launch-attachments?accountId=${encodeURIComponent(accountId)}`
    ),
  uploadLaunchAttachment: (
    accountId: string,
    file: File
  ): Promise<LaunchAttachment> =>
    uploadRaw<LaunchAttachment>('attachment', file, accountId),
  deleteLaunchAttachment: (
    accountId: string,
    attachmentId: string
  ): Promise<{ deletedId: string }> =>
    callRest<{ deletedId: string }>(
      `/api/launch-attachments/${encodeURIComponent(attachmentId)}?accountId=${encodeURIComponent(accountId)}`,
      { method: 'DELETE' }
    ),

  openAntigravity: (
    accountId?: string,
    prompt?: string,
    options?: LaunchOptions
  ): Promise<LaunchResult> =>
    callApi<LaunchResult>('openAntigravity', {
      accountId,
      prompt,
      ...(options ?? {}),
    }),
  openChatGPT: (
    accountId?: string,
    prompt?: string,
    options?: LaunchOptions
  ): Promise<LaunchResult> =>
    callApi<LaunchResult>('openChatGPT', {
      accountId,
      prompt,
      ...(options ?? {}),
    }),
  buildAccountPrompt: (
    accountId: string,
    focusScriptId?: string,
    options?: LaunchOptions
  ): Promise<{ prompt: string }> =>
    callApi<{ prompt: string }>('buildAccountPrompt', {
      accountId,
      focusScriptId,
      ...(options ?? {}),
    }),

  startAnalyzeJob: (accountId: string, refId: string): Promise<AgentJob> =>
    callApi<AgentJob>('startAnalyzeJob', { accountId, refId }),
  startCreateVideoJob: (
    accountId: string,
    options?: LaunchOptions
  ): Promise<AgentJob> =>
    callApi<AgentJob>('startCreateVideoJob', {
      accountId,
      ...(options ?? {}),
    }),
  getAgentJob: (jobId: string): Promise<AgentJob> =>
    callApi<AgentJob>('getAgentJob', { jobId }),
  listAgentJobs: (accountId?: string): Promise<AgentJob[]> =>
    callApi<AgentJob[]>('listAgentJobs', accountId ? { accountId } : {}),
  cancelAgentJob: (jobId: string): Promise<AgentJob> =>
    callApi<AgentJob>('cancelAgentJob', { jobId }),

  scanOutputs: (accountId: string): Promise<OutputVideo[]> =>
    callApi<OutputVideo[]>('scanOutputs', { accountId }),

  openFolder: (targetPath: string): Promise<void> =>
    callApi<void>('openFolder', { targetPath }),
  revealFile: (targetPath: string): Promise<void> =>
    callApi<void>('revealFile', { targetPath }),
  openExternal: (targetPathOrUrl: string): Promise<void> =>
    callApi<void>('openExternal', { targetPathOrUrl }),
  copyText: async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      await callApi<void>('copyText', { text });
    }
  },
  getLaunchers: (): Promise<LaunchersMap> => callApi<LaunchersMap>('getLaunchers'),

  sendHeartbeat: (): void => {
    void fetch('/api/heartbeat', { method: 'POST' }).catch(() => {});
  },
  sendBye: (): void => {
    if (typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon('/api/bye', '{}');
    } else {
      void fetch('/api/bye', { method: 'POST', keepalive: true }).catch(() => {});
    }
  },
};

export function getMediaUrl(absPath?: string | null): string {
  if (!absPath) return '';
  return `/media?path=${encodeURIComponent(absPath)}`;
}

export function getAvatarUrl(avatar?: string | null): string {
  if (!avatar) return '/avatars/avatar-01.png';
  if (/^avatar-\d+\.png$/i.test(avatar)) {
    return `/avatars/${avatar}`;
  }
  if (avatar.startsWith('/avatars/') || avatar.startsWith('http://') || avatar.startsWith('https://')) {
    return avatar;
  }
  return getMediaUrl(avatar);
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function formatRelativeDate(iso?: string): string {
  if (!iso) return '';
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return '';
  const diffSec = Math.round((Date.now() - time) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Action failed';
}
