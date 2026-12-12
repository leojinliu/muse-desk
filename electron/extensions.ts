import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  ConnectorScript,
  SharedExtension,
  SharedExtensionDraft,
  SkippedConnectorFile,
} from '../src/types';

export interface ScannedFolderSkill {
  name: string;
  description: string;
  skillContent: string;
  contentHash: string;
  extraFiles?: string[];
}

export interface ScannedFolderConnector {
  name: string;
  description: string;
  connectorContent: string;
  connectorScripts: ConnectorScript[];
  contentHash: string;
  extraFiles?: string[];
}

export function computeContentHash(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export function computeConnectorHash(
  connectorContent: string,
  scripts: ConnectorScript[] = []
): string {
  const sorted = [...scripts].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0
  );
  const combined = [
    connectorContent,
    ...sorted.map((s) => `\0${s.path}\0${s.content}`),
  ].join('');
  return computeContentHash(combined);
}

export function computeExtensionHash(
  ext: Pick<
    SharedExtension,
    | 'kind'
    | 'name'
    | 'description'
    | 'skillContent'
    | 'connectorContent'
    | 'connectorScripts'
    | 'mcpUrl'
    | 'mcpTransport'
    | 'mcpAuth'
    | 'mcpCommand'
  >
): string {
  if (ext.kind === 'skill') {
    return computeContentHash(ext.skillContent ?? '');
  }
  if (ext.kind === 'connector') {
    return computeConnectorHash(
      ext.connectorContent ?? '',
      ext.connectorScripts ?? []
    );
  }
  return computeContentHash(
    JSON.stringify({
      name: ext.name,
      description: ext.description,
      mcpUrl: ext.mcpUrl ?? '',
      mcpTransport: ext.mcpTransport ?? '',
      mcpAuth: ext.mcpAuth ?? '',
      mcpCommand: ext.mcpCommand ?? '',
    })
  );
}

export function resolveSkillSourceDir(rawDir: string): string {
  const trimmed = rawDir.trim();
  if (!trimmed) return '';
  if (trimmed === '~') return os.homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return path.resolve(os.homedir(), trimmed.slice(2));
  }
  return path.resolve(trimmed);
}

function extractSkillDescription(markdown: string): string {
  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch?.[1]) return '';
  for (const line of fmMatch[1].split(/\r?\n/)) {
    const m = line.match(/^description\s*:\s*(.+)$/i);
    if (m?.[1]) {
      return m[1].trim().replace(/^(['"])([\s\S]*)\1$/, '$2').trim();
    }
  }
  return '';
}

const IGNORED_EXTRA_NAMES = new Set(['.DS_Store', 'Thumbs.db', '.git']);

function collectExtraFiles(dirPath: string, relPrefix = ''): string[] {
  const results: string[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (IGNORED_EXTRA_NAMES.has(entry.name)) continue;
    if (!relPrefix && entry.name === 'SKILL.md') continue;

    const fullPath = path.join(dirPath, entry.name);
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;

    let isDir = entry.isDirectory();
    let isFile = entry.isFile();
    if (entry.isSymbolicLink()) {
      try {
        const st = fs.statSync(fullPath);
        isDir = st.isDirectory();
        isFile = st.isFile();
      } catch {
        continue;
      }
    }

    if (isDir) {
      results.push(...collectExtraFiles(fullPath, relPath));
    } else if (isFile) {
      results.push(relPath);
    }
  }

  return results.sort((a, b) => a.localeCompare(b));
}

export function scanSkillDirectory(
  rawDir: string
): { ok: true; skills: ScannedFolderSkill[] } | { ok: false; error: string } {
  if (!rawDir.trim()) {
    return {
      ok: false,
      error: '请先在「偏好设置 → 技能源文件夹」中填写或选择路径',
    };
  }

  const rootDir = resolveSkillSourceDir(rawDir);
  try {
    if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
      return {
        ok: false,
        error: `技能源文件夹不存在或不是有效目录：${rootDir}`,
      };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '无法访问技能源文件夹',
    };
  }

  let entries: fs.Dirent[];
  try {
    entries = fs
      .readdirSync(rootDir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '读取技能源文件夹失败',
    };
  }

  const skills: ScannedFolderSkill[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const subDir = path.join(rootDir, entry.name);
    let isDir = entry.isDirectory();
    if (entry.isSymbolicLink()) {
      try {
        isDir = fs.statSync(subDir).isDirectory();
      } catch {
        isDir = false;
      }
    }
    if (!isDir) continue;

    const skillMdPath = path.join(subDir, 'SKILL.md');
    try {
      if (!fs.existsSync(skillMdPath) || !fs.statSync(skillMdPath).isFile()) {
        continue;
      }
      const skillContent = fs.readFileSync(skillMdPath, 'utf-8');
      const contentHash = computeContentHash(skillContent);
      const extraFiles = collectExtraFiles(subDir);
      skills.push({
        name: entry.name,
        description: extractSkillDescription(skillContent),
        skillContent,
        contentHash,
        extraFiles: extraFiles.length > 0 ? extraFiles : undefined,
      });
    } catch {
      // Skip unreadable subfolder cleanly
    }
  }

  return { ok: true, skills };
}

const MAX_CONNECTOR_SCRIPT_BYTES = 64 * 1024;
const ALLOWED_CONNECTOR_SCRIPT_EXTS = new Set([
  '.py',
  '.sh',
  '.js',
  '.ts',
  '.md',
  '.json',
  '.yaml',
  '.yml',
]);
const IGNORED_CONNECTOR_BIN_NAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  '.git',
  '__pycache__',
]);

