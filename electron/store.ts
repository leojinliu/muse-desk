import { app } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Account,
  AccountDraft,
  AppSettings,
  ConnectorScript,
  ExtensionSyncEntry,
  SharedExtension,
  SharedExtensionDraft,
  SplitState,
  WindowBounds,
} from '../src/types';
import {
  computeExtensionHash,
  type ScannedFolderConnector,
  type ScannedFolderSkill,
} from './extensions';

export interface PersistedConfig {
  version: number;
  accounts: Account[];
  settings: AppSettings;
  extensions: SharedExtension[];
  activeAccountId: string | null;
  split: SplitState;
  windowBounds: WindowBounds;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  sidebarCollapsed: false,
  defaultUrl: 'https://muse.ai',
  globalProxyUrl: '',
  autoHibernateMinutes: 30,
  minimizeToTray: true,
  globalShortcut: 'Alt+Shift+M',
  muteNotifications: false,
  autoCheckUpdates: true,
  enableMica: true,
  pinHash: '',
  autoLockMinutes: 0,
  preloadAccounts: true,
  dynamicAccent: true,
  skillSourceDir: '',
  connectorSourceDir: '',
};

export const DEFAULT_SPLIT: SplitState = {
  enabled: false,
  primaryId: null,
  secondaryId: null,
  focusedPane: 'primary',
  ratio: 0.5,
};

const STARTER_ACCOUNT_PRESETS: Array<{
  name: string;
  hex: string;
  color: Account['color'];
  pinned: boolean;
}> = [
  { name: '小咪头', hex: '#c96f4a', color: 'coral', pinned: true },
  { name: '小小咪头', hex: '#7d8c5c', color: 'sage', pinned: false },
  { name: '咪头子', hex: '#5b7fa6', color: 'sky', pinned: false },
  { name: '阿哒哒', hex: '#b56576', color: 'rose', pinned: false },
  { name: '阿哒', hex: '#7d6ba8', color: 'plum', pinned: false },
];

function createStarterAccounts(): Account[] {
  const now = Date.now();
  return STARTER_ACCOUNT_PRESETS.map((preset, idx) => ({
    id: crypto.randomUUID(),
    name: preset.name,
    url: 'https://muse.ai',
    color: preset.color,
    avatarText: preset.name.slice(0, 1),
    accentHexLight: preset.hex,
    accentHexDark: preset.hex,
    customAccent: true,
    customName: true,
    customAvatar: false,
    note: '',
    pinned: preset.pinned,
    proxyUrl: '',
    zoomFactor: 1,
    muted: false,
    createdAt: now + idx,
  }));
}

function isValidExtensionKind(kind: unknown): kind is SharedExtension['kind'] {
  return kind === 'skill' || kind === 'mcp' || kind === 'connector';
}

