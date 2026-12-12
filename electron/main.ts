import {
  BrowserWindow,
  Tray,
  app,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  screen,
  shell,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Account,
  AccountDraft,
  AppSettings,
  SharedExtension,
  SharedExtensionDraft,
  StageBounds,
} from '../src/types';
import { buildTrayMenu, showAccountContextMenu } from './menu';
import {
  backupEnvironment,
  hashPin,
  restoreEnvironment,
  verifyPin,
} from './privacy';
import { testProxy } from './proxyTest';
import { ConfigStore } from './store';
import { UpdateService } from './updater';
import { ViewManager } from './viewManager';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let store: ConfigStore;
let viewManager: ViewManager;
let updateService: UpdateService;
let idleLockTimer: NodeJS.Timeout | null = null;
let isQuitting = false;
let isLocked = false;
let micaActive = false;
let isMiniMode = false;
let preMiniState: {
  bounds: Electron.Rectangle;
  isMaximized: boolean;
  alwaysOnTop: boolean;
  splitEnabled: boolean;
  splitSecondaryId: string | null;
} | null = null;
let currentGlobalShortcut = '';

function resolveAssetPath(filename: string): string {
  const candidates = [
    path.join(app.getAppPath(), 'assets', filename),
    path.join(process.resourcesPath ?? '', 'assets', filename),
    path.join(__dirname, '..', 'assets', filename),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function registerGlobalToggleShortcut(shortcut: string): boolean {
  if (currentGlobalShortcut) {
    try {
      globalShortcut.unregister(currentGlobalShortcut);
    } catch {
      // Ignore unregister errors
    }
    currentGlobalShortcut = '';
  }

  const trimmed = shortcut.trim();
  if (!trimmed) return true;

  try {
    const ok = globalShortcut.register(trimmed, () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });
    if (ok) {
      currentGlobalShortcut = trimmed;
    }
    return ok;
  } catch {
    return false;
  }
}

function lockMainApp(): void {
  if (!store?.getSettings().pinHash || isLocked) return;
  isLocked = true;
  viewManager?.setOverlayVisible(true);
  viewManager?.emitSnapshot();
}

function applyMicaToWindow(win: BrowserWindow, enable: boolean): boolean {
  if (process.platform !== 'win32') return false;
  try {
    if (enable) {
      win.setBackgroundColor('#00000000');
      win.setBackgroundMaterial('mica');
      return true;
    }
    win.setBackgroundMaterial('none');
    const settings = store.getSettings();
    const isDark =
      settings.theme === 'dark' ||
      (settings.theme === 'system' && nativeTheme.shouldUseDarkColors);
    win.setBackgroundColor(isDark ? '#0A0C10' : '#F2F4F7');
    return false;
  } catch {
    return false;
  }
}

function updateTray(): void {
  if (!tray || !mainWindow || mainWindow.isDestroyed()) return;
  tray.setContextMenu(
    buildTrayMenu(
      mainWindow,
      store,
      viewManager,
      () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
          lockMainApp();
        }
      },
      () => {
        isQuitting = true;
        app.quit();
      }
    )
  );
}