function fileHeaderHasNullByte(filePath: string, sampleBytes = 4096): boolean {
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(sampleBytes);
    const bytesRead = fs.readSync(fd, buf, 0, sampleBytes, 0);
    return buf.subarray(0, bytesRead).includes(0);
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors
      }
    }
  }
}

function decodeUtf8TextOrNull(buf: Buffer): string | null {
  if (buf.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      buf
    );
  } catch {
    return null;
  }
}

function collectConnectorBinScripts(
  dirPath: string,
  connectorName: string,
  relPrefix: string,
  scripts: ConnectorScript[],
  skippedFiles: SkippedConnectorFile[],
  visitedDirs: Set<string>
): void {
  try {
    const realDir = fs.realpathSync(dirPath);
    if (visitedDirs.has(realDir)) return;
    visitedDirs.add(realDir);
  } catch {
    return;
  }

  let entries: fs.Dirent[];
  try {
    entries = fs
      .readdirSync(dirPath, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  } catch {
    return;
  }

  for (const entry of entries) {
    if (
      IGNORED_CONNECTOR_BIN_NAMES.has(entry.name) ||
      entry.name.startsWith('.')
    ) {
      continue;
    }

    const fullPath = path.join(dirPath, entry.name);
    const relPath = `${relPrefix}/${entry.name}`;
    const displayPath = `${connectorName}/${relPath}`;

    let st: fs.Stats;
    try {
      st = fs.statSync(fullPath);
    } catch {
      continue;
    }

    if (st.isDirectory()) {
      collectConnectorBinScripts(
        fullPath,
        connectorName,
        relPath,
        scripts,
        skippedFiles,
        visitedDirs
      );
      continue;
    }

    if (!st.isFile()) continue;

    const ext = path.extname(entry.name).toLowerCase();
    const isAllowedExt = ALLOWED_CONNECTOR_SCRIPT_EXTS.has(ext);

    if (st.size > MAX_CONNECTOR_SCRIPT_BYTES) {
      const reason = fileHeaderHasNullByte(fullPath)
        ? '二进制文件'
        : '超过 64KB';
      skippedFiles.push({ file: displayPath, reason });
      continue;
    }

    let buf: Buffer;
    try {
      buf = fs.readFileSync(fullPath);
    } catch {
      continue;
    }

    const decoded = decodeUtf8TextOrNull(buf);
    if (decoded === null) {
      skippedFiles.push({ file: displayPath, reason: '二进制文件' });
      continue;
    }

    if (!isAllowedExt) {
      continue;
    }

    scripts.push({
      path: relPath,
      content: decoded,
    });
  }
}

export function scanConnectorDirectory(
  rawDir: string
):
  | {
      ok: true;
      connectors: ScannedFolderConnector[];
      skippedFiles: SkippedConnectorFile[];
    }
  | { ok: false; error: string } {
  if (!rawDir.trim()) {
    return {
      ok: false,
      error: '请先在「偏好设置 → 连接器源文件夹」中填写或选择路径',
    };
  }

  const rootDir = resolveSkillSourceDir(rawDir);
  try {
    if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
      return {
        ok: false,
        error: `连接器源文件夹不存在或不是有效目录：${rootDir}`,
      };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '无法访问连接器源文件夹',
    };
  }

  let entries: fs.Dirent[];
  try {
    entries = fs
      .readdirSync(rootDir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '读取连接器源文件夹失败',
    };
  }

  const connectors: ScannedFolderConnector[] = [];
  const skippedFiles: SkippedConnectorFile[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const subDir = path.join(rootDir, entry.name);
    let isDir = entry.isDirectory();
    if (entry.isSymbolicLink()) {
      try {
        isDir = fs.statSync(subDir).isDirectory();
      } catch {
        isDir = false;
      }
    }
    if (!isDir) continue;

    const connectorMdPath = path.join(subDir, 'CONNECTOR.md');
    try {
      if (
        !fs.existsSync(connectorMdPath) ||
        !fs.statSync(connectorMdPath).isFile()
      ) {
        continue;
      }
      const connectorContent = fs.readFileSync(connectorMdPath, 'utf-8');
      const scripts: ConnectorScript[] = [];
      const binDir = path.join(subDir, 'bin');
      if (fs.existsSync(binDir) && fs.statSync(binDir).isDirectory()) {
        collectConnectorBinScripts(
          binDir,
          entry.name,
          'bin',
          scripts,
          skippedFiles,
          new Set<string>()
        );
      }
      scripts.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
      const extraFiles = scripts.map((s) => s.path);
      const contentHash = computeConnectorHash(connectorContent, scripts);

      connectors.push({
        name: entry.name,
        description: extractSkillDescription(connectorContent),
        connectorContent,
        connectorScripts: scripts,
        contentHash,
        extraFiles: extraFiles.length > 0 ? extraFiles : undefined,
      });
    } catch {
      // Skip unreadable subfolder cleanly
    }
  }

  return { ok: true, connectors, skippedFiles };
}

