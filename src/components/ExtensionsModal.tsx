import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  Check,
  Download,
  FileText,
  FolderOpen,
  KeyRound,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Account,
  ExtensionSyncEntry,
  SharedExtension,
  SharedExtensionDraft,
} from '../types';

interface ExtensionsModalProps {
  open: boolean;
  accounts: Account[];
  activeAccountId: string | null;
  extensions: SharedExtension[];
  onClose: () => void;
  onSelectAccount: (accountId: string) => void;
}

type FilterKind = 'all' | 'mcp' | 'skill' | 'connector';
type AccountSyncStatus = 'unsynced' | 'pending' | 'confirmed' | 'outdated';

function getAccountSyncStatus(
  ext: SharedExtension,
  accountId: string
): AccountSyncStatus {
  const entry = ext.syncState?.[accountId];
  if (!entry) return 'unsynced';
  if (ext.contentHash && entry.hash !== ext.contentHash) return 'outdated';
  return entry.confirmed ? 'confirmed' : 'pending';
}

const SYNC_STATUS_LABEL: Record<AccountSyncStatus, string> = {
  unsynced: '未同步',
  pending: '已发送待确认',
  confirmed: '已确认',
  outdated: '有更新',
};

export const ExtensionsModal: React.FC<ExtensionsModalProps> = ({
  open,
  accounts,
  activeAccountId,
  extensions,
  onClose,
  onSelectAccount,
}) => {
  const [auditAccountId, setAuditAccountId] = useState<string>(
    activeAccountId || accounts[0]?.id || ''
  );
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [statusText, setStatusText] = useState('');
  const [skippedWarning, setSkippedWarning] = useState('');
  const [busy, setBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<'skill' | 'mcp' | 'connector'>('mcp');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpTransport, setMcpTransport] = useState<
    'streamable-http' | 'sse' | 'stdio'
  >('streamable-http');
  const [mcpAuth, setMcpAuth] = useState<'oauth' | 'api-key' | 'none'>('oauth');
  const [mcpCommand, setMcpCommand] = useState('');
  const [skillContent, setSkillContent] = useState('');
  const [connectorContent, setConnectorContent] = useState('');
  const [confirmedIds, setConfirmedIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setAuditAccountId((prev) =>
        prev && accounts.some((a) => a.id === prev)
          ? prev
          : activeAccountId || accounts[0]?.id || ''
      );
      setStatusText('');
      setSkippedWarning('');
    }
  }, [open, activeAccountId, accounts]);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setKind('mcp');
    setName('');
    setDescription('');
    setMcpUrl('');
    setMcpTransport('streamable-http');
    setMcpAuth('oauth');
    setMcpCommand('');
    setSkillContent('');
    setConnectorContent('');
    setConfirmedIds([]);
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (ext: SharedExtension) => {
    setEditingId(ext.id);
    setKind(ext.kind);
    setName(ext.name);
    setDescription(ext.description);
    setMcpUrl(ext.mcpUrl ?? '');
    setMcpTransport(
      ext.mcpTransport ?? (ext.mcpUrl ? 'streamable-http' : 'stdio')
    );
    setMcpAuth(ext.mcpAuth ?? 'oauth');
    setMcpCommand(ext.mcpCommand ?? '');
    setSkillContent(ext.skillContent ?? '');
    setConnectorContent(ext.connectorContent ?? '');
    setConfirmedIds(
      accounts
        .filter((a) => getAccountSyncStatus(ext, a.id) === 'confirmed')
        .map((a) => a.id)
    );
    setFormOpen(true);
  };

  const handleScanFolder = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.scanSkillsFromFolder();
      setSkippedWarning('');
      if (res.ok) {
        setStatusText(
          `文件夹扫描完成：新增 ${res.added} 个 · 更新 ${res.updated} 个 · 未变化 ${res.unchanged} 个`
        );
      } else {
        setStatusText(res.error || '从文件夹扫描失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleScanConnectorFolder = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.scanConnectorsFromFolder();
      if (res.ok) {
        setStatusText(
          `连接器文件夹扫描完成：新增 ${res.added} 个 · 更新 ${res.updated} 个 · 未变化 ${res.unchanged} 个`
        );
        if (res.skippedFiles.length > 0) {
          setSkippedWarning(
            `已跳过 ${res.skippedFiles.length} 个超限或二进制文件：${res.skippedFiles
              .map((s) => `${s.file}（${s.reason}）`)
              .join('、')}`
          );
        } else {
          setSkippedWarning('');
        }
      } else {
        setSkippedWarning('');
        setStatusText(res.error || '从连接器文件夹扫描失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSyncSkillsToAllAccounts = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.syncSkillsToAllAccounts();
      if (res.upToDate) {
        setStatusText('已是最新');
      } else if (res.sentAccounts > 0 && res.failedAccounts.length === 0) {
        const hasSkills = extensions.some((e) => e.kind === 'skill');
        const hasConnectors = extensions.some((e) => e.kind === 'connector');
        setStatusText(
          hasSkills && hasConnectors
            ? `已向 ${res.sentAccounts} 个账号增量发送待同步技能与连接器文档，待 Muse 回复确认后请点「确认已装」`
            : hasConnectors
              ? `已向 ${res.sentAccounts} 个账号增量发送待同步连接器文档，待 Muse 回复「已安装 <连接器名>，待填密钥」后请点「确认已装」`
              : `已向 ${res.sentAccounts} 个账号增量发送待同步技能，待 Muse 回复「已安装 <技能名>」后请点「确认已装」`
        );
      } else if (res.sentAccounts > 0 && res.failedAccounts.length > 0) {
        const failText = res.failedAccounts
          .map((f) => `${f.accountName}（${f.error}）`)
          .join('；');
        setStatusText(
          `已向 ${res.sentAccounts} 个账号发送；部分未成功：${failText}`
        );
      } else {
        setStatusText(res.error || '同步到全部账号失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmInstalled = async (ext: SharedExtension, acct: Account) => {
    if (busy) return;
    await window.museDesk.confirmExtensionInstalled(ext.id, acct.id, true);
    setStatusText(`已确认「${acct.name}」安装「${ext.name}」`);
  };

  const handleAuditSend = async () => {
    if (!auditAccountId || busy) return;
    setBusy(true);
    try {
      const ok = await window.museDesk.auditAccountExtensions(auditAccountId);
      const acctName = accounts.find((a) => a.id === auditAccountId)?.name ?? '该账号';
      setStatusText(
        ok
          ? `已向「${acctName}」发送盘点指令，等它回复完整 JSON 后点右侧「② 读取回复并导入」`
          : `未能向「${acctName}」发送盘点指令，请先打开对话页面并确认输入框可用`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportReply = async () => {
    if (!auditAccountId || busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.importExtensionsFromReply(auditAccountId);
      if (res.ok) {
        setStatusText(`已从回复中解析并导入 ${res.imported} 项技能 / MCP 到共享库`);
      } else {
        setStatusText(res.error || '导入失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setStatusText('请填写 Skill 或 MCP 名称');
      return;
    }
    if (kind === 'mcp' && mcpTransport !== 'stdio' && !mcpUrl.trim()) {
      setStatusText('远程 MCP 请填写服务 URL（本地 VM 工具请切换为 stdio）');
      return;
    }

    const editingExt = editingId
      ? extensions.find((item) => item.id === editingId)
      : undefined;

    const draft: SharedExtensionDraft = {
      kind,
      name: trimmedName,
      description: description.trim(),
      mcpUrl:
        kind === 'mcp' && mcpTransport !== 'stdio' && mcpUrl.trim()
          ? mcpUrl.trim()
          : undefined,
      mcpTransport: kind === 'mcp' ? mcpTransport : undefined,
      mcpAuth: kind === 'mcp' ? mcpAuth : undefined,
      mcpCommand:
        kind === 'mcp' && mcpCommand.trim() ? mcpCommand.trim() : undefined,
      skillContent: kind === 'skill' ? skillContent : undefined,
      connectorContent: kind === 'connector' ? connectorContent : undefined,
      connectorScripts:
        kind === 'connector' ? editingExt?.connectorScripts : undefined,
      source: editingExt?.source,
      extraFiles: editingExt?.extraFiles,
      installedAccountIds: Array.from(
        new Set([...(editingExt?.installedAccountIds ?? []), ...confirmedIds])
      ),
      sourceAccountId:
        editingExt?.sourceAccountId || auditAccountId || confirmedIds[0],
    };

    if (editingId && editingExt) {
      const nextSyncState: Record<string, ExtensionSyncEntry> = {
        ...(editingExt.syncState ?? {}),
      };
      for (const acct of accounts) {
        const wasConfirmed = getAccountSyncStatus(editingExt, acct.id) === 'confirmed';
        const nowConfirmed = confirmedIds.includes(acct.id);
        if (wasConfirmed && !nowConfirmed && nextSyncState[acct.id]) {
          nextSyncState[acct.id] = {
            ...nextSyncState[acct.id],
            confirmed: false,
          };
        }
      }
      await window.museDesk.updateExtension(editingId, {
        ...draft,
        syncState: nextSyncState,
      });
      for (const aid of confirmedIds) {
        if (getAccountSyncStatus(editingExt, aid) !== 'confirmed') {
          await window.museDesk.confirmExtensionInstalled(editingId, aid, true);
        }
      }
      setStatusText(`已更新「${trimmedName}」`);
    } else {
      const created = await window.museDesk.addExtension(draft);
      for (const aid of confirmedIds) {
        await window.museDesk.confirmExtensionInstalled(created.id, aid, true);
      }
      setStatusText(`已收录「${trimmedName}」到共享库`);
    }
    setFormOpen(false);
    resetForm();
  };

  const handleSyncToAccount = async (ext: SharedExtension, acct: Account) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.syncExtensionToAccount(ext.id, acct.id);
      if (res.ok) {
        setStatusText(
          ext.kind === 'mcp'
            ? `已向「${acct.name}」发送 MCP 连接指令（状态：已发送待确认），完成连接后请点「确认已装」`
            : ext.kind === 'connector'
              ? `已向「${acct.name}」发送连接器「${ext.name}」文档与脚本（状态：已发送待确认），收到「已安装 ${ext.name}，待填密钥」回复后请点「确认已装」`
              : `已向「${acct.name}」发送「${ext.name}」同步指令（状态：已发送待确认），收到「已安装 ${ext.name}」回复后请点「确认已装」`
        );
      } else {
        setStatusText(res.error || '同步发送失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSyncAllToAccount = async (acct: Account) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museDesk.syncAllExtensionsToAccount(
        acct.id,
        filterKind
      );
      if (res.ok && res.count === 0) {
        setStatusText(`「${acct.name}」已是最新`);
      } else if (res.ok) {
        setStatusText(
          `已向「${acct.name}」增量发送 ${res.count} 项（状态：已发送待确认），待确认后请点「确认已装」`
        );
      } else {
        setStatusText(res.error || '一键批量同步失败');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSkillFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) {
        setSkillContent(text);
        if (!name.trim()) {
          setName(file.name.replace(/\.(md|txt)$/i, ''));
        }
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const filtered = extensions.filter(
    (item) => filterKind === 'all' || item.kind === filterKind
  );
  const mcpCount = extensions.filter((e) => e.kind === 'mcp').length;
  const skillCount = extensions.filter((e) => e.kind === 'skill').length;
  const connectorCount = extensions.filter((e) => e.kind === 'connector').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[720px] max-h-[86vh] flex flex-col rounded-[22px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--wf-accent-soft)] flex items-center justify-center">
              <Blocks className="w-4 h-4 text-[var(--wf-accent)]" />
            </div>
            <div>
              <h2 className="font-editorial text-[19px] text-[var(--wf-ink)]">
                技能 &amp; MCP <em className="italic text-[var(--wf-accent)]">共享中心</em>
              </h2>
              <p className="text-[11.5px] text-[var(--wf-secondary)]">
                本地源文件夹扫描 + 按哈希增量同步（已收录 {mcpCount} 个 MCP · {skillCount} 个 Skill · {connectorCount} 个连接器）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wf-press w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Canonical Folder Scan + Sync All + Audit Action Bar */}
        <div className="px-5 py-3 bg-[var(--wf-well)]/55 border-b border-[var(--wf-hairline)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleScanFolder()}
                className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                从文件夹扫描
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleScanConnectorFolder()}
                className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Plug className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                从连接器文件夹扫描
              </button>

              <button
                type="button"
                disabled={
                  busy ||
                  skillCount + connectorCount === 0 ||
                  accounts.length === 0
                }
                onClick={() => void handleSyncSkillsToAllAccounts()}
                className="wf-press h-7.5 px-3.5 rounded-full text-[11.5px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Send className="w-3 h-3" />
                同步到全部账号
              </button>
            </div>

            <button
              type="button"
              onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
              className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-well)] text-[var(--wf-ink)] inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
              {formOpen ? '收起表单' : '手动添加'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            <span className="text-[11px] text-[var(--wf-tertiary)]">账号盘点：</span>
            <select
              value={auditAccountId}
              onChange={(e) => setAuditAccountId(e.target.value)}
              className="h-7 px-2.5 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[11.5px] text-[var(--wf-ink)] outline-none"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={busy || !auditAccountId}
              onClick={() => void handleAuditSend()}
              className="wf-press h-7 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Send className="w-2.5 h-2.5 text-[var(--wf-accent)]" />
              ① 让该 Muse 盘点已装列表
            </button>

            <button
              type="button"
              disabled={busy || !auditAccountId}
              onClick={() => void handleImportReply()}
              className="wf-press h-7 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Download className="w-2.5 h-2.5 text-[var(--wf-accent)]" />
              ② 读取回复并导入
            </button>
          </div>

          {statusText && (
            <div className="text-[11.5px] text-[var(--wf-accent)] font-medium">
              {statusText}
            </div>
          )}

          {skippedWarning && (
            <div className="px-2.5 py-1.5 rounded-xl bg-[#3FA9E0]/12 border border-[#3FA9E0]/25 text-[11px] text-[#2E8FC9] flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span className="break-all">{skippedWarning}</span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {formOpen && (
            <form
              onSubmit={(e) => void handleSaveForm(e)}
              className="p-4 rounded-2xl bg-[var(--wf-well)]/75 border border-[var(--wf-hairline)] space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 rounded-full bg-[var(--wf-page)] p-0.5 border border-[var(--wf-hairline)]">
                  {kind === 'connector' ? (
                    <span className="px-3 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 bg-[var(--wf-accent)] text-[var(--wf-page)]">
                      <Plug className="w-3 h-3" />
                      连接器文档 (CONNECTOR.md)
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setKind('mcp')}
                        className={`px-3 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 ${
                          kind === 'mcp'
                            ? 'bg-[var(--wf-accent)] text-[var(--wf-page)]'
                            : 'text-[var(--wf-secondary)]'
                        }`}
                      >
                        <Plug className="w-3 h-3" />
                        MCP / Connector
                      </button>
                      <button
                        type="button"
                        onClick={() => setKind('skill')}
                        className={`px-3 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 ${
                          kind === 'skill'
                            ? 'bg-[var(--wf-accent)] text-[var(--wf-page)]'
                            : 'text-[var(--wf-secondary)]'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        Skill (SKILL.md)
                      </button>
                    </>
                  )}
                </div>

                <span className="text-[11px] text-[var(--wf-tertiary)]">
                  {editingId ? '编辑收录项' : '新增共享项'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={kind === 'mcp' ? 'MCP 名称（如 Notion MCP）' : 'Skill 名称（如 日报生成器）'}
                  className="h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="一句话用途说明（可选）"
                  className="h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
              </div>

              {kind === 'mcp' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {mcpTransport === 'stdio' ? (
                    <input
                      type="text"
                      value={mcpCommand}
                      onChange={(e) => setMcpCommand(e.target.value)}
                      placeholder="安装/启动命令（如 npx -y ...，可选）"
                      className="sm:col-span-1 h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text"
                    />
                  ) : (
                    <input
                      type="text"
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      placeholder="远程 MCP URL (https://.../mcp)"
                      className="sm:col-span-1 h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text"
                    />
                  )}
                  <select
                    value={mcpTransport}
                    onChange={(e) =>
                      setMcpTransport(
                        e.target.value as 'streamable-http' | 'sse' | 'stdio'
                      )
                    }
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    <option value="streamable-http">Streamable HTTP</option>
                    <option value="sse">SSE</option>
                    <option value="stdio">本地 / stdio (VM 内安装)</option>
                  </select>
                  <select
                    value={mcpAuth}
                    onChange={(e) =>
                      setMcpAuth(e.target.value as 'oauth' | 'api-key' | 'none')
                    }
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    <option value="oauth">OAuth 授权</option>
                    <option value="api-key">API Key</option>
                    <option value="none">无需认证</option>
                  </select>
                </div>
              ) : kind === 'connector' ? (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[var(--wf-secondary)]">
                    CONNECTOR.md 内容（建议从连接器源文件夹重新扫描更新，绝不要填入任何密钥）
                  </span>
                  <textarea
                    rows={4}
                    value={connectorContent}
                    onChange={(e) => setConnectorContent(e.target.value)}
                    placeholder="CONNECTOR.md 文档内容…"
                    className="w-full p-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text resize-y"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--wf-secondary)]">
                      SKILL.md 内容 / 技能规则
                    </span>
                    <label className="wf-press cursor-pointer px-2.5 py-1 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[11px] text-[var(--wf-ink)] inline-flex items-center gap-1">
                      <Upload className="w-3 h-3 text-[var(--wf-accent)]" />
                      导入本地 .md 文件
                      <input
                        type="file"
                        accept=".md,.txt"
                        onChange={handleSkillFilePick}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={4}
                    value={skillContent}
                    onChange={(e) => setSkillContent(e.target.value)}
                    placeholder="粘贴 SKILL.md 完整规则或提示词步骤…"
                    className="w-full p-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text resize-y"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] text-[var(--wf-secondary)]">标记已确认账号：</span>
                  {accounts.map((a) => {
                    const checked = confirmedIds.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[var(--wf-ink)] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setConfirmedIds((prev) =>
                              e.target.checked
                                ? [...prev, a.id]
                                : prev.filter((id) => id !== a.id)
                            )
                          }
                          className="w-3.5 h-3.5 accent-[var(--wf-accent)]"
                        />
                        {a.name}
                      </label>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      resetForm();
                    }}
                    className="h-7.5 px-3 rounded-full text-[11.5px] text-[var(--wf-secondary)] hover:bg-[var(--wf-page)]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="wf-press h-7.5 px-4 rounded-full text-[11.5px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)]"
                  >
                    保存
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filter pills & Per-account category sync */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 rounded-full bg-[var(--wf-well)] p-0.5">
              {(
                [
                  { id: 'all', label: `全部 (${extensions.length})` },
                  { id: 'mcp', label: `MCP (${mcpCount})` },
                  { id: 'skill', label: `Skill (${skillCount})` },
                  { id: 'connector', label: `连接器 (${connectorCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11.5px] transition-colors ${
                    filterKind === tab.id
                      ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs'
                      : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filtered.length > 0 && accounts.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-[var(--wf-secondary)]">按当前分类增量同步：</span>
                {accounts.map((acct) => {
                  const needSendCount = filtered.filter((e) => {
                    const st = getAccountSyncStatus(e, acct.id);
                    return st === 'unsynced' || st === 'outdated';
                  }).length;
                  const pendingConfirmCount = filtered.filter(
                    (e) => getAccountSyncStatus(e, acct.id) === 'pending'
                  ).length;

                  if (needSendCount > 0) {
                    return (
                      <button
                        key={acct.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSyncAllToAccount(acct)}
                        className="wf-press h-7 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Send className="w-2.5 h-2.5 text-[var(--wf-accent)]" />
                        同步 ({needSendCount}项) → {acct.name}
                      </button>
                    );
                  }

                  if (pendingConfirmCount > 0) {
                    return (
                      <span
                        key={acct.id}
                        className="h-7 px-2.5 rounded-full text-[11px] text-[#2E8FC9] bg-[#3FA9E0]/12 inline-flex items-center gap-1"
                      >
                        {acct.name} 待确认 ({pendingConfirmCount})
                      </span>
                    );
                  }

                  return (
                    <span
                      key={acct.id}
                      className="h-7 px-2.5 rounded-full text-[11px] text-[var(--wf-tertiary)] bg-[var(--wf-well)] inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3 text-[var(--wf-accent)]" />
                      {acct.name} 已确认
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="py-10 text-center space-y-2.5">
              <Sparkles className="w-8 h-8 mx-auto text-[var(--wf-tertiary)] opacity-60" />
              <p className="font-editorial text-[16px] text-[var(--wf-ink)]">
                暂无已收录的 Skill 或 MCP
              </p>
              <p className="text-[12px] text-[var(--wf-secondary)] max-w-md mx-auto leading-relaxed">
                先在「偏好设置 → 技能源文件夹」指定本地目录，再点击上方「从文件夹扫描」即可导入全部技能；也可以让某账号盘点已装列表或手动添加。
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((ext) => {
                const hasExtraFiles = Boolean(ext.extraFiles && ext.extraFiles.length > 0);
                const needsApiKey =
                  ext.kind === 'connector' ||
                  (ext.kind === 'mcp' && ext.mcpAuth === 'api-key');

                return (
                  <div
                    key={ext.id}
                    className="p-3.5 rounded-2xl bg-[var(--wf-well)]/65 border border-[var(--wf-hairline)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                              ext.kind === 'mcp' || ext.kind === 'connector'
                                ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                                : 'bg-[var(--wf-chip)] text-[var(--wf-ink)]'
                            }`}
                          >
                            {ext.kind === 'mcp'
                              ? 'MCP'
                              : ext.kind === 'connector'
                                ? 'Connector'
                                : 'Skill'}
                          </span>
                          <span className="font-editorial text-[15px] text-[var(--wf-ink)] truncate">
                            {ext.name}
                          </span>
                          {ext.source === 'folder' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] text-[var(--wf-secondary)] bg-[var(--wf-page)] border border-[var(--wf-hairline)]">
                              文件夹源{ext.contentHash ? ` · ${ext.contentHash.slice(0, 7)}` : ''}
                            </span>
                          )}
                          {ext.source === 'audit' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] text-[var(--wf-tertiary)] bg-[var(--wf-page)] border border-[var(--wf-hairline)]">
                              盘点导入
                            </span>
                          )}
                          {needsApiKey && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-[#3FA9E0]/14 text-[#2E8FC9]">
                              <KeyRound className="w-3 h-3" />
                              需 Leo 在该账号填密钥
                            </span>
                          )}
                        </div>
                        {ext.description && (
                          <p className="text-[12px] text-[var(--wf-secondary)] leading-snug">
                            {ext.description}
                          </p>
                        )}
                        {ext.kind === 'mcp' && ext.mcpUrl && (
                          <p className="text-[11px] font-mono text-[var(--wf-tertiary)] truncate">
                            {ext.mcpUrl}
                          </p>
                        )}
                        {ext.kind === 'mcp' && !ext.mcpUrl && (
                          <p className="text-[11px] font-mono text-[var(--wf-tertiary)] truncate">
                            {ext.mcpCommand
                              ? `stdio · ${ext.mcpCommand}`
                              : '本地 / VM 内安装 MCP（按名称与说明同步安装）'}
                          </p>
                        )}
                        {ext.kind === 'skill' && ext.skillContent && (
                          <p className="text-[11px] text-[var(--wf-tertiary)] line-clamp-2">
                            {ext.skillContent}
                          </p>
                        )}
                        {ext.kind === 'connector' && ext.connectorContent && (
                          <p className="text-[11px] text-[var(--wf-tertiary)] line-clamp-2">
                            {ext.connectorContent}
                          </p>
                        )}
                        {ext.kind === 'connector' && hasExtraFiles && (
                          <div className="mt-1 px-2.5 py-1.5 rounded-xl bg-[var(--wf-page)]/80 border border-[var(--wf-hairline)] text-[11px] text-[var(--wf-secondary)] break-all">
                            随附脚本（同步至 bin/ 并加可执行权限）：{ext.extraFiles?.join('、')}
                          </div>
                        )}
                        {ext.kind === 'skill' && hasExtraFiles && (
                          <div className="mt-1 px-2.5 py-1.5 rounded-xl bg-[#3FA9E0]/12 border border-[#3FA9E0]/25 text-[11px] text-[#2E8FC9] space-y-0.5">
                            <div className="font-medium inline-flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>含脚本文件，聊天同步只带 SKILL.md，脚本需另行传递</span>
                            </div>
                            <div className="text-[10.5px] opacity-90 break-all">
                              附属文件：{ext.extraFiles?.join('、')}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(ext)}
                          title="编辑"
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void window.museDesk.deleteExtension(ext.id)}
                          title="删除记录"
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-flag)] hover:bg-[var(--wf-page)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Per-account honest sync states */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-[var(--wf-hairline)]/70">
                      {accounts.map((acct) => {
                        const status = getAccountSyncStatus(ext, acct.id);
                        const label = SYNC_STATUS_LABEL[status];

                        const pillTone =
                          status === 'confirmed'
                            ? 'bg-[var(--wf-accent-soft)]/80 border-[var(--wf-accent)]/30 text-[var(--wf-accent)]'
                            : status === 'pending'
                              ? 'bg-[#3FA9E0]/12 border-[#3FA9E0]/30 text-[#2E8FC9]'
                              : status === 'outdated'
                                ? 'bg-[var(--wf-flag)]/10 border-[var(--wf-flag)]/30 text-[var(--wf-flag)]'
                                : 'bg-[var(--wf-page)] border-[var(--wf-hairline)] text-[var(--wf-secondary)]';

                        return (
                          <div
                            key={acct.id}
                            className={`min-h-6.5 px-2.5 py-0.5 rounded-full border text-[11px] inline-flex items-center gap-1.5 ${pillTone}`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectAccount(acct.id);
                              }}
                              title={`点击切换到「${acct.name}」`}
                              className="font-medium hover:underline inline-flex items-center gap-1"
                            >
                              {status === 'confirmed' && <Check className="w-3 h-3 shrink-0" />}
                              <span>{acct.name}</span>
                              <span className="opacity-80">· {label}</span>
                            </button>

                            {(status === 'unsynced' || status === 'outdated') && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSyncToAccount(ext, acct)}
                                title={`向「${acct.name}」发送同步消息`}
                                className="wf-press px-1.5 py-0.2 rounded-full bg-[var(--wf-accent)] text-[var(--wf-page)] text-[10.5px] font-medium hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-0.5 disabled:opacity-40"
                              >
                                <Send className="w-2.5 h-2.5" />
                                {status === 'outdated' ? '更新' : '同步'}
                              </button>
                            )}

                            {status === 'pending' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSyncToAccount(ext, acct)}
                                title={`重新向「${acct.name}」发送同步消息`}
                                className="wf-press px-1 py-0.2 rounded-full hover:bg-black/5 text-[10.5px] inline-flex items-center gap-0.5 disabled:opacity-40"
                              >
                                <RefreshCw className="w-2.5 h-2.5" />
                                重发
                              </button>
                            )}

                            {status !== 'confirmed' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleConfirmInstalled(ext, acct)}
                                title={`手动确认「${acct.name}」已完成安装`}
                                className="wf-press px-1.5 py-0.2 rounded-full bg-[var(--wf-page)] border border-current/25 text-[10.5px] font-medium hover:opacity-85 disabled:opacity-40"
                              >
                                确认已装
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