function createWindow(): void {
  store = new ConfigStore();
  const savedBounds = store.getWindowBounds();
  const settings = store.getSettings();
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' && nativeTheme.shouldUseDarkColors);

  const iconPath = resolveAssetPath('icon.png');
  const appIcon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined;

  mainWindow = new BrowserWindow({
    width: savedBounds.width || 1320,
    height: savedBounds.height || 840,
    x: savedBounds.x,
    y: savedBounds.y,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    show: false,
    icon: appIcon,
    backgroundColor: isDark ? '#0A0C10' : '#F2F4F7',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (savedBounds.isMaximized) {
    mainWindow.maximize();
  }

  micaActive = applyMicaToWindow(mainWindow, settings.enableMica);
  isLocked = Boolean(settings.pinHash);

  viewManager = new ViewManager(
    mainWindow,
    store,
    () => ({
      isAlwaysOnTop: !mainWindow || mainWindow.isDestroyed() ? false : mainWindow.isAlwaysOnTop(),
      isLocked,
      micaActive,
      isMiniMode,
    }),
    () => updateTray()
  );
  if (isLocked) {
    viewManager.setOverlayVisible(true);
  }
  updateService = new UpdateService(mainWindow, () => {
    isQuitting = true;
  });

  idleLockTimer = setInterval(() => {
    const cur = store.getSettings();
    if (!cur.pinHash || cur.autoLockMinutes <= 0 || isLocked) return;
    if (powerMonitor.getSystemIdleTime() >= cur.autoLockMinutes * 60) {
      lockMainApp();
    }
  }, 30_000);

  const saveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed() || isMiniMode) return;
    const maximized = mainWindow.isMaximized();
    const bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    store.setWindowBounds({ ...bounds, isMaximized: maximized });
  };

  mainWindow.on('resize', saveBounds);
  mainWindow.on('move', saveBounds);
  mainWindow.on('maximize', () => {
    saveBounds();
    viewManager.emitSnapshot();
  });
  mainWindow.on('unmaximize', () => {
    saveBounds();
    viewManager.emitSnapshot();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && store.getSettings().minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    const activeId = store.getAll().activeAccountId;
    if (activeId) {
      void viewManager.activateAccount(activeId);
    }
    const split = store.getSplit();
    if (split.enabled && split.primaryId && split.secondaryId) {
      void viewManager.setSplitEnabled(true, split.secondaryId);
    }
    viewManager.schedulePrewarm();
    updateService.scheduleStartupCheck(settings.autoCheckUpdates);
  });

  // Tray icon
  const trayPath = resolveAssetPath('tray-icon.png');
  const trayImg = fs.existsSync(trayPath)
    ? nativeImage.createFromPath(trayPath)
    : appIcon ?? nativeImage.createEmpty();
  tray = new Tray(trayImg);
  tray.setToolTip('MuseDesk — Muse AI 多账号工作台');
  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
  updateTray();

  registerGlobalToggleShortcut(settings.globalShortcut);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (!app.isPackaged && !fs.existsSync(distIndex)) {
    void mainWindow.loadURL(devServerUrl);
  } else if (!app.isPackaged && process.argv.includes('--dev')) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(distIndex);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:get-snapshot', () => viewManager.getSnapshot());

  ipcMain.handle('account:create', (_e, draft: AccountDraft) =>
    viewManager.createAccount(draft)
  );
  ipcMain.handle('account:update', (_e, id: string, patch: Partial<Account>) =>
    viewManager.updateAccount(id, patch)
  );
  ipcMain.handle('account:delete', (_e, id: string) =>
    viewManager.deleteAccount(id)
  );
  ipcMain.handle('account:reorder', (_e, orderedIds: string[]) =>
    viewManager.reorderAccounts(orderedIds)
  );
  ipcMain.handle('account:activate', (_e, id: string, pane?: 'primary' | 'secondary') =>
    viewManager.activateAccount(id, pane)
  );
  ipcMain.handle('account:hibernate', (_e, id: string) =>
    viewManager.hibernateAccount(id)
  );
  ipcMain.handle('account:hibernate-inactive', () =>
    viewManager.hibernateInactive()
  );
  ipcMain.handle('account:clear-session', (_e, id: string) =>
    viewManager.clearAccountSession(id)
  );
  ipcMain.handle('account:sync-profile', (_e, accountId: string) =>
    viewManager.syncAccountProfile(accountId, true)
  );

  ipcMain.handle('split:set-enabled', (_e, enabled: boolean, secondaryId?: string | null) =>
    viewManager.setSplitEnabled(enabled, secondaryId)
  );
  ipcMain.handle('split:set-focused-pane', (_e, pane: 'primary' | 'secondary') =>
    viewManager.setFocusedPane(pane)
  );
  ipcMain.handle('split:set-ratio', (_e, ratio: number) =>
    viewManager.setSplitRatio(ratio)
  );

  ipcMain.on('stage:set-bounds', (_e, bounds: StageBounds) =>
    viewManager.setStageBounds(bounds)
  );
  ipcMain.on('stage:set-overlay-visible', (_e, visible: boolean) =>
    viewManager.setOverlayVisible(visible || isLocked)
  );
  ipcMain.handle('stage:capture-snapshot', () => viewManager.captureStageSnapshot());

  ipcMain.handle('tab:create', (_e, accountId?: string, url?: string) =>
    viewManager.createTab(accountId, url)
  );
  ipcMain.handle('tab:switch', (_e, accountId: string, tabId: string) =>
    viewManager.switchTab(accountId, tabId)
  );
  ipcMain.handle('tab:close', (_e, accountId: string, tabId: string) =>
    viewManager.closeTab(accountId, tabId)
  );

  ipcMain.handle('window:toggle-always-on-top', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const next = !mainWindow.isAlwaysOnTop();
    mainWindow.setAlwaysOnTop(next);
    viewManager.emitSnapshot();
    return next;
  });
  ipcMain.handle('window:toggle-mini', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (!isMiniMode) {
      const wasMaximized = mainWindow.isMaximized();
      const normalBounds = wasMaximized
        ? mainWindow.getNormalBounds()
        : mainWindow.getBounds();
      const split = store.getSplit();
      preMiniState = {
        bounds: normalBounds,
        isMaximized: wasMaximized,
        alwaysOnTop: mainWindow.isAlwaysOnTop(),
        splitEnabled: split.enabled,
        splitSecondaryId: split.secondaryId,
      };
      if (wasMaximized) mainWindow.unmaximize();
      if (split.enabled) {
        await viewManager.setSplitEnabled(false);
      }
      const display = screen.getDisplayMatching(normalBounds);
      const wa = display.workArea;
      const miniW = Math.min(420, wa.width - 24);
      const miniH = Math.min(680, wa.height - 24);
      const miniX = wa.x + wa.width - miniW - 18;
      const miniY = wa.y + Math.round((wa.height - miniH) / 2);

      isMiniMode = true;
      mainWindow.setMinimumSize(360, 500);
      mainWindow.setBounds({ x: miniX, y: miniY, width: miniW, height: miniH });
      mainWindow.setAlwaysOnTop(true);
      viewManager.emitSnapshot();
      return true;
    }

    isMiniMode = false;
    const saved = preMiniState;
    preMiniState = null;
    mainWindow.setMinimumSize(960, 620);
    if (saved) {
      mainWindow.setAlwaysOnTop(saved.alwaysOnTop);
      mainWindow.setBounds(saved.bounds);
      if (saved.isMaximized) mainWindow.maximize();
      if (saved.splitEnabled) {
        await viewManager.setSplitEnabled(true, saved.splitSecondaryId);
      }
    } else {
      mainWindow.setAlwaysOnTop(false);
      mainWindow.setSize(1320, 840);
    }
    viewManager.emitSnapshot();
    return false;
  });
  ipcMain.handle('theater:extract-reply', (_e, accountId: string) =>
    viewManager.theaterExtractLastReply(accountId)
  );
  ipcMain.handle(
    'theater:send-text',
    (_e, accountId: string, text: string, autoSend: boolean) =>
      viewManager.theaterSendText(accountId, text, autoSend)
  );
  ipcMain.handle('theater:new-side-chat', (_e, accountId: string) =>
    viewManager.theaterNewSideChat(accountId)
  );
  ipcMain.handle('extensions:add', (_e, draft: SharedExtensionDraft) =>
    viewManager.addExtension(draft)
  );
  ipcMain.handle(
    'extensions:update',
    (_e, id: string, patch: Partial<SharedExtension>) =>
      viewManager.updateExtension(id, patch)
  );
  ipcMain.handle('extensions:delete', (_e, id: string) =>
    viewManager.deleteExtension(id)
  );
  ipcMain.handle('extensions:audit', (_e, accountId: string) =>
    viewManager.auditAccountExtensions(accountId)
  );
  ipcMain.handle('extensions:import-reply', (_e, accountId: string) =>
    viewManager.importExtensionsFromReply(accountId)
  );
  ipcMain.handle('extensions:scan-folder', () =>
    viewManager.scanSkillsFromFolder()
  );
  ipcMain.handle('extensions:scan-connector-folder', () =>
    viewManager.scanConnectorsFromFolder()
  );
  ipcMain.handle('extensions:sync-all-accounts', () =>
    viewManager.syncSkillsToAllAccounts()
  );
  ipcMain.handle(
    'extensions:confirm-installed',
    (_e, extensionId: string, accountId: string, confirmed?: boolean) =>
      viewManager.confirmExtensionInstalled(
        extensionId,
        accountId,
        confirmed ?? true
      )
  );
  ipcMain.handle(
    'extensions:sync',
    (_e, extensionId: string, targetAccountId: string) =>
      viewManager.syncExtensionToAccount(extensionId, targetAccountId)
  );
  ipcMain.handle(
    'extensions:sync-all',
    (
      _e,
      targetAccountId: string,
      kind?: 'all' | 'mcp' | 'skill' | 'connector'
    ) => viewManager.syncAllExtensionsToAccount(targetAccountId, kind)
  );
  ipcMain.handle('settings:pick-skill-dir', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const currentDir = store.getSettings().skillSourceDir.trim();
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择技能源文件夹',
      defaultPath: currentDir && fs.existsSync(currentDir) ? currentDir : undefined,
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0] ?? null;
  });
  ipcMain.handle('settings:pick-connector-dir', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const currentDir = (store.getSettings().connectorSourceDir ?? '').trim();
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择连接器源文件夹',
      defaultPath: currentDir && fs.existsSync(currentDir) ? currentDir : undefined,
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0] ?? null;
  });
  ipcMain.handle('account:reset-auto-accent', () =>
    viewManager.resetAccountsAutoAccent()
  );
  ipcMain.handle('account:popout', (_e, accountId: string) =>
    viewManager.popOutAccount(accountId)
  );
  ipcMain.handle(
    'account:set-cooldown',
    (_e, accountId: string, minutes: number | null, label?: string) =>
      viewManager.setAccountCooldown(accountId, minutes, label)
  );

  ipcMain.handle('proxy:test', (_e, proxyUrl: string) => testProxy(proxyUrl));

  ipcMain.handle('privacy:set-pin', (_e, pin: string) => {
    const clean = pin.trim();
    if (!clean) return;
    store.updateSettings({ pinHash: hashPin(clean) });
    viewManager.emitSnapshot();
  });
  ipcMain.handle('privacy:clear-pin', () => {
    isLocked = false;
    store.updateSettings({ pinHash: '' });
    viewManager.setOverlayVisible(false);
    viewManager.emitSnapshot();
  });
  ipcMain.on('privacy:lock', () => lockMainApp());
  ipcMain.handle('privacy:unlock', (_e, pin: string) => {
    const ok = verifyPin(pin.trim(), store.getSettings().pinHash);
    if (ok) {
      isLocked = false;
      viewManager.setOverlayVisible(false);
      viewManager.emitSnapshot();
    }
    return ok;
  });

  ipcMain.handle('env:backup', () =>
    mainWindow ? backupEnvironment(mainWindow) : { ok: false, error: '窗口未就绪' }
  );
  ipcMain.handle('env:restore', () =>
    mainWindow ? restoreEnvironment(mainWindow) : { ok: false, error: '窗口未就绪' }
  );

  ipcMain.on('nav:back', (_e, accountId?: string) => viewManager.goBack(accountId));
  ipcMain.on('nav:forward', (_e, accountId?: string) => viewManager.goForward(accountId));
  ipcMain.on('nav:reload', (_e, accountId?: string, ignoreCache?: boolean) =>
    viewManager.reload(accountId, Boolean(ignoreCache))
  );
  ipcMain.on('nav:goto', (_e, url: string, accountId?: string) =>
    viewManager.navigate(url, accountId)
  );
  ipcMain.on('view:zoom', (_e, mode: 'in' | 'out' | 'reset', accountId?: string) =>
    viewManager.setZoom(mode, accountId)
  );
  ipcMain.on('view:toggle-mute', (_e, accountId?: string) =>
    viewManager.toggleMute(accountId)
  );
  ipcMain.on('view:devtools', (_e, accountId?: string) =>
    viewManager.openDevTools(accountId)
  );

  ipcMain.on(
    'view:find',
    (_e, text: string, options?: { forward?: boolean; findNext?: boolean }) =>
      viewManager.findInPage(text, options)
  );
  ipcMain.on('view:stop-find', () => viewManager.stopFindInPage());

  ipcMain.handle('settings:update', async (_e, patch: Partial<AppSettings>) => {
    const prev = store.getSettings();
    const next = store.updateSettings(patch);

    if (typeof patch.globalShortcut === 'string' && patch.globalShortcut !== prev.globalShortcut) {
      const ok = registerGlobalToggleShortcut(patch.globalShortcut);
      if (!ok) {
        store.updateSettings({ globalShortcut: prev.globalShortcut });
        registerGlobalToggleShortcut(prev.globalShortcut);
        viewManager.emitSnapshot();
        return { ok: false, error: '全局快捷键注册失败，可能已被其他应用占用' };
      }
    }

    if (typeof patch.enableMica === 'boolean' && mainWindow && !mainWindow.isDestroyed()) {
      micaActive = applyMicaToWindow(mainWindow, patch.enableMica);
    }

    await viewManager.applyGlobalSettings(prev, next);
    return { ok: true };
  });

  ipcMain.handle('config:export', () => store.exportConfig());
  ipcMain.handle('config:import', (_e, jsonText: string) => {
    const res = store.importConfig(jsonText);
    if (res.ok) {
      const nextActive = store.getAll().activeAccountId;
      if (nextActive) {
        void viewManager.activateAccount(nextActive);
      } else {
        viewManager.emitSnapshot();
      }
    }
    return res;
  });

  ipcMain.handle('update:get-state', () => updateService.getState());
  ipcMain.handle('update:check', () => updateService.checkForUpdates(false));
  ipcMain.handle('update:download', () => updateService.downloadUpdate());
  ipcMain.on('update:install', () => updateService.installUpdate());
  ipcMain.on('update:open-releases', (_e, url?: string) =>
    updateService.openReleasesPage(url)
  );

  ipcMain.on('context:account', (_e, accountId: string) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      showAccountContextMenu(mainWindow, store, viewManager, accountId);
    }
  });

  ipcMain.on('download:open', (_e, savePath: string) => {
    if (savePath) void shell.openPath(savePath);
  });
  ipcMain.on('download:show', (_e, savePath: string) => {
    if (savePath) shell.showItemInFolder(savePath);
  });

  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow?.close());
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    registerIpcHandlers();
    createWindow();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    if (idleLockTimer) {
      clearInterval(idleLockTimer);
      idleLockTimer = null;
    }
    updateService?.dispose();
    viewManager?.dispose();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