function wrapCodeBlock(content: string, lang = ''): string {
  const runs = content.match(/`+/g);
  let maxTicks = 2;
  if (runs) {
    for (const r of runs) {
      if (r.length > maxTicks) maxTicks = r.length;
    }
  }
  const fence = '`'.repeat(Math.max(3, maxTicks + 1));
  return `${fence}${lang}\n${content}\n${fence}`;
}

function wrapMarkdownCodeBlock(content: string): string {
  return wrapCodeBlock(content, 'markdown');
}

function codeFenceLangForScript(scriptPath: string): string {
  const ext = path.extname(scriptPath).toLowerCase();
  switch (ext) {
    case '.py':
      return 'python';
    case '.sh':
      return 'bash';
    case '.js':
      return 'javascript';
    case '.ts':
      return 'typescript';
    case '.md':
      return 'markdown';
    case '.json':
      return 'json';
    case '.yaml':
    case '.yml':
      return 'yaml';
    default:
      return '';
  }
}

export const AUDIT_EXTENSIONS_PROMPT = [
  '请盘点你当前账号环境下已经安装或配置的所有自定义工具、Skill（技能文档）以及自定义 Connector / MCP 服务（不要包含官方自带默认能力，也绝不要输出任何 API Key、Token、Cookie、密码等敏感凭证）。',
  '请严格仅用一个 ```json 代码块输出 JSON 数组（不要有多余说明），每一项格式如下：',
  '```json',
  '[',
  '  {',
  '    "kind": "skill",',
  '    "name": "技能名称",',
  '    "description": "一句话用途说明",',
  '    "skillContent": "完整的 SKILL.md 或核心指令步骤（若无详细文本可填简要流程）"',
  '  },',
  '  {',
  '    "kind": "mcp",',
  '    "name": "MCP 或 Connector 名称",',
  '    "description": "一句话用途说明",',
  '    "mcpUrl": "远程服务填 https://...，本地 VM 安装的工具留空",',
  '    "mcpTransport": "streamable-http | sse | stdio",',
  '    "mcpCommand": "若为 stdio/本地工具可填安装或启动命令（如 npx / 二进制路径），远程留空",',
  '    "mcpAuth": "oauth"',
  '  }',
  ']',
  '```',
  '如果当前没有安装任何自定义 Skill 或 MCP，请输出空数组 `[]`。',
].join('\n');

interface RawAuditItem {
  kind?: unknown;
  name?: unknown;
  description?: unknown;
  mcpUrl?: unknown;
  mcpTransport?: unknown;
  mcpAuth?: unknown;
  mcpCommand?: unknown;
  skillContent?: unknown;
}

export function parseAuditReply(
  replyText: string,
  accountId: string
): SharedExtensionDraft[] {
  const trimmed = replyText.trim();
  if (!trimmed) return [];

  let jsonCandidate = '';
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    jsonCandidate = fenced[1].trim();
  } else {
    const start = trimmed.indexOf('[');
    const end = trimmed.lastIndexOf(']');
    if (start !== -1 && end > start) {
      jsonCandidate = trimmed.slice(start, end + 1);
    }
  }

  if (!jsonCandidate) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const results: SharedExtensionDraft[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as RawAuditItem;
    const kind = item.kind === 'mcp' || item.kind === 'skill' ? item.kind : null;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!kind || !name) continue;

    const description =
      typeof item.description === 'string' ? item.description.trim() : '';
    const mcpUrl =
      kind === 'mcp' && typeof item.mcpUrl === 'string' && item.mcpUrl.trim()
        ? item.mcpUrl.trim()
        : undefined;
    const mcpTransport =
      kind === 'mcp' &&
      (item.mcpTransport === 'streamable-http' ||
        item.mcpTransport === 'sse' ||
        item.mcpTransport === 'stdio')
        ? item.mcpTransport
        : kind === 'mcp'
          ? mcpUrl
            ? 'streamable-http'
            : 'stdio'
          : undefined;
    const mcpAuth =
      kind === 'mcp' &&
      (item.mcpAuth === 'oauth' || item.mcpAuth === 'api-key' || item.mcpAuth === 'none')
        ? item.mcpAuth
        : kind === 'mcp'
          ? mcpUrl
            ? 'oauth'
            : 'none'
          : undefined;
    const mcpCommand =
      kind === 'mcp' && typeof item.mcpCommand === 'string' && item.mcpCommand.trim()
        ? item.mcpCommand.trim()
        : undefined;
    const skillContent =
      kind === 'skill' && typeof item.skillContent === 'string'
        ? item.skillContent.trim()
        : undefined;

    const draft: SharedExtensionDraft = {
      kind,
      name,
      description,
      mcpUrl,
      mcpTransport,
      mcpAuth,
      mcpCommand,
      skillContent,
      source: 'audit',
      installedAccountIds: [accountId],
      sourceAccountId: accountId,
    };
    draft.contentHash = computeExtensionHash(draft);
    results.push(draft);
  }
  return results;
}

