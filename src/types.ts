export type AccentColorKey =
  | 'iris'
  | 'rose'
  | 'sage'
  | 'amber'
  | 'sky'
  | 'plum'
  | 'coral'
  | 'slate';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ScheduledTask {
  title: string;
  timeText: string;
  frequency?: string;
}

export interface ExtensionSyncEntry {
  hash: string;
  sentAt: number;
  confirmed: boolean;
}

export interface SkillScanResult {
  ok: boolean;
  added: number;
  updated: number;
  unchanged: number;
  error?: string;
}

export interface ConnectorScript {
  path: string;
  content: string;
}

export interface SkippedConnectorFile {
  file: string;
  reason: string;
}

export interface ConnectorScanResult {
  ok: boolean;
  added: number;
  updated: number;
  unchanged: number;
  skippedFiles: SkippedConnectorFile[];
  error?: string;
}

export interface SyncToAllAccountsResult {
  ok: boolean;
  upToDate: boolean;
  sentAccounts: number;
  failedAccounts: Array<{
    accountId: string;
    accountName: string;
    error: string;
  }>;
  error?: string;
}

export interface SharedExtension {
  id: string;
  kind: 'skill' | 'mcp' | 'connector';
  name: string;
  description: string;
  mcpUrl?: string;
  mcpTransport?: 'streamable-http' | 'sse' | 'stdio';
  mcpAuth?: 'oauth' | 'api-key' | 'none';
  mcpCommand?: string;
  skillContent?: string;
  connectorContent?: string;
  connectorScripts?: ConnectorScript[];
  source?: 'folder' | 'audit';
  contentHash?: string;
  extraFiles?: string[];
  syncState: Record<string, ExtensionSyncEntry>;
  installedAccountIds: string[];
  sourceAccountId?: string;
  createdAt: number;
  updatedAt: number;
}

export type SharedExtensionDraft = Omit<
  SharedExtension,
  'id' | 'createdAt' | 'updatedAt' | 'syncState'
> & {
  syncState?: Record<string, ExtensionSyncEntry>;
};

export interface Account {
  id: string;
  name: string;
  url: string;
  color: AccentColorKey;
  avatarText: string;
  avatarUrl?: string;
  accentHexLight?: string;
  accentHexDark?: string;
  customAccent?: boolean;
  scheduledTasks?: ScheduledTask[];
  customName?: boolean;
  customAvatar?: boolean;
  note: string;
  pinned: boolean;
  proxyUrl: string;
  zoomFactor: number;
  muted: boolean;
  cooldownUntil?: number | null;
  cooldownLabel?: string;
  createdAt: number;
}

export type AccountDraft = Omit<Account, 'id' | 'createdAt'>;

export interface AccountTab {
  id: string;
  title: string;
  url: string;
  loading: boolean;
}

export interface AccountRuntimeState {
  status: 'sleeping' | 'loading' | 'active' | 'error';
  currentUrl: string;
  pageTitle: string;
  canGoBack: boolean;
  canGoForward: boolean;
  hasUnread: boolean;
  lastActiveAt: number;
  tabs: AccountTab[];
  activeTabId: string | null;
  memoryMB?: number;
  authExpired: boolean;
  errorMessage?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  sidebarCollapsed: boolean;
  defaultUrl: string;
  globalProxyUrl: string;
  autoHibernateMinutes: number;
  minimizeToTray: boolean;
  globalShortcut: string;
  muteNotifications: boolean;
  autoCheckUpdates: boolean;
  enableMica: boolean;
  pinHash: string;
  autoLockMinutes: number;
  preloadAccounts: boolean;
  dynamicAccent: boolean;
  skillSourceDir: string;
  connectorSourceDir: string;
}

export interface SplitState {
  enabled: boolean;
  primaryId: string | null;
  secondaryId: string | null;
  focusedPane: 'primary' | 'secondary';
  ratio: number;
}

export interface StageBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DownloadItem {
  id: string;
  accountId: string;
  filename: string;
  savePath: string;
  receivedBytes: number;
  totalBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
}

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

export interface AppSnapshot {
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  settings: AppSettings;
  extensions: SharedExtension[];
  activeAccountId: string | null;
  split: SplitState;
  resolvedTheme: 'light' | 'dark';
  isMaximized: boolean;
  isAlwaysOnTop: boolean;
  isLocked: boolean;
  micaActive: boolean;
  isMiniMode: boolean;
  appVersion: string;
}

export interface ProxyTestResult {
  ok: boolean;
  latencyMs?: number;
  ip?: string;
  region?: string;
  error?: string;
}

export interface UpdateState {
  status:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  downloadPercent?: number;
  bytesPerSecond?: number;
  canAutoInstall: boolean;
  errorMessage?: string;
  checkedAt?: number;
}

export type AcceleratorCommand =
  | { type: 'switch-index'; index: number }
  | { type: 'cycle-account'; delta: 1 | -1 }
  | { type: 'command-palette' }
  | { type: 'find' }
  | { type: 'toggle-split' }
  | { type: 'reload' }
  | { type: 'zoom'; mode: 'in' | 'out' | 'reset' }
  | { type: 'new-account' }
  | { type: 'open-settings' }
  | { type: 'new-tab' }
  | { type: 'close-tab' }
  | { type: 'lock-app' }
  | { type: 'toggle-mini' };