function normalizeExtension(raw: Partial<SharedExtension> & Pick<SharedExtension, 'id' | 'kind' | 'name'>): SharedExtension {
  const installedAccountIds = Array.isArray(raw.installedAccountIds)
    ? raw.installedAccountIds.filter((x): x is string => typeof x === 'string')
    : [];
  const rawSync = raw.syncState && typeof raw.syncState === 'object' ? raw.syncState : {};
  const syncState: Record<string, ExtensionSyncEntry> = {};
  for (const [acctId, entry] of Object.entries(rawSync)) {
    if (entry && typeof entry === 'object' && typeof entry.hash === 'string') {
      syncState[acctId] = {
        hash: entry.hash,
        sentAt: typeof entry.sentAt === 'number' ? entry.sentAt : 0,
        confirmed: Boolean(entry.confirmed),
      };
    }
  }
  const description = typeof raw.description === 'string' ? raw.description : '';
  const extraFiles =
    Array.isArray(raw.extraFiles) && raw.extraFiles.length > 0
      ? raw.extraFiles.filter((f): f is string => typeof f === 'string')
      : undefined;
  const validScripts = Array.isArray(raw.connectorScripts)
    ? raw.connectorScripts.filter(
        (s): s is ConnectorScript =>
          Boolean(
            s &&
              typeof s === 'object' &&
              typeof s.path === 'string' &&
              typeof s.content === 'string'
          )
      )
    : [];
  const connectorScripts = validScripts.length > 0 ? validScripts : undefined;
  const base: SharedExtension = {
    id: raw.id,
    kind: raw.kind,
    name: raw.name,
    description,
    mcpUrl: raw.mcpUrl,
    mcpTransport: raw.mcpTransport,
    mcpAuth: raw.mcpAuth,
    mcpCommand: raw.mcpCommand,
    skillContent: raw.skillContent,
    connectorContent:
      typeof raw.connectorContent === 'string' ? raw.connectorContent : undefined,
    connectorScripts,
    source: raw.source === 'folder' || raw.source === 'audit' ? raw.source : undefined,
    contentHash: typeof raw.contentHash === 'string' && raw.contentHash ? raw.contentHash : undefined,
    extraFiles,
    syncState,
    installedAccountIds,
    sourceAccountId: raw.sourceAccountId,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
  if (!base.contentHash) {
    base.contentHash = computeExtensionHash(base);
  }
  return base;
}

export class ConfigStore {
  private filePath: string;
  private data: PersistedConfig;

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'musedesk-config.json');
    this.data = this.load();
  }

  private load(): PersistedConfig {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedConfig>;
        const parsedAccounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
        const seededStarter = parsedAccounts.length === 0;
        const accounts = seededStarter ? createStarterAccounts() : parsedAccounts;
        // Append any starter presets added in later versions (e.g. 阿哒)
        // that are missing from an existing install, matched by name.
        let appendedPresets = false;
        if (!seededStarter) {
          const existingNames = new Set(accounts.map((a) => a.name));
          for (const starter of createStarterAccounts()) {
            if (!existingNames.has(starter.name)) {
              accounts.push(starter);
              appendedPresets = true;
            }
          }
        }
        const settings: AppSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) };
        const extensions: SharedExtension[] = Array.isArray(parsed.extensions)
          ? parsed.extensions
              .filter(
                (e): e is SharedExtension =>
                  Boolean(
                    e &&
                      typeof e === 'object' &&
                      e.id &&
                      isValidExtensionKind(e.kind) &&
                      e.name
                  )
              )
              .map((e) => normalizeExtension(e))
          : [];
        const split: SplitState = seededStarter
          ? {
              ...DEFAULT_SPLIT,
              ...(parsed.split ?? {}),
              primaryId: accounts[0]?.id ?? null,
              secondaryId: accounts[1]?.id ?? null,
            }
          : { ...DEFAULT_SPLIT, ...(parsed.split ?? {}) };
        const windowBounds: WindowBounds = {
          width: 1320,
          height: 840,
          ...(parsed.windowBounds ?? {}),
        };
        const activeAccountId =
          parsed.activeAccountId && accounts.some((a) => a.id === parsed.activeAccountId)
            ? parsed.activeAccountId
            : (accounts[0]?.id ?? null);
        const loaded: PersistedConfig = {
          version: 1,
          accounts,
          settings,
          extensions,
          activeAccountId,
          split,
          windowBounds,
        };
        if (seededStarter || appendedPresets) {
          this.persist(loaded);
        }
        return loaded;
      }
    } catch {
      // Fall through to clean starter state if file is unreadable or corrupt
    }

    const starter = createStarterAccounts();
    const initial: PersistedConfig = {
      version: 1,
      accounts: starter,
      settings: { ...DEFAULT_SETTINGS },
      extensions: [],
      activeAccountId: starter[0].id,
      split: { ...DEFAULT_SPLIT, primaryId: starter[0].id, secondaryId: starter[1].id },
      windowBounds: { width: 1320, height: 840 },
    };
    this.persist(initial);
    return initial;
  }

  private persist(target: PersistedConfig = this.data): void {
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(target, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error('Failed to persist MuseDesk config:', err);
    }
  }

  getAll(): PersistedConfig {
    return this.data;
  }

  getAccounts(): Account[] {
    return this.data.accounts;
  }

  getAccount(id: string): Account | undefined {
    return this.data.accounts.find((a) => a.id === id);
  }

  createAccount(draft: AccountDraft): Account {
    const account: Account = {
      ...draft,
      id: crypto.randomUUID(),
      createdAt: Date.now(),
    };
    this.data.accounts = [...this.data.accounts, account];
    this.persist();
    return account;
  }

  updateAccount(id: string, patch: Partial<Account>): Account | undefined {
    let updated: Account | undefined;
    this.data.accounts = this.data.accounts.map((a) => {
      if (a.id !== id) return a;
      updated = { ...a, ...patch, id: a.id, createdAt: a.createdAt };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }

  deleteAccount(id: string): boolean {
    const prevLen = this.data.accounts.length;
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id);
    if (this.data.accounts.length === prevLen) return false;

    if (this.data.activeAccountId === id) {
      this.data.activeAccountId = this.data.accounts[0]?.id ?? null;
    }
    if (this.data.split.primaryId === id) {
      this.data.split.primaryId = this.data.accounts[0]?.id ?? null;
    }
    if (this.data.split.secondaryId === id) {
      this.data.split.secondaryId =
        this.data.accounts.find((a) => a.id !== this.data.split.primaryId)?.id ?? null;
      if (!this.data.split.secondaryId) {
        this.data.split.enabled = false;
      }
    }
    this.data.extensions = (this.data.extensions ?? []).map((ext) => {
      const nextSyncState = { ...(ext.syncState ?? {}) };
      delete nextSyncState[id];
      return {
        ...ext,
        installedAccountIds: ext.installedAccountIds.filter((aid) => aid !== id),
        syncState: nextSyncState,
      };
    });
    this.persist();
    return true;
  }

  reorderAccounts(orderedIds: string[]): void {
    const map = new Map(this.data.accounts.map((a) => [a.id, a]));
    const reordered: Account[] = [];
    for (const id of orderedIds) {
      const item = map.get(id);
      if (item) {
        reordered.push(item);
        map.delete(id);
      }
    }
    for (const remaining of map.values()) {
      reordered.push(remaining);
    }
    this.data.accounts = reordered;
    this.persist();
  }

  setActiveAccountId(id: string | null): void {
    this.data.activeAccountId = id;
    this.persist();
  }

  getSettings(): AppSettings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.data.settings = { ...this.data.settings, ...patch };
    this.persist();
    return this.data.settings;
  }

  getSplit(): SplitState {
    return this.data.split;
  }

  updateSplit(patch: Partial<SplitState>): SplitState {
    const nextRatio =
      typeof patch.ratio === 'number'
        ? Math.min(0.75, Math.max(0.25, patch.ratio))
        : this.data.split.ratio;
    this.data.split = { ...this.data.split, ...patch, ratio: nextRatio };
    this.persist();
    return this.data.split;
  }

  getWindowBounds(): WindowBounds {
    return this.data.windowBounds;
  }

  setWindowBounds(bounds: WindowBounds): void {
    this.data.windowBounds = bounds;
    this.persist();
  }

  exportConfig(): string {
    return JSON.stringify(
      {
        version: 1,
        accounts: this.data.accounts,
        settings: this.data.settings,
        extensions: this.data.extensions ?? [],
      },
      null,
      2
    );
  }

  getExtensions(): SharedExtension[] {
    return this.data.extensions ?? [];
  }

  getExtension(id: string): SharedExtension | undefined {
    return (this.data.extensions ?? []).find((e) => e.id === id);
  }

  addExtension(draft: SharedExtensionDraft): SharedExtension {
    const now = Date.now();
    const ext = normalizeExtension({
      ...draft,
      id: crypto.randomUUID(),
      contentHash: draft.contentHash || computeExtensionHash(draft),
      syncState: draft.syncState ?? {},
      createdAt: now,
      updatedAt: now,
    });
    this.data.extensions = [...(this.data.extensions ?? []), ext];
    this.persist();
    return ext;
  }

  updateExtension(
    id: string,
    patch: Partial<SharedExtension>
  ): SharedExtension | undefined {
    let updated: SharedExtension | undefined;
    const contentFieldChanged =
      'skillContent' in patch ||
      'connectorContent' in patch ||
      'connectorScripts' in patch ||
      'name' in patch ||
      'description' in patch ||
      'mcpUrl' in patch ||
      'mcpTransport' in patch ||
      'mcpAuth' in patch ||
      'mcpCommand' in patch;

    this.data.extensions = (this.data.extensions ?? []).map((ext) => {
      if (ext.id !== id) return ext;
      const merged: SharedExtension = {
        ...ext,
        ...patch,
        id: ext.id,
        syncState: patch.syncState ?? ext.syncState ?? {},
        createdAt: ext.createdAt,
        updatedAt: Date.now(),
      };
      if (!patch.contentHash && contentFieldChanged) {
        merged.contentHash = computeExtensionHash(merged);
      } else if (!merged.contentHash) {
        merged.contentHash = computeExtensionHash(merged);
      }
      updated = merged;
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }

  deleteExtension(id: string): boolean {
    const prev = this.data.extensions?.length ?? 0;
    this.data.extensions = (this.data.extensions ?? []).filter((e) => e.id !== id);
    if (this.data.extensions.length === prev) return false;
    this.persist();
    return true;
  }

  upsertExtensionsFromAudit(
    accountId: string,
    items: SharedExtensionDraft[]
  ): number {
    if (items.length === 0) return 0;
    const current = [...(this.data.extensions ?? [])];
    const now = Date.now();
    let count = 0;

    for (const draft of items) {
      const idx = current.findIndex(
        (e) =>
          e.kind === draft.kind &&
          e.name.trim().toLowerCase() === draft.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        const existing = current[idx];
        const mergedIds = Array.from(
          new Set([...existing.installedAccountIds, accountId])
        );
        if (existing.source === 'folder') {
          current[idx] = {
            ...existing,
            description: existing.description || draft.description,
            installedAccountIds: mergedIds,
            updatedAt: now,
          };
        } else {
          const nextItem: SharedExtension = {
            ...existing,
            description: draft.description || existing.description,
            mcpUrl: draft.mcpUrl || existing.mcpUrl,
            mcpTransport: draft.mcpTransport || existing.mcpTransport,
            mcpAuth: draft.mcpAuth || existing.mcpAuth,
            mcpCommand: draft.mcpCommand || existing.mcpCommand,
            skillContent: draft.skillContent || existing.skillContent,
            source: existing.source ?? 'audit',
            installedAccountIds: mergedIds,
            syncState: existing.syncState ?? {},
            updatedAt: now,
          };
          nextItem.contentHash = computeExtensionHash(nextItem);
          current[idx] = nextItem;
        }
      } else {
        current.push(
          normalizeExtension({
            ...draft,
            id: crypto.randomUUID(),
            source: 'audit',
            contentHash: draft.contentHash || computeExtensionHash(draft),
            syncState: {},
            installedAccountIds: [accountId],
            sourceAccountId: accountId,
            createdAt: now,
            updatedAt: now,
          })
        );
      }
      count += 1;
    }

    this.data.extensions = current;
    this.persist();
    return count;
  }

  upsertSkillsFromFolder(scanned: ScannedFolderSkill[]): {
    added: number;
    updated: number;
    unchanged: number;
  } {
    const current = [...(this.data.extensions ?? [])];
    const now = Date.now();
    let added = 0;
    let updated = 0;
    let unchanged = 0;
    let touched = false;

    for (const item of scanned) {
      const idx = current.findIndex(
        (e) =>
          e.kind === 'skill' &&
          e.name.trim().toLowerCase() === item.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        const existing = current[idx];
        const prevHash = existing.contentHash || computeExtensionHash(existing);
        const prevExtra = JSON.stringify(existing.extraFiles ?? []);
        const nextExtra = JSON.stringify(item.extraFiles ?? []);

        if (
          prevHash === item.contentHash &&
          prevExtra === nextExtra &&
          existing.name === item.name
        ) {
          if (existing.source !== 'folder' || existing.contentHash !== item.contentHash) {
            current[idx] = {
              ...existing,
              source: 'folder',
              contentHash: item.contentHash,
              extraFiles: item.extraFiles,
              syncState: existing.syncState ?? {},
            };
            touched = true;
          }
          unchanged += 1;
        } else {
          current[idx] = {
            ...existing,
            name: item.name,
            description: item.description || existing.description,
            skillContent: item.skillContent,
            source: 'folder',
            contentHash: item.contentHash,
            extraFiles: item.extraFiles,
            syncState: existing.syncState ?? {},
            updatedAt: now,
          };
          updated += 1;
          touched = true;
        }
      } else {
        current.push({
          id: crypto.randomUUID(),
          kind: 'skill',
          name: item.name,
          description: item.description,
          skillContent: item.skillContent,
          source: 'folder',
          contentHash: item.contentHash,
          extraFiles: item.extraFiles,
          syncState: {},
          installedAccountIds: [],
          createdAt: now,
          updatedAt: now,
        });
        added += 1;
        touched = true;
      }
    }

    if (touched) {
      this.data.extensions = current;
      this.persist();
    }
    return { added, updated, unchanged };
  }

  upsertConnectorsFromFolder(scanned: ScannedFolderConnector[]): {
    added: number;
    updated: number;
    unchanged: number;
  } {
    const current = [...(this.data.extensions ?? [])];
    const now = Date.now();
    let added = 0;
    let updated = 0;
    let unchanged = 0;
    let touched = false;

    for (const item of scanned) {
      const idx = current.findIndex(
        (e) =>
          e.kind === 'connector' &&
          e.name.trim().toLowerCase() === item.name.trim().toLowerCase()
      );
      const nextScripts =
        item.connectorScripts.length > 0 ? item.connectorScripts : undefined;

      if (idx >= 0) {
        const existing = current[idx];
        const prevHash = existing.contentHash || computeExtensionHash(existing);
        const prevExtra = JSON.stringify(existing.extraFiles ?? []);
        const nextExtra = JSON.stringify(item.extraFiles ?? []);

        if (
          prevHash === item.contentHash &&
          prevExtra === nextExtra &&
          existing.name === item.name
        ) {
          if (
            existing.source !== 'folder' ||
            existing.contentHash !== item.contentHash ||
            existing.connectorContent !== item.connectorContent
          ) {
            current[idx] = {
              ...existing,
              connectorContent: item.connectorContent,
              connectorScripts: nextScripts,
              source: 'folder',
              contentHash: item.contentHash,
              extraFiles: item.extraFiles,
              syncState: existing.syncState ?? {},
            };
            touched = true;
          }
          unchanged += 1;
        } else {
          current[idx] = {
            ...existing,
            name: item.name,
            description: item.description || existing.description,
            connectorContent: item.connectorContent,
            connectorScripts: nextScripts,
            source: 'folder',
            contentHash: item.contentHash,
            extraFiles: item.extraFiles,
            syncState: existing.syncState ?? {},
            updatedAt: now,
          };
          updated += 1;
          touched = true;
        }
      } else {
        current.push({
          id: crypto.randomUUID(),
          kind: 'connector',
          name: item.name,
          description: item.description,
          connectorContent: item.connectorContent,
          connectorScripts: nextScripts,
          source: 'folder',
          contentHash: item.contentHash,
          extraFiles: item.extraFiles,
          syncState: {},
          installedAccountIds: [],
          createdAt: now,
          updatedAt: now,
        });
        added += 1;
        touched = true;
      }
    }

    if (touched) {
      this.data.extensions = current;
      this.persist();
    }
    return { added, updated, unchanged };
  }

  recordExtensionSyncSent(
    extensionIds: string[],
    accountId: string,
    sentAt = Date.now()
  ): void {
    if (extensionIds.length === 0) return;
    const idSet = new Set(extensionIds);
    let changed = false;
    this.data.extensions = (this.data.extensions ?? []).map((ext) => {
      if (!idSet.has(ext.id)) return ext;
      changed = true;
      const hash = ext.contentHash || computeExtensionHash(ext);
      return {
        ...ext,
        installedAccountIds: Array.from(
          new Set([...ext.installedAccountIds, accountId])
        ),
        syncState: {
          ...(ext.syncState ?? {}),
          [accountId]: {
            hash,
            sentAt,
            confirmed: false,
          },
        },
        updatedAt: sentAt,
      };
    });
    if (changed) this.persist();
  }

  setExtensionSyncConfirmed(
    extensionId: string,
    accountId: string,
    confirmed: boolean
  ): void {
    let changed = false;
    const now = Date.now();
    this.data.extensions = (this.data.extensions ?? []).map((ext) => {
      if (ext.id !== extensionId) return ext;
      changed = true;
      const hash = ext.contentHash || computeExtensionHash(ext);
      const prev = ext.syncState?.[accountId];
      return {
        ...ext,
        installedAccountIds: confirmed
          ? Array.from(new Set([...ext.installedAccountIds, accountId]))
          : ext.installedAccountIds,
        syncState: {
          ...(ext.syncState ?? {}),
          [accountId]: {
            hash: prev?.hash ?? hash,
            sentAt: prev?.sentAt ?? now,
            confirmed,
          },
        },
        updatedAt: now,
      };
    });
    if (changed) this.persist();
  }

  importConfig(jsonText: string): { ok: boolean; count?: number; error?: string } {
    try {
      const parsed = JSON.parse(jsonText) as {
        accounts?: Partial<Account>[];
        settings?: Partial<AppSettings>;
        extensions?: SharedExtension[];
      };
      if (!Array.isArray(parsed.accounts)) {
        return { ok: false, error: '配置文件中缺少 accounts 数组' };
      }
      const imported: Account[] = parsed.accounts.map((item, idx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : crypto.randomUUID(),
        name: typeof item.name === 'string' && item.name ? item.name : `Muse ${idx + 1}`,
        url: typeof item.url === 'string' && item.url ? item.url : DEFAULT_SETTINGS.defaultUrl,
        color: (item.color as Account['color']) ?? 'sage',
        avatarText:
          typeof item.avatarText === 'string' && item.avatarText
            ? item.avatarText.slice(0, 2)
            : String(idx + 1),
        avatarUrl: typeof item.avatarUrl === 'string' ? item.avatarUrl : undefined,
        accentHexLight:
          typeof item.accentHexLight === 'string' ? item.accentHexLight : undefined,
        accentHexDark:
          typeof item.accentHexDark === 'string' ? item.accentHexDark : undefined,
        customAccent: Boolean(item.customAccent),
        scheduledTasks: Array.isArray(item.scheduledTasks)
          ? item.scheduledTasks
          : undefined,
        customName: Boolean(item.customName),
        customAvatar: Boolean(item.customAvatar),
        note: typeof item.note === 'string' ? item.note : '',
        pinned: Boolean(item.pinned),
        proxyUrl: typeof item.proxyUrl === 'string' ? item.proxyUrl : '',
        zoomFactor: typeof item.zoomFactor === 'number' ? item.zoomFactor : 1,
        muted: Boolean(item.muted),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now() + idx,
      }));
      this.data.accounts = imported;
      if (parsed.settings && typeof parsed.settings === 'object') {
        this.data.settings = { ...this.data.settings, ...parsed.settings };
      }
      if (Array.isArray(parsed.extensions)) {
        this.data.extensions = parsed.extensions
          .filter(
            (e): e is SharedExtension =>
              Boolean(
                e &&
                  typeof e === 'object' &&
                  e.id &&
                  isValidExtensionKind(e.kind) &&
                  e.name
              )
          )
          .map((e) => normalizeExtension(e));
      }
      this.data.activeAccountId = imported[0]?.id ?? null;
      this.data.split = {
        ...DEFAULT_SPLIT,
        primaryId: imported[0]?.id ?? null,
        secondaryId: imported[1]?.id ?? null,
      };
      this.persist();
      return { ok: true, count: imported.length };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'JSON 解析失败',
      };
    }
  }
}