export function buildSkillsSyncPrompt(skills: SharedExtension[]): string {
  const lines: string[] = [
    `以下是 Leo 通过 MuseDesk 同步给你的 ${skills.length} 个自定义技能（Skill）。`,
    '请将每个技能的代码块内容原样保存到对应的 `~/workspace/custom-skills/<技能名>/SKILL.md`（若目录不存在请先创建，不要删改内容）。',
    '保存完成后，请逐个回复「已安装 <技能名>」。',
  ];

  skills.forEach((ext, idx) => {
    lines.push(
      '',
      `## ${idx + 1}. ${ext.name}`,
      `保存路径：\`~/workspace/custom-skills/${ext.name}/SKILL.md\``
    );
    if (ext.extraFiles && ext.extraFiles.length > 0) {
      lines.push(
        `注意：该技能源文件夹还包含其他脚本/附属文件（${ext.extraFiles.join('、')}），本次聊天同步仅包含 SKILL.md，脚本未随附，需另行传递。`
      );
    }
    const content =
      ext.skillContent !== undefined && ext.skillContent.length > 0
        ? ext.skillContent
        : `# ${ext.name}\n\n${ext.description}`.trim();
    lines.push(wrapMarkdownCodeBlock(content));
  });

  return lines.join('\n');
}