export interface ContextActionEvent {
  action: 'edit' | 'new-account' | 'open-settings' | 'check-updates';
  accountId?: string;
}

export interface MuseDeskAPI {
  getInitialSnapshot: () => Promise<AppSnapshot>;
  createAccount: (draft: AccountDraft) => Promise<Account>;
  updateAccount: (id: string, patch: Partial<Account>) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  reorderAccounts: (orderedIds: string[]) => Promise<void>;
  activateAccount: (id: string, pane?: 'primary' | 'secondary') => Promise<void>;
  hibernateAccount: (id: string) => Promise<void>;
  hibernateInactive: () => Promise<void>;
  clearAccountSession: (id: string) => Promise<void>;
  syncAccountProfile: (accountId: string) => Promise<{ name?: string; avatarUrl?: string } | null>;

  setSplitEnabled: (enabled: boolean, secondaryId?: string | null) => Promise<void>;
  setFocusedPane: (pane: 'primary' | 'secondary') => Promise<void>;
  setSplitRatio: (ratio: number) => Promise<void>;

  setStageBounds: (bounds: StageBounds) => void;
  setOverlayVisible: (visible: boolean) => void;
  captureStageSnapshot: () => Promise<string | null>;

  createTab: (accountId?: string, url?: string) => Promise<void>;
  switchTab: (accountId: string, tabId: string) => Promise<void>;
  closeTab: (accountId: string, tabId: string) => Promise<void>;

  toggleAlwaysOnTop: () => Promise<boolean>;
  toggleMiniMode: () => Promise<boolean>;
  popOutAccount: (accountId: string) => Promise<void>;
  setAccountCooldown: (accountId: string, minutes: number | null, label?: string) => Promise<void>;

  theaterExtractLastReply: (accountId: string) => Promise<string | null>;
  theaterSendText: (accountId: string, text: string, autoSend: boolean) => Promise<boolean>;
  theaterNewSideChat: (accountId: string) => Promise<boolean>;

  addExtension: (draft: SharedExtensionDraft) => Promise<SharedExtension>;
  updateExtension: (id: string, patch: Partial<SharedExtension>) => Promise<void>;
  deleteExtension: (id: string) => Promise<void>;
  auditAccountExtensions: (accountId: string) => Promise<boolean>;
  importExtensionsFromReply: (
    accountId: string
  ) => Promise<{ ok: boolean; imported: number; error?: string }>;
  scanSkillsFromFolder: () => Promise<SkillScanResult>;
  scanConnectorsFromFolder: () => Promise<ConnectorScanResult>;
  syncSkillsToAllAccounts: () => Promise<SyncToAllAccountsResult>;
  confirmExtensionInstalled: (
    extensionId: string,
    accountId: string,
    confirmed?: boolean
  ) => Promise<void>;
  syncExtensionToAccount: (
    extensionId: string,
    targetAccountId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  syncAllExtensionsToAccount: (
    targetAccountId: string,
    kind?: 'all' | 'mcp' | 'skill' | 'connector'
  ) => Promise<{ ok: boolean; count: number; error?: string }>;

  pickSkillSourceDir: () => Promise<string | null>;
  pickConnectorSourceDir: () => Promise<string | null>;
  resetAccountsAutoAccent: () => Promise<void>;

  testProxy: (proxyUrl: string) => Promise<ProxyTestResult>;

  setPin: (pin: string) => Promise<void>;
  clearPin: () => Promise<void>;
  lockApp: () => void;
  unlockApp: (pin: string) => Promise<boolean>;

  backupEnvironment: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  restoreEnvironment: () => Promise<{ ok: boolean; error?: string }>;

  goBack: (accountId?: string) => void;
  goForward: (accountId?: string) => void;
  reload: (accountId?: string, ignoreCache?: boolean) => void;
  navigate: (url: string, accountId?: string) => void;
  setZoom: (mode: 'in' | 'out' | 'reset', accountId?: string) => void;
  toggleMute: (accountId?: string) => void;
  openDevTools: (accountId?: string) => void;

  findInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) => void;
  stopFindInPage: () => void;

  updateSettings: (patch: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  exportConfig: () => Promise<string>;
  importConfig: (jsonText: string) => Promise<{ ok: boolean; count?: number; error?: string }>;

  getUpdateState: () => Promise<UpdateState>;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => void;
  openReleasesPage: (url?: string) => void;

  showAccountContextMenu: (accountId: string) => void;
  openDownloadFile: (savePath: string) => void;
  showDownloadInFolder: (savePath: string) => void;

  windowMinimize: () => void;
  windowToggleMaximize: () => void;
  windowClose: () => void;

  onSnapshot: (cb: (snapshot: AppSnapshot) => void) => () => void;
  onDownloadUpdated: (cb: (item: DownloadItem) => void) => () => void;
  onAccelerator: (cb: (cmd: AcceleratorCommand) => void) => () => void;
  onContextAction: (cb: (evt: ContextActionEvent) => void) => () => void;
  onFindResult: (cb: (res: { activeMatchOrdinal: number; matches: number }) => void) => () => void;
  onUpdateState: (cb: (state: UpdateState) => void) => () => void;
}

declare global {
  interface Window {
    museDesk: MuseDeskAPI;
  }
}
