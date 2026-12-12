import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ImagePlus,
  Pin,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ACCENT_LIST, URL_PRESETS } from '../constants';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import type { AccentColorKey, Account, AccountDraft, ProxyTestResult } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

interface AccountModalProps {
  open: boolean;
  editingAccount: Account | null;
  defaultUrl: string;
  nextIndex: number;
  onClose: () => void;
  onSave: (draft: AccountDraft, editingId?: string) => Promise<void>;
}

function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('无法解析图片'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 不可用'));
          return;
        }
        const scale = Math.max(96 / img.width, 96 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (96 - w) / 2, (96 - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  editingAccount,
  defaultUrl,
  nextIndex,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [url, setUrl] = useState(defaultUrl);
  const [color, setColor] = useState<AccentColorKey>('sage');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);
  const [customName, setCustomName] = useState(false);
  const [customAvatar, setCustomAvatar] = useState(false);
  const [customAccent, setCustomAccent] = useState(false);
  const [note, setNote] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingProxy, setTestingProxy] = useState(false);
  const [proxyResult, setProxyResult] = useState<ProxyTestResult | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setProxyResult(null);
    if (editingAccount) {
      setName(editingAccount.name);
      setUrl(editingAccount.url);
      setColor(editingAccount.color);
      setAvatarUrl(editingAccount.avatarUrl);
      setCustomName(Boolean(editingAccount.customName));
      setCustomAvatar(Boolean(editingAccount.customAvatar));
      setCustomAccent(Boolean(editingAccount.customAccent));
      setNote(editingAccount.note);
      setProxyUrl(editingAccount.proxyUrl);
      setPinned(editingAccount.pinned);
    } else {
      const idx = Math.max(1, nextIndex);
      setName(`Muse ${idx}`);
      setUrl(defaultUrl || 'https://muse.ai');
      setColor(ACCENT_LIST[(idx - 1) % ACCENT_LIST.length]?.key ?? 'sage');
      setAvatarUrl(undefined);
      setCustomName(false);
      setCustomAvatar(false);
      setCustomAccent(false);
      setNote('');
      setProxyUrl('');
      setPinned(false);
    }
  }, [open, editingAccount, defaultUrl, nextIndex]);

  if (!open) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      setAvatarUrl(dataUrl);
      setCustomAvatar(true);
    } catch {
      // Ignore unreadable image
    }
  };

  const handleResetAutoSync = async () => {
    setCustomName(false);
    setCustomAvatar(false);
    setCustomAccent(false);
    setAvatarUrl(undefined);
    if (editingAccount) {
      const synced = await window.museDesk.syncAccountProfile(editingAccount.id);
      if (synced?.name) setName(synced.name);
      if (synced?.avatarUrl) setAvatarUrl(synced.avatarUrl);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || `Muse ${nextIndex}`;
    const isAutoPlaceholder = /^Muse\s+\d+$/i.test(finalName);
    setSaving(true);
    try {
      await onSave(
        {
          name: finalName,
          url: url.trim() || 'https://muse.ai',
          avatarText: finalName.slice(0, 1).toUpperCase(),
          avatarUrl,
          customName: editingAccount
            ? customName || finalName !== editingAccount.name
            : !isAutoPlaceholder,
          customAvatar,
          customAccent,
          color,
          note: note.trim(),
          proxyUrl: proxyUrl.trim(),
          pinned,
          zoomFactor: editingAccount?.zoomFactor ?? 1,
          muted: editingAccount?.muted ?? false,
          cooldownUntil: editingAccount?.cooldownUntil ?? null,
          cooldownLabel: editingAccount?.cooldownLabel ?? '',
        },
        editingAccount?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[476px] rounded-[22px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between">
          <div>
            <h2 className="font-editorial text-[19px] text-[var(--wf-ink)]">
              {editingAccount ? `编辑「${editingAccount.name}」` : '添加独立 Muse 账号'}
            </h2>
            <p className="text-[11.5px] text-[var(--wf-secondary)] mt-0.5">
              登录后将自动同步该账号的 Muse 形象与名称，Cookie 完全隔离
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

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {/* Avatar preview + Name */}
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name}
                  className="w-14 h-14 rounded-[14px] object-cover border border-[var(--wf-hairline)] bg-[var(--wf-well)]"
                />
              ) : (
                <DefaultMuseAvatar color={color} size={56} className="rounded-[14px]" />
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="自定义上传 Muse 形象图片"
                className="wf-press absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-xs flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]"
              >
                <ImagePlus className="w-3 h-3" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => void handleAvatarUpload(e)}
                className="hidden"
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[12px] font-medium text-[var(--wf-secondary)]">
                  Muse 名称（留默认则登录后自动同步）
                </label>
                {editingAccount && (customName || customAvatar || customAccent) && (
                  <button
                    type="button"
                    onClick={() => void handleResetAutoSync()}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--wf-accent)] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    恢复自动同步
                  </button>
                )}
              </div>
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setCustomName(true);
                }}
                placeholder={`Muse ${nextIndex}`}
                className="w-full h-9 px-3.5 rounded-xl bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[13px] text-[var(--wf-ink)] outline-none select-text transition-all"
              />
            </div>
          </div>

          {/* URL & Presets */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-medium text-[var(--wf-secondary)]">
                访问网址
              </label>
              <div className="flex items-center gap-1">
                {URL_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setUrl(preset.url)}
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-medium transition-colors ${
                      url === preset.url
                        ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                        : 'bg-[var(--wf-chip)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://muse.ai"
              className="w-full h-9 px-3.5 rounded-xl bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text transition-all"
            />
          </div>

          {/* Flat Editorial Swatch Palette */}
          <div>
            <label className="block text-[12px] font-medium text-[var(--wf-secondary)] mb-2">
              底色徽标（未同步形象时使用）
            </label>
            <div className="flex items-center gap-2">
              {ACCENT_LIST.map((item) => {
                const selected = item.key === color;
                const swatch = EDITORIAL_SWATCHES[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={item.label}
                    onClick={() => setColor(item.key)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform ${
                      selected
                        ? 'scale-110 ring-2 ring-offset-2 ring-[var(--wf-ink)]/35'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.backdrop }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note & Optional Proxy */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[var(--wf-secondary)] mb-1.5">
                备注 / 邮箱（可选）
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="例如：个人 / 工作"
                className="w-full h-9 px-3.5 rounded-xl bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text transition-all"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12px] font-medium text-[var(--wf-secondary)]">
                  独立代理（可选）
                </label>
                <button
                  type="button"
                  disabled={testingProxy}
                  onClick={async () => {
                    setTestingProxy(true);
                    try {
                      const res = await window.museDesk.testProxy(proxyUrl);
                      setProxyResult(res);
                    } finally {
                      setTestingProxy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--wf-accent)] hover:underline disabled:opacity-50"
                >
                  <Activity className="w-3 h-3" />
                  {testingProxy ? '测速中…' : '测速'}
                </button>
              </div>
              <input
                type="text"
                value={proxyUrl}
                onChange={(e) => {
                  setProxyUrl(e.target.value);
                  setProxyResult(null);
                }}
                placeholder="http://127.0.0.1:7890"
                className="w-full h-9 px-3.5 rounded-xl bg-[var(--wf-well)] border border-transparent focus:border-[var(--wf-accent)] focus:bg-[var(--wf-page)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text transition-all"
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

          {/* Pin toggle */}
          <label className="flex items-center justify-between py-2 border-t border-[var(--wf-hairline)] cursor-pointer">
            <div className="flex items-center gap-2">
              <Pin className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />
              <div>
                <div className="text-[12.5px] font-medium text-[var(--wf-ink)]">
                  置顶防休眠
                </div>
                <div className="text-[11px] text-[var(--wf-tertiary)]">
                  开启后不参与自动或一键后台休眠，保持随时在线
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="w-4 h-4 accent-[var(--wf-accent)]"
            />
          </label>

          <div className="pt-2 border-t border-[var(--wf-hairline)] flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--wf-tertiary)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
              独立沙盒分区，绝不串号
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="wf-press h-9 px-4 rounded-full text-[12.5px] font-medium text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="wf-press h-9 px-5 rounded-full text-[12.5px] font-medium text-[var(--wf-page)] bg-[var(--wf-accent)] hover:bg-[var(--wf-accent-hover)] disabled:opacity-60"
              >
                {saving ? '保存中…' : editingAccount ? '保存修改' : '创建并打开'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