const CONNECTOR_CREDENTIAL_NOTICE =
  '重要安全说明：凭证不在同步内容里，需要 Leo 在该账号用安全表单填密钥后才能调用；不要向 Leo 索要明文密钥、不要把密钥写进文件。';

export function buildConnectorsSyncPrompt(
  connectors: SharedExtension[]
): string {
  const lines: string[] = [
    `以下是 Leo 通过 MuseDesk 同步给你的 ${connectors.length} 个自定义连接器（Connector）文档。`,
    '请将每个连接器的 `CONNECTOR.md` 原样保存到对应的 `~/workspace/custom-connectors/<连接器名>/CONNECTOR.md`，并将随附脚本原样保存到同目录 `bin/` 下对应相对路径并加可执行权限（`chmod +x`；若目录不存在请先创建，不要删改内容）。',
    CONNECTOR_CREDENTIAL_NOTICE,
    '保存完成后，请逐个回复「已安装 <连接器名>，待填密钥」。',
  ];

  connectors.forEach((ext, idx) => {
    const connectorDoc =
      ext.connectorContent !== undefined && ext.connectorContent.length > 0
        ? ext.connectorContent
        : `# ${ext.name}\n\n${ext.description}`.trim();

    lines.push(
      '',
      `## ${idx + 1}. ${ext.name}`,
      `文档保存路径：\`~/workspace/custom-connectors/${ext.name}/CONNECTOR.md\``,
      wrapMarkdownCodeBlock(connectorDoc)
    );

    const sortedScripts = [...(ext.connectorScripts ?? [])].sort((a, b) =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : 0
    );
    sortedScripts.forEach((script) => {
      const cleanRel = script.path.replace(/^\/+/, '');
      const binRel = cleanRel.startsWith('bin/') ? cleanRel : `bin/${cleanRel}`;
      lines.push(
        '',
        `脚本保存路径：\`~/workspace/custom-connectors/${ext.name}/${binRel}\`（保存后请执行 \`chmod +x\` 加可执行权限）`,
        wrapCodeBlock(script.content, codeFenceLangForScript(binRel))
      );
    });
  });

  return lines.join('\n');
}

export function buildSkillsAndConnectorsSyncPrompt(
  skills: SharedExtension[],
  connectors: SharedExtension[]
): string {
  if (connectors.length === 0) {
    return buildSkillsSyncPrompt(skills);
  }
  if (skills.length === 0) {
    return buildConnectorsSyncPrompt(connectors);
  }

  return [
    `以下是 Leo 通过 MuseDesk 同步给你的 ${skills.length} 个自定义技能与 ${connectors.length} 个连接器文档，请按以下分节分别原样保存并回复确认：`,
    '',
    `# 第一节：自定义技能（共 ${skills.length} 个）`,
    buildSkillsSyncPrompt(skills),
    '',
    '---',
    '',
    `# 第二节：连接器文档（共 ${connectors.length} 个）`,
    buildConnectorsSyncPrompt(connectors),
  ].join('\n');
}

