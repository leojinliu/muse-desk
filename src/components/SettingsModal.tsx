import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderArchive,
  FolderOpen,
  Lock,
  MoonStar,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, ProxyTestResult, ThemeMode, UpdateState } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  appVersion: string;
  totalMemoryMB: number;
  updateState: UpdateState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  onHibernateInactive: () => Promise<void>;
  onCheckUpdates: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onInstallUpdate: () => void;
}

function formatSpeed(bytesPerSecond?: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '';
  if (bytesPerSecond >= 1024 * 1024) {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
  }
  return `${Math.round(bytesPerSecond / 1024)} KB/s`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  appVersion,
  totalMemoryMB,
  updateState,
  onClose,
  onUpdateSettings,
  onHibernateInactive,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
}) => {
  const [shortcutDraft, setShortcutDraft] = useState(settings.globalShortcut);
  const [proxyDraft, setProxyDraft] = useState(settings.globalProxyUrl);
  const [defaultUrlDraft, setDefaultUrlDraft] = useState(settings.defaultUrl);
  const [skillSourceDirDraft, setSkillSourceDirDraft] = useState(
    settings.skillSourceDir ?? ''
  );
  const [connectorSourceDirDraft, setConnectorSourceDirDraft] = useState(
    settings.connectorSourceDir ?? ''
  );
  const [pinDraft, setPinDraft] = useState('');
  const [testingProxy, setTestingProxy] = useState(false);
  const [proxyResult, setProxyResult] = useState<ProxyTestResult | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setShortcutDraft(settings.globalShortcut);
    setProxyDraft(settings.globalProxyUrl);
    setDefaultUrlDraft(settings.defaultUrl);
    setSkillSourceDirDraft(settings.skillSourceDir ?? '');
    setConnectorSourceDirDraft(settings.connectorSourceDir ?? '');
  }, [
    open,
    settings.globalShortcut,
    settings.globalProxyUrl,
    settings.defaultUrl,
    settings.skillSourceDir,
    settings.connectorSourceDir,
  ]);

  if (!open) return null;

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2500);
  };

  const handleSaveSkillSourceDir = async (dirValue = skillSourceDirDraft) => {
    const trimmed = dirValue.trim();
    const res = await onUpdateSettings({ skillSourceDir: trimmed });
    if (res.ok) {
      showFeedback(trimmed ? '技能源文件夹路径已保存' : '已清空技能源文件夹路径');
    } else {
      setFeedback(res.error || '保存失败');
    }
  };

  const handlePickSkillSourceDir = async () => {
    const picked = await window.museDesk.pickSkillSourceDir();
    if (!picked) return;
    setSkillSourceDirDraft(picked);
    await handleSaveSkillSourceDir(picked);
  };

  const handleSaveConnectorSourceDir = async (
    dirValue = connectorSourceDirDraft
  ) => {
    const trimmed = dirValue.trim();
    const res = await onUpdateSettings({ connectorSourceDir: trimmed });
    if (res.ok) {
      showFeedback(
        trimmed ? '连接器源文件夹路径已保存' : '已清空连接器源文件夹路径'
      );
    } else {
      setFeedback(res.error || '保存失败');
    }
  };

  const handlePickConnectorSourceDir = async () => {
    const picked = await window.museDesk.pickConnectorSourceDir();
    if (!picked) return;
    setConnectorSourceDirDraft(picked);
    await handleSaveConnectorSourceDir(picked);
  };

  const handleSaveNetworkAndShortcut = async () => {
    const res = await onUpdateSettings({
      globalShortcut: shortcutDraft.trim(),
      globalProxyUrl: proxyDraft.trim(),
      defaultUrl: defaultUrlDraft.trim() || 'https://muse.ai',
    });
    if (res.ok) {
      setFeedback('设置已保存并生效');
      setTimeout(() => setFeedback(null), 2500);
    } else {
      setFeedback(res.error || '保存失败');
    }
  };

  const handleExport = async () => {
    const json = await window.museDesk.exportConfig();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `musedesk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await window.museDesk.importConfig(text);
    setFeedback(
      res.ok ? `已成功导入 ${res.count ?? 0} 个账号配置` : res.error || '导入失败'
    );
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] max-h-[86vh] flex flex-col rounded-[22px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-editorial text-[19px] text-[var(--wf-ink)]">
              Muse<em className="italic text-[var(--wf-accent)]">Desk</em> 偏好设置
            </h2>
            <p className="text-[11.5px] text-[var(--wf-secondary)] mt-0.5">
              在线更新、外观材质、后台预热、代理测速与隐私安全
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wf-press w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Software Updates */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
                软件更新
              </h3>
              <span className="text-[11px] tabular-nums text-[var(--wf-tertiary)]">
                当前版本 v{appVersion}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 py-1">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-editorial text-[15.5px] text-[var(--wf-ink)]">
                    {updateState.status === 'checking'
                      ? '正在检查新版本…'
                      : updateState.status === 'available'
                        ? `发现新版本 v${updateState.latestVersion}`
                        : updateState.status === 'downloading'
                          ? `正在下载更新 (${updateState.downloadPercent ?? 0}%)`
                          : updateState.status === 'downloaded'
                            ? `v${updateState.latestVersion} 已下载就绪`
                            : updateState.status === 'up-to-date'
                              ? '当前已是最新版本'
                              : updateState.status === 'error'
                                ? '检查更新失败'
                                : `MuseDesk v${appVersion}`}
                  </span>
                  {updateState.status === 'up-to-date' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--wf-accent)] shrink-0" />
                  )}
                  {(updateState.status === 'available' ||
                    updateState.status === 'downloaded') && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">
                      NEW
                    </span>
                  )}
                </div>
                {updateState.status === 'error' && updateState.errorMessage && (
                  <p className="text-[11px] text-[var(--wf-flag)] mt-0.5 break-all">
                    {updateState.errorMessage}
                  </p>
                )}
              </div>

              <div className="shrink-0 flex items-center gap-1.5">
                {updateState.status === 'available' && (
                  <button
                    type="button"
                    onClick={() => void onDownloadUpdate()}
                    className="wf-press h-8 px-3.5 rounded-full text-[12px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1.5"
                  >
                    {updateState.canAutoInstall ? (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        立即下载更新
                      </>
                    ) : (
                      <>
                        <ExternalLink className="w-3.5 h-3.5" />
                        前往下载新版
                      </>
                    )}
                  </button>
                )}

                {updateState.status === 'downloaded' && (
                  <button
                    type="button"
                    onClick={onInstallUpdate}
                    className="wf-press h-8 px-3.5 rounded-full text-[12px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1.5"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    立即重启并安装
                  </button>
                )}

                {(updateState.status === 'idle' ||
                  updateState.status === 'up-to-date' ||
                  updateState.status === 'error' ||
                  updateState.status === 'checking') && (
                  <button
                    type="button"
                    disabled={updateState.status === 'checking'}
                    onClick={() => void onCheckUpdates()}
                    className="wf-press h-8 px-3.5 rounded-full text-[12px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        updateState.status === 'checking' ? 'animate-spin' : ''
                      }`}
                    />
                    {updateState.status === 'checking' ? '检查中…' : '检查更新'}
                  </button>
                )}
              </div>
            </div>

            {updateState.status === 'downloading' && (
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-[var(--wf-well)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--wf-accent)] transition-all duration-200"
                    style={{ width: `${updateState.downloadPercent ?? 0}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-[var(--wf-tertiary)] tabular-nums">
                  <span>{formatSpeed(updateState.bytesPerSecond)}</span>
                  <span>{updateState.downloadPercent ?? 0}%</span>
                </div>
              </div>
            )}

            {updateState.releaseNotes &&
              (updateState.status === 'available' ||
                updateState.status === 'downloading' ||
                updateState.status === 'downloaded' ||
                updateState.status === 'up-to-date') && (
                <div className="p-3 rounded-xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--wf-ink)]">
                      v{updateState.latestVersion || updateState.currentVersion} 更新内容
                    </span>
                    <button
                      type="button"
                      onClick={() => window.museDesk.openReleasesPage(updateState.releaseUrl)}
                      className="inline-flex items-center gap-1 text-[10.5px] text-[var(--wf-accent)] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      查看发布页
                    </button>
                  </div>
                  <div className="text-[11.5px] text-[var(--wf-secondary)] whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed select-text">
                    {updateState.releaseNotes}
                  </div>
                </div>
              )}

            {updateState.status === 'error' && (
              <button
                type="button"
                onClick={() => window.museDesk.openReleasesPage()}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--wf-accent)] hover:underline"
              >
                <ExternalLink className="w-3 h-3" />
                在浏览器中打开 GitHub Releases
              </button>
            )}

            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="text-[12.5px] text-[var(--wf-ink)]">
                启动时自动检查更新
              </span>
              <input
                type="checkbox"
                checked={settings.autoCheckUpdates}
                onChange={(e) =>
                  void onUpdateSettings({ autoCheckUpdates: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--wf-accent)]"
              />
            </label>
          </section>

          {/* Appearance */}
          <section className="space-y-3 pt-4 border-t border-[var(--wf-hairline)]">
            <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
              外观与材质
            </h3>

            {/* Warm Folio Segmented Well Capsule */}
            <div className="p-1 rounded-full bg-[var(--wf-well)] grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'light', label: '浅色纸感' },
                  { id: 'dark', label: '深色浓缩' },
                  { id: 'system', label: '跟随系统' },
                ] as { id: ThemeMode; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void onUpdateSettings({ theme: item.id })}
                  className={`h-8 rounded-full text-[12.5px] transition-all ${
                    settings.theme === item.id
                      ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-semibold shadow-xs'
                      : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[12px] text-[var(--wf-secondary)] mb-1">
                新建账号默认网址
              </label>
              <input
                type="text"
                value={defaultUrlDraft}
                onChange={(e) => setDefaultUrlDraft(e.target.value)}
                className="w-full h-9 px-3.5 rounded-xl bg-[var(--wf-well)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
              />
            </div>

            <div className="flex items-center justify-between py-1 gap-3">
              <label className="flex-1 flex items-center justify-between cursor-pointer">
                <div>
                  <div className="text-[12.5px] text-[var(--wf-ink)]">
                    随 Muse 头像自动适配强调色
                  </div>
                  <div className="text-[11px] text-[var(--wf-tertiary)]">
                    根据当前角色立绘主色调动态切换书签丝带与点缀色（手动默认色账号保持预设色）
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.dynamicAccent}
                  onChange={(e) => void onUpdateSettings({ dynamicAccent: e.target.checked })}
                  className="w-4 h-4 accent-[var(--wf-accent)] shrink-0 ml-3"
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  await window.museDesk.resetAccountsAutoAccent();
                  if (!settings.dynamicAccent) {
                    await onUpdateSettings({ dynamicAccent: true });
                  }
                  showFeedback('已将全部账号恢复为从头像自动取色');
                }}
                title="清除预置账号的手动默认色，改为自动从头像提取主题色"
                className="wf-press shrink-0 h-7.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3 text-[var(--wf-accent)]" />
                改回自动取色
              </button>
            </div>

            <label className="flex items-center justify-between py-1 cursor-pointer">
              <div>
                <div className="text-[12.5px] text-[var(--wf-ink)]">
                  Windows 11 云母半透明材质 (Mica)
                </div>
                <div className="text-[11px] text-[var(--wf-tertiary)]">
                  让暖纸侧边栏与标题栏柔和透出桌面壁纸色调
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.enableMica}
                onChange={(e) => void onUpdateSettings({ enableMica: e.target.checked })}
                className="w-4 h-4 accent-[var(--wf-accent)]"
              />
            </label>
          </section>

          {/* Skill Source Folder */}
          <section className="space-y-2.5 pt-4 border-t border-[var(--wf-hairline)]">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
                技能源文件夹
              </h3>
              <p className="text-[11px] text-[var(--wf-tertiary)] mt-0.5">
                每个含 SKILL.md 的子文件夹识别为一个技能（子文件夹名 = 技能名），供共享中心扫描并增量同步
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={skillSourceDirDraft}
                onChange={(e) => setSkillSourceDirDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveSkillSourceDir();
                  }
                }}
                placeholder="输入本地技能源文件夹路径，或点击右侧选择…"
                className="flex-1 h-9 px-3.5 rounded-xl bg-[var(--wf-well)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
              />
              <button
                type="button"
                onClick={() => void handlePickSkillSourceDir()}
                className="wf-press shrink-0 h-9 px-3.5 rounded-full text-[12px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                浏览…
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSkillSourceDir()}
                className="wf-press shrink-0 h-9 px-4 rounded-full text-[12px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)]"
              >
                保存
              </button>
            </div>
          </section>

          {/* Connector Source Folder */}
          <section className="space-y-2.5 pt-4 border-t border-[var(--wf-hairline)]">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
                连接器源文件夹
              </h3>
              <p className="text-[11px] text-[var(--wf-tertiary)] mt-0.5">
                每个含 CONNECTOR.md 的子文件夹识别为一个连接器（连同 bin/ 下文本脚本一并增量同步，不同步任何凭证）
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={connectorSourceDirDraft}
                onChange={(e) => setConnectorSourceDirDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveConnectorSourceDir();
                  }
                }}
                placeholder="输入本地连接器源文件夹路径，或点击右侧选择…"
                className="flex-1 h-9 px-3.5 rounded-xl bg-[var(--wf-well)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
              />
              <button
                type="button"
                onClick={() => void handlePickConnectorSourceDir()}
                className="wf-press shrink-0 h-9 px-3.5 rounded-full text-[12px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                浏览…
              </button>
              <button
                type="button"
                onClick={() => void handleSaveConnectorSourceDir()}
                className="wf-press shrink-0 h-9 px-4 rounded-full text-[12px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)]"
              >
                保存
              </button>
            </div>
          </section>

          {/* Speed & Memory Optimization */}
          <section className="space-y-3 pt-4 border-t border-[var(--wf-hairline)]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
                  加载速度与内存休眠
                </h3>
                {totalMemoryMB > 0 && (
                  <p className="text-[11px] text-[var(--wf-tertiary)] tabular-nums mt-0.5">
                    当前活跃账号合计占用约 {totalMemoryMB} MB
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void onHibernateInactive()}
                className="wf-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)]"
              >
                <MoonStar className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                立即休眠后台账号
              </button>
            </div>

            <label className="flex items-center justify-between py-1 cursor-pointer">
              <div>
                <div className="text-[12.5px] text-[var(--wf-ink)]">
                  后台静默预热其他账号（推荐）
                </div>
                <div className="text-[11px] text-[var(--wf-tertiary)]">
                  打开主号后自动在后台预载其余 Muse 账号，首次切换秒开不等待
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.preloadAccounts}
                onChange={(e) =>
                  void onUpdateSettings({ preloadAccounts: e.target.checked })
                }
                className="w-4 h-4 accent-[var(--wf-accent)]"
              />
            </label>

            <div className="flex items-center justify-between py-1">
              <span className="text-[12.5px] text-[var(--wf-ink)]">
                自动休眠闲置账号（已置顶账号除外）
              </span>
              <select
                value={settings.autoHibernateMinutes}
                onChange={(e) =>
                  void onUpdateSettings({ autoHibernateMinutes: Number(e.target.value) })
                }
                className="h-8 px-3 rounded-full bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
              >
                <option value={0}>关闭</option>
                <option value={15}>15 分钟</option>
                <option value={30}>30 分钟</option>
                <option value={60}>60 分钟</option>
              </select>
            </div>
          </section>

          {/* Desktop & Proxy */}
          <section className="space-y-3 pt-4 border-t border-[var(--wf-hairline)]">
            <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
              桌面行为与全局代理
            </h3>

            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="text-[12.5px] text-[var(--wf-ink)]">
                关闭窗口时最小化到系统托盘
              </span>
              <input
                type="checkbox"
                checked={settings.minimizeToTray}
                onChange={(e) => void onUpdateSettings({ minimizeToTray: e.target.checked })}
                className="w-4 h-4 accent-[var(--wf-accent)]"
              />
            </label>

            <label className="flex items-center justify-between py-1 cursor-pointer">
              <span className="text-[12.5px] text-[var(--wf-ink)]">
                静音后台账号未读红点提醒
              </span>
              <input
                type="checkbox"
                checked={settings.muteNotifications}
                onChange={(e) => void onUpdateSettings({ muteNotifications: e.target.checked })}
                className="w-4 h-4 accent-[var(--wf-accent)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] text-[var(--wf-secondary)] mb-1">
                  全局唤出快捷键
                </label>
                <input
                  type="text"
                  value={shortcutDraft}
                  onChange={(e) => setShortcutDraft(e.target.value)}
                  placeholder="Alt+Shift+M"
                  className="w-full h-9 px-3.5 rounded-xl bg-[var(--wf-well)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[12px] text-[var(--wf-secondary)]">
                    全局默认代理（留空走系统）
                  </label>
                  <button
                    type="button"
                    disabled={testingProxy}
                    onClick={async () => {
                      setTestingProxy(true);
                      try {
                        const res = await window.museDesk.testProxy(proxyDraft);
                        setProxyResult(res);
                      } finally {
                        setTestingProxy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--wf-accent)] hover:underline disabled:opacity-50"
                  >
                    <Activity className="w-3 h-3" />
                    {testingProxy ? '测速中…' : '测速'}
                  </button>
                </div>
                <input
                  type="text"
                  value={proxyDraft}
                  onChange={(e) => {
                    setProxyDraft(e.target.value);
                    setProxyResult(null);
                  }}
                  placeholder="http://127.0.0.1:7890"
                  className="w-full h-9 px-3.5 rounded-xl bg-[var(--wf-well)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
                {proxyResult && (
                  <p
                    className={`text-[10.5px] mt-1 ${
                      proxyResult.ok ? 'text-[var(--wf-accent)]' : 'text-[var(--wf-flag)]'
                    }`}
                  >
                    {proxyResult.ok
                      ? `✓ ${proxyResult.latencyMs}ms${proxyResult.region ? ` · ${proxyResult.region}` : ''}${proxyResult.ip ? ` (${proxyResult.ip})` : ''}`
                      : `✗ ${proxyResult.error || '连接失败'}`}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11.5px] text-[var(--wf-accent)]">{feedback ?? ''}</span>
              <button
                type="button"
                onClick={() => void handleSaveNetworkAndShortcut()}
                className="wf-press h-8 px-4 rounded-full text-[12px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)]"
              >
                应用网络与快捷键设置
              </button>
            </div>
          </section>

          {/* Privacy Lock */}
          <section className="space-y-3 pt-4 border-t border-[var(--wf-hairline)]">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
                隐私锁保护 (PIN)
              </h3>
              {settings.pinHash && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--wf-accent)]">
                  <Lock className="w-3 h-3" />
                  已启用
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="password"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder={settings.pinHash ? '输入新 PIN 密码以修改…' : '设置锁屏 PIN 密码…'}
                className="flex-1 h-9 px-3.5 rounded-xl bg-[var(--wf-well)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
              />
              <button
                type="button"
                disabled={!pinDraft.trim()}
                onClick={async () => {
                  await window.museDesk.setPin(pinDraft);
                  setPinDraft('');
                  setFeedback('隐私锁 PIN 已保存');
                }}
                className="wf-press h-9 px-4 rounded-full text-[12px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] disabled:opacity-40"
              >
                {settings.pinHash ? '更新 PIN' : '启用锁屏'}
              </button>
              {settings.pinHash && (
                <button
                  type="button"
                  onClick={async () => {
                    await window.museDesk.clearPin();
                    setFeedback('隐私锁已关闭');
                  }}
                  className="wf-press h-9 px-3.5 rounded-full text-[12px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-flag)]/12 hover:text-[var(--wf-flag)] text-[var(--wf-secondary)]"
                >
                  清除
                </button>
              )}
            </div>

            {settings.pinHash && (
              <div className="flex items-center justify-between py-1">
                <span className="text-[12.5px] text-[var(--wf-ink)]">
                  电脑空闲自动锁定
                </span>
                <select
                  value={settings.autoLockMinutes}
                  onChange={(e) =>
                    void onUpdateSettings({ autoLockMinutes: Number(e.target.value) })
                  }
                  className="h-8 px-3 rounded-full bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                >
                  <option value={0}>关闭</option>
                  <option value={5}>5 分钟</option>
                  <option value={15}>15 分钟</option>
                  <option value={30}>30 分钟</option>
                </select>
              </div>
            )}
          </section>

          {/* Backup */}
          <section className="space-y-2.5 pt-4 border-t border-[var(--wf-hairline)]">
            <h3 className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--wf-accent)]">
              配置备份与整机迁移
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleExport()}
                className="wf-press flex-1 h-9 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[12px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                导出配置 JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="wf-press flex-1 h-9 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[12px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                导入配置 JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await window.museDesk.backupEnvironment();
                  if (res.ok) setFeedback(`完整环境已备份至 ${res.path}`);
                  else if (res.error) setFeedback(res.error);
                }}
                className="wf-press flex-1 h-9 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[12px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <Archive className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                打包完整环境 (.zip，含登录态)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await window.museDesk.restoreEnvironment();
                  if (res.error) setFeedback(res.error);
                }}
                className="wf-press flex-1 h-9 rounded-full bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[12px] font-medium text-[var(--wf-ink)] flex items-center justify-center gap-1.5"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                从 .zip 恢复环境
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
