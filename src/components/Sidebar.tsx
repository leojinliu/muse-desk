import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Columns2,
  Moon,
  MoonStar,
  MoreHorizontal,
  Pin,
  Plus,
  Settings,
  Sun,
  SunMoon,
  VolumeX,
} from 'lucide-react';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import type {
  Account,
  AccountRuntimeState,
  SplitState,
  ThemeMode,
} from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

interface SidebarProps {
  accounts: Account[];
  runtime: Record<string, AccountRuntimeState>;
  activeAccountId: string | null;
  split: SplitState;
  collapsed: boolean;
  theme: ThemeMode;
  totalMemoryMB: number;
  hasUpdateAvailable: boolean;
  onSelectAccount: (id: string) => void;
  onOpenInSplit: (id: string) => void;
  onReorderAccounts: (orderedIds: string[]) => void;
  onAddAccount: () => void;
  onHibernateInactive: () => void;
  onSetTheme: (mode: ThemeMode) => void;
  onOpenSettings: () => void;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const Sidebar: React.FC<SidebarProps> = ({
  accounts,
  runtime,
  activeAccountId,
  split,
  collapsed,
  theme,
  totalMemoryMB,
  hasUpdateAvailable,
  onSelectAccount,
  onOpenInSplit,
  onReorderAccounts,
  onAddAccount,
  onHibernateInactive,
  onSetTheme,
  onOpenSettings,
}) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const hasCooldown = accounts.some(
    (a) => typeof a.cooldownUntil === 'number' && a.cooldownUntil > now
  );

  useEffect(() => {
    if (!hasCooldown) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasCooldown]);