export function buildSyncPrompt(ext: SharedExtension): string {
  if (ext.kind === 'mcp') {
    if (ext.mcpUrl?.trim()) {
      const transportLabel =
        ext.mcpTransport === 'sse' ? 'remote SSE' : 'remote streamable HTTP';
      const authLabel =
        ext.mcpAuth === 'api-key'
          ? 'API Key / Bearer Token'
          : ext.mcpAuth === 'none'
            ? 'None'
            : 'OAuth';
      return [
        'Create a Custom Connector for a new remote MCP server, then connect to it:',
        `Name: ${ext.name}`,
        `Transport: ${transportLabel}`,
        `URL: ${ext.mcpUrl}`,
        `Auth: ${authLabel}`,
        ext.description ? `Purpose: ${ext.description}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    return [
      `请帮我在你当前的云端环境中安装并配置同名本地 / stdio MCP 工具：「${ext.name}」`,
      ext.description ? `功能与版本说明：${ext.description}` : '',
      ext.mcpCommand ? `安装/启动方式参考：${ext.mcpCommand}` : '',
      '请你在当前环境中自动检索或安装该工具并完成 MCP 注册，配置完成后告诉我状态。',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (ext.kind === 'connector') {
    return buildConnectorsSyncPrompt([ext]);
  }

  return buildSkillsSyncPrompt([ext]);
}

export function buildBatchSyncPrompt(extensions: SharedExtension[]): string {
  const remoteMcps = extensions.filter(
    (e) => e.kind === 'mcp' && Boolean(e.mcpUrl?.trim())
  );
  const localMcps = extensions.filter(
    (e) => e.kind === 'mcp' && !e.mcpUrl?.trim()
  );
  const skills = extensions.filter((e) => e.kind === 'skill');
  const connectors = extensions.filter((e) => e.kind === 'connector');

  if (
    remoteMcps.length === 0 &&
    localMcps.length === 0 &&
    (skills.length > 0 || connectors.length > 0)
  ) {
    return buildSkillsAndConnectorsSyncPrompt(skills, connectors);
  }

  const sections: string[] = [
    `以下是 Leo 通过 MuseDesk 批量同步给你的 ${
      remoteMcps.length + localMcps.length + skills.length + connectors.length
    } 项扩展能力，请按要求完成安装或配置（如需 OAuth 授权请提示我）：`,
  ];

  if (remoteMcps.length > 0) {
    sections.push(
      '',
      `### 一、远程 MCP / Custom Connectors（共 ${remoteMcps.length} 项）`
    );
    remoteMcps.forEach((ext, i) => {
      const transportLabel =
        ext.mcpTransport === 'sse' ? 'remote SSE' : 'remote streamable HTTP';
      const authLabel =
        ext.mcpAuth === 'api-key'
          ? 'API Key / Bearer Token'
          : ext.mcpAuth === 'none'
            ? 'None'
            : 'OAuth';
      sections.push(
        `${i + 1}. Name: ${ext.name}`,
        `   Transport: ${transportLabel}`,
        `   URL: ${ext.mcpUrl}`,
        `   Auth: ${authLabel}`,
        ...(ext.description ? [`   Purpose: ${ext.description}`] : [])
      );
    });
  }

  if (localMcps.length > 0) {
    sections.push(
      '',
      `### 本地 / VM 内置 MCP 工具（共 ${localMcps.length} 项，请在当前环境内安装并配置好）`
    );
    localMcps.forEach((ext, i) => {
      sections.push(
        `${i + 1}. 名称：${ext.name}`,
        ...(ext.description ? [`   说明：${ext.description}`] : []),
        ...(ext.mcpCommand ? [`   安装/启动方式：${ext.mcpCommand}`] : [])
      );
    });
  }

  if (skills.length > 0) {
    sections.push(
      '',
      `### 自定义 Skills（共 ${skills.length} 项，请将每个代码块原样保存到 ~/workspace/custom-skills/<技能名>/SKILL.md，保存后逐个回复「已安装 <技能名>」）`
    );
    skills.forEach((ext, i) => {
      const content =
        ext.skillContent !== undefined && ext.skillContent.length > 0
          ? ext.skillContent
          : `# ${ext.name}\n\n${ext.description}`.trim();
      sections.push(
        '',
        `#### ${i + 1}. ${ext.name}`,
        `保存路径：\`~/workspace/custom-skills/${ext.name}/SKILL.md\``,
        ...(ext.extraFiles && ext.extraFiles.length > 0
          ? [
              `注意：该技能源文件夹还包含其他脚本/附属文件（${ext.extraFiles.join('、')}），本次聊天同步仅包含 SKILL.md，脚本未随附，需另行传递。`,
            ]
          : []),
        wrapMarkdownCodeBlock(content)
      );
    });
  }

  if (connectors.length > 0) {
    sections.push(
      '',
      `### 自定义连接器文档（共 ${connectors.length} 项）`,
      buildConnectorsSyncPrompt(connectors)
    );
  }

  return sections.join('\n');
}
