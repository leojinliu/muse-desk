import { contextBridge, ipcRenderer } from 'electron';
import type {
  AcceleratorCommand,
  Account,
  AccountDraft,
  AppSettings,
  AppSnapshot,
  ContextActionEvent,
  DownloadItem,
  MuseDeskAPI,
  SharedExtension,
  SharedExtensionDraft,
  StageBounds,
  UpdateState,
} from '../src/types';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api: MuseDeskAPI = {
  getInitialSnapshot: () => ipcRenderer.invoke('app:get-snapshot'),
  createAccount: (draft: AccountDraft) => ipcRenderer.invoke('account:create', draft),
  updateAccount: (id: string, patch: Partial<Account>) =>
    ipcRenderer.invoke('account:update', id, patch),
  deleteAccount: (id: string) => ipcRenderer.invoke('account:delete', id),
  reorderAccounts: (orderedIds: string[]) =>
    ipcRenderer.invoke('account:reorder', orderedIds),
  activateAccount: (id: string, pane?: 'primary' | 'secondary') =>
    ipcRenderer.invoke('account:activate', id, pane),
  hibernateAccount: (id: string) => ipcRenderer.invoke('account:hibernate', id),
  hibernateInactive: () => ipcRenderer.invoke('account:hibernate-inactive'),
  clearAccountSession: (id: string) => ipcRenderer.invoke('account:clear-session', id),
  syncAccountProfile: (accountId: string) =>
    ipcRenderer.invoke('account:sync-profile', accountId),

  setSplitEnabled: (enabled: boolean, secondaryId?: string | null) =>
    ipcRenderer.invoke('split:set-enabled', enabled, secondaryId),
  setFocusedPane: (pane: 'primary' | 'secondary') =>
    ipcRenderer.invoke('split:set-focused-pane', pane),
  setSplitRatio: (ratio: number) => ipcRenderer.invoke('split:set-ratio', ratio),

  setStageBounds: (bounds: StageBounds) => ipcRenderer.send('stage:set-bounds', bounds),
  setOverlayVisible: (visible: boolean) =>
    ipcRenderer.send('stage:set-overlay-visible', visible),
  captureStageSnapshot: () => ipcRenderer.invoke('stage:capture-snapshot'),

  createTab: (accountId?: string, url?: string) =>
    ipcRenderer.invoke('tab:create', accountId, url),
  switchTab: (accountId: string, tabId: string) =>
    ipcRenderer.invoke('tab:switch', accountId, tabId),
  closeTab: (accountId: string, tabId: string) =>
    ipcRenderer.invoke('tab:close', accountId, tabId),

  toggleAlwaysOnTop: () => ipcRenderer.invoke('window:toggle-always-on-top'),
  toggleMiniMode: () => ipcRenderer.invoke('window:toggle-mini'),
  popOutAccount: (accountId: string) => ipcRenderer.invoke('account:popout', accountId),
  setAccountCooldown: (accountId: string, minutes: number | null, label?: string) =>
    ipcRenderer.invoke('account:set-cooldown', accountId, minutes, label),

  theaterExtractLastReply: (accountId: string) =>
    ipcRenderer.invoke('theater:extract-reply', accountId),
  theaterSendText: (accountId: string, text: string, autoSend: boolean) =>
    ipcRenderer.invoke('theater:send-text', accountId, text, autoSend),
  theaterNewSideChat: (accountId: string) =>
    ipcRenderer.invoke('theater:new-side-chat', accountId),

  addExtension: (draft: SharedExtensionDraft) =>
    ipcRenderer.invoke('extensions:add', draft),
  updateExtension: (id: string, patch: Partial<SharedExtension>) =>
    ipcRenderer.invoke('extensions:update', id, patch),
  deleteExtension: (id: string) => ipcRenderer.invoke('extensions:delete', id),
  auditAccountExtensions: (accountId: string) =>
    ipcRenderer.invoke('extensions:audit', accountId),
  importExtensionsFromReply: (accountId: string) =>
    ipcRenderer.invoke('extensions:import-reply', accountId),
  scanSkillsFromFolder: () => ipcRenderer.invoke('extensions:scan-folder'),
  scanConnectorsFromFolder: () =>
    ipcRenderer.invoke('extensions:scan-connector-folder'),
  syncSkillsToAllAccounts: () =>
    ipcRenderer.invoke('extensions:sync-all-accounts'),
  confirmExtensionInstalled: (
    extensionId: string,
    accountId: string,
    confirmed = true
  ) =>
    ipcRenderer.invoke(
      'extensions:confirm-installed',
      extensionId,
      accountId,
      confirmed
    ),
  syncExtensionToAccount: (extensionId: string, targetAccountId: string) =>
    ipcRenderer.invoke('extensions:sync', extensionId, targetAccountId),
  syncAllExtensionsToAccount: (
    targetAccountId: string,
    kind?: 'all' | 'mcp' | 'skill' | 'connector'
  ) => ipcRenderer.invoke('extensions:sync-all', targetAccountId, kind),

  pickSkillSourceDir: () => ipcRenderer.invoke('settings:pick-skill-dir'),
  pickConnectorSourceDir: () =>
    ipcRenderer.invoke('settings:pick-connector-dir'),
  resetAccountsAutoAccent: () => ipcRenderer.invoke('account:reset-auto-accent'),

  testProxy: (proxyUrl: string) => ipcRenderer.invoke('proxy:test', proxyUrl),

  setPin: (pin: string) => ipcRenderer.invoke('privacy:set-pin', pin),
  clearPin: () => ipcRenderer.invoke('privacy:clear-pin'),
  lockApp: () => ipcRenderer.send('privacy:lock'),
  unlockApp: (pin: string) => ipcRenderer.invoke('privacy:unlock', pin),

  backupEnvironment: () => ipcRenderer.invoke('env:backup'),
  restoreEnvironment: () => ipcRenderer.invoke('env:restore'),

  goBack: (accountId?: string) => ipcRenderer.send('nav:back', accountId),
  goForward: (accountId?: string) => ipcRenderer.send('nav:forward', accountId),
  reload: (accountId?: string, ignoreCache = false) =>
    ipcRenderer.send('nav:reload', accountId, ignoreCache),
  navigate: (url: string, accountId?: string) =>
    ipcRenderer.send('nav:goto', url, accountId),
  setZoom: (mode: 'in' | 'out' | 'reset', accountId?: string) =>
    ipcRenderer.send('view:zoom', mode, accountId),
  toggleMute: (accountId?: string) => ipcRenderer.send('view:toggle-mute', accountId),
  openDevTools: (accountId?: string) => ipcRenderer.send('view:devtools', accountId),

  findInPage: (text: string, options?: { forward?: boolean; findNext?: boolean }) =>
    ipcRenderer.send('view:find', text, options),
  stopFindInPage: () => ipcRenderer.send('view:stop-find'),

  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke('settings:update', patch),
  exportConfig: () => ipcRenderer.invoke('config:export'),
  importConfig: (jsonText: string) => ipcRenderer.invoke('config:import', jsonText),

  getUpdateState: () => ipcRenderer.invoke('update:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.send('update:install'),
  openReleasesPage: (url?: string) => ipcRenderer.send('update:open-releases', url),

  showAccountContextMenu: (accountId: string) =>
    ipcRenderer.send('context:account', accountId),
  openDownloadFile: (savePath: string) => ipcRenderer.send('download:open', savePath),
  showDownloadInFolder: (savePath: string) => ipcRenderer.send('download:show', savePath),

  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  windowClose: () => ipcRenderer.send('window:close'),

  onSnapshot: (cb: (snapshot: AppSnapshot) => void) =>
    subscribe<AppSnapshot>('app:snapshot', cb),
  onDownloadUpdated: (cb: (item: DownloadItem) => void) =>
    subscribe<DownloadItem>('download:updated', cb),
  onAccelerator: (cb: (cmd: AcceleratorCommand) => void) =>
    subscribe<AcceleratorCommand>('app:accelerator', cb),
  onContextAction: (cb: (evt: ContextActionEvent) => void) =>
    subscribe<ContextActionEvent>('context:action', cb),
  onFindResult: (cb: (res: { activeMatchOrdinal: number; matches: number }) => void) =>
    subscribe<{ activeMatchOrdinal: number; matches: number }>('find:result', cb),
  onUpdateState: (cb: (state: UpdateState) => void) =>
    subscribe<UpdateState>('update:state', cb),
};

contextBridge.exposeInMainWorld('museDesk', api);