  const activeCount = Object.values(runtime).filter(
    (r) => r.status === 'active' || r.status === 'loading'
  ).length;

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const ids = accounts.map((a) => a.id);
    const fromIdx = ids.indexOf(dragId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx !== -1 && toIdx !== -1) {
      ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, dragId);
      onReorderAccounts(ids);
    }
    setDragId(null);
    setDragOverId(null);
  };

  return (
    <aside
      className={`shrink-0 flex flex-col justify-between pb-3 transition-[width] duration-200 ease-out ${
        collapsed ? 'w-[74px] px-2' : 'w-[258px] px-3'
      }`}
    >
      {/* Editorial Masthead + Companion Cards */}
      <div className="flex flex-col min-h-0 flex-1">
        <div
          className={`flex items-end mb-3 ${
            collapsed ? 'justify-center pt-1' : 'justify-between px-1.5 pt-0.5'
          }`}
        >
          {collapsed ? (
            <div
              className="w-9 h-9 rounded-[12px] bg-[var(--wf-accent)] text-[var(--wf-page)] font-editorial text-[17px] flex items-center justify-center shadow-xs"
              title="MuseDesk"
            >
              M
            </div>
          ) : (
            <>
              <div className="min-w-0">
                <div className="text-[9.5px] font-semibold uppercase tracking-[1.4px] text-[var(--wf-accent)] leading-none mb-1">
                  COMPANION STUDIO
                </div>
                <div className="font-editorial text-[21px] leading-none tracking-[-0.02em] text-[var(--wf-ink)]">
                  Muse<em className="italic text-[var(--wf-accent)]">Desk</em>
                </div>
              </div>
              <span
                title="当前内存中活跃的账号数"
                className="text-[10.5px] font-medium tabular-nums px-2 py-0.5 rounded-full bg-[var(--wf-chip)] text-[var(--wf-secondary)]"
              >
                {activeCount}/{accounts.length} 在线
              </span>
            </>
          )}
        </div>

        {/* Hero Companion Cards */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-1.5">
          {accounts.map((acct, index) => {
            const rt = runtime[acct.id];
            const swatch = EDITORIAL_SWATCHES[acct.color] ?? EDITORIAL_SWATCHES.sage;
            const isPrimary = split.enabled
              ? split.primaryId === acct.id
              : activeAccountId === acct.id;
            const isSecondary = split.enabled && split.secondaryId === acct.id;
            const isSelected = isPrimary || isSecondary;
            const isFocused = split.enabled
              ? (split.focusedPane === 'primary' && isPrimary) ||
                (split.focusedPane === 'secondary' && isSecondary)
              : isPrimary;

            const statusColor =
              rt?.status === 'active'
                ? '#2F855A'
                : rt?.status === 'loading'
                  ? '#3FA9E0'
                  : rt?.status === 'error'
                    ? '#E5484D'
                    : '#9A9488';

            return (
              <div
                key={acct.id}
                draggable
                onDragStart={() => setDragId(acct.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverId !== acct.id) setDragOverId(acct.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === acct.id) setDragOverId(null);
                }}
                onDrop={() => handleDrop(acct.id)}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
                onClick={() => onSelectAccount(acct.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  window.museDesk.showAccountContextMenu(acct.id);
                }}
                title={
                  collapsed
                    ? `${acct.name}${index < 9 ? ` (Ctrl+${index + 1})` : ''}`
                    : `${acct.name} · 右键更多操作`
                }
                className={`group relative flex items-center cursor-pointer transition-all duration-150 ${
                  collapsed ? 'justify-center py-2 px-1' : 'gap-3 px-3 py-3'
                } ${
                  isSelected
                    ? 'rounded-[16px] bg-[var(--wf-page)] shadow-[var(--wf-shadow-card)] border border-[var(--wf-hairline)]'
                    : 'rounded-[15px] border border-transparent hover:bg-[var(--wf-page)]/55 hover:border-[var(--wf-hairline)]'
                } ${
                  dragOverId === acct.id ? 'ring-2 ring-[var(--wf-accent)]/50' : ''
                }`}
              >
                {/* Warm Folio V-notch bookmark ribbon on active card */}
                {isSelected && !collapsed && (
                  <svg
                    viewBox="0 0 12 18"
                    className="absolute -top-[1px] right-3.5 w-2.5 h-3.5 pointer-events-none"
                    style={{ opacity: isFocused ? 1 : 0.45 }}
                    aria-hidden="true"
                  >
                    <path d="M0 0H12V17L6 12.5L0 17V0Z" fill={swatch.hex} />
                  </svg>
                )}

                {/* Framed 52x52 Hero Muse Portrait */}
                <div className="relative shrink-0">
                  {acct.avatarUrl ? (
                    <img
                      src={acct.avatarUrl}
                      alt={acct.name}
                      className={`rounded-[13px] object-cover ring-2 ring-[var(--wf-page)] bg-[var(--wf-well)] shadow-xs transition-transform duration-150 group-hover:scale-[1.03] ${
                        collapsed ? 'w-10 h-10' : 'w-[50px] h-[50px]'
                      }`}
                    />
                  ) : (
                    <DefaultMuseAvatar
                      color={acct.color}
                      size={collapsed ? 40 : 50}
                      className="rounded-[13px] ring-2 ring-[var(--wf-page)] shadow-xs transition-transform duration-150 group-hover:scale-[1.03]"
                    />
                  )}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[var(--wf-canvas)] ${
                      rt?.status === 'loading' ? 'animate-pulse' : ''
                    }`}
                    style={{ backgroundColor: statusColor }}
                  />
                  {rt?.hasUnread && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--wf-flag)] ring-2 ring-[var(--wf-canvas)]" />
                  )}
                </div>

                {!collapsed && (
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 pr-2">
                      <span className="font-editorial text-[16px] leading-snug text-[var(--wf-ink)] truncate">
                        {acct.name}
                      </span>
                      {acct.pinned && (
                        <Pin className="w-2.5 h-2.5 text-[var(--wf-tertiary)] shrink-0" />
                      )}
                      {acct.muted && (
                        <VolumeX className="w-2.5 h-2.5 text-[var(--wf-flag)] shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] mt-0.5 truncate">
                      {isPrimary && split.enabled && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9.5px] font-semibold bg-[var(--wf-accent-soft)] text-[var(--wf-accent)] shrink-0">
                          左屏
                        </span>
                      )}
                      {isSecondary && split.enabled && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9.5px] font-semibold bg-[#3FA9E0]/15 text-[#3FA9E0] shrink-0">
                          右屏
                        </span>
                      )}
                      {rt?.authExpired && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9.5px] font-medium bg-[var(--wf-flag)]/12 text-[var(--wf-flag)] shrink-0">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          需重登
                        </span>
                      )}
                      {acct.cooldownUntil && acct.cooldownUntil > now ? (
                        <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#3FA9E0] tabular-nums shrink-0">
                          <Clock className="w-2.5 h-2.5" />
                          {formatRemaining(acct.cooldownUntil - now)}
                        </span>
                      ) : rt?.memoryMB ? (
                        <span className="text-[10.5px] tabular-nums text-[var(--wf-tertiary)] shrink-0">
                          {rt.memoryMB} MB
                        </span>
                      ) : (
                        <span className="text-[10.5px] text-[var(--wf-tertiary)] shrink-0">
                          待机
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <span className="text-[11px] text-[var(--wf-secondary)] truncate">
                        {acct.note || extractHost(rt?.currentUrl || acct.url)}
                      </span>

                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                        {accounts.length > 1 && !isSecondary && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenInSplit(acct.id);
                            }}
                            title="在右侧分屏打开"
                            className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--wf-tertiary)] hover:text-[var(--wf-accent)] hover:bg-[var(--wf-well)]"
                          >
                            <Columns2 className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            window.museDesk.showAccountContextMenu(acct.id);
                          }}
                          title="更多操作"
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Structured Studio Dock */}
      <div className="pt-3 mt-2 border-t border-[var(--wf-hairline)] flex flex-col gap-2">
        {!collapsed && (
          <button
            type="button"
            onClick={onHibernateInactive}
            title="休眠所有非当前显示的后台账号"
            className="wf-press h-8 px-3 rounded-full bg-[var(--wf-well)]/85 hover:bg-[var(--wf-well)] border border-[var(--wf-hairline)] flex items-center justify-between text-[11.5px] font-medium text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <MoonStar className="w-3.5 h-3.5 text-[var(--wf-accent)] shrink-0" />
              <span>休眠后台账号</span>
            </span>
            <span className="tabular-nums text-[10.5px] text-[var(--wf-tertiary)]">
              {totalMemoryMB > 0 ? `${totalMemoryMB} MB` : '省电模式'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onAddAccount}
          title="添加 Muse 账号 (Ctrl+N)"
          className={`wf-press h-9.5 rounded-full flex items-center justify-center gap-1.5 text-[12.5px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] shadow-xs ${
            collapsed ? 'w-full px-0' : 'px-4'
          }`}
        >
          <Plus className="w-4 h-4" />
          {!collapsed && <span>添加新 Muse</span>}
        </button>

        {/* Warm Folio Floating Segmented Capsule Dock */}
        <div
          className={`flex items-center gap-1.5 ${
            collapsed ? 'flex-col' : 'justify-between'
          }`}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() =>
                onSetTheme(
                  theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light'
                )
              }
              title="切换主题"
              className="wf-press w-full h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] bg-[var(--wf-well)]"
            >
              {theme === 'light' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : theme === 'dark' ? (
                <Moon className="w-3.5 h-3.5" />
              ) : (
                <SunMoon className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <div className="flex-1 p-0.5 rounded-full bg-[var(--wf-well)] border border-[var(--wf-hairline)] grid grid-cols-3 gap-0.5">
              {(
                [
                  { id: 'light', icon: Sun, title: '浅色' },
                  { id: 'dark', icon: Moon, title: '深色' },
                  { id: 'system', icon: SunMoon, title: '跟随系统' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSetTheme(item.id)}
                    title={item.title}
                    className={`h-7 rounded-full flex items-center justify-center gap-1 text-[11px] transition-all ${
                      active
                        ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs'
                        : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{item.id === 'light' ? '浅' : item.id === 'dark' ? '深' : '系'}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            title={
              hasUpdateAvailable
                ? '发现新版本，点击前往设置更新 (Ctrl+,)'
                : '应用设置 (Ctrl+,)'
            }
            className={`wf-press relative h-8 rounded-full flex items-center justify-center bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] ${
              collapsed ? 'w-full' : 'w-9 shrink-0'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            {hasUpdateAvailable && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--wf-accent)] ring-2 ring-[var(--wf-canvas)]" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
};
