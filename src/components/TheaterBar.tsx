import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MessageSquarePlus,
  Play,
  Square,
  Sparkles,
  X,
} from 'lucide-react';
import type { Account, SplitState } from '../types';

interface TheaterBarProps {
  open: boolean;
  accounts: Account[];
  split: SplitState;
  onClose: () => void;
}

type TheaterMode = 'debate' | 'critique' | 'story' | 'chat';

const MODE_PRESETS: { id: TheaterMode; label: string; promptPrefix: string }[] = [
  {
    id: 'debate',
    label: '正反辩论',
    promptPrefix: '我们来做个趣味辩论，请亮出你的鲜明观点并简洁回应：',
  },
  {
    id: 'critique',
    label: '互相点评',
    promptPrefix: '请用你自己的性格口吻，锐评或补充一下这段观点：',
  },
  {
    id: 'story',
    label: '故事接龙',
    promptPrefix: '我们来故事接龙！请紧接着下面的剧情往下编一小段（60字内）：',
  },
  {
    id: 'chat',
    label: '自由闲聊',
    promptPrefix: '',
  },
];

const NO_MEMORY_PREFIX =
  '[以下为双 Muse 趣味互动剧场，仅供娱乐讨论，请勿写入或修改我的长期记忆与个人偏好]\n';

export const TheaterBar: React.FC<TheaterBarProps> = ({
  open,
  accounts,
  split,
  onClose,
}) => {
  const [mode, setMode] = useState<TheaterMode>('debate');
  const [topic, setTopic] = useState('');
  const [noMemoryGuard, setNoMemoryGuard] = useState(true);
  const [rounds, setRounds] = useState(3);
  const [busy, setBusy] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [statusText, setStatusText] = useState('建议先点两侧「旁聊 +」再开场，避免混入主聊天');
  const stopRef = useRef(false);

  const primary = accounts.find((a) => a.id === split.primaryId) ?? null;
  const secondary = accounts.find((a) => a.id === split.secondaryId) ?? null;

  useEffect(() => {
    if (!open || !split.enabled) {
      stopRef.current = true;
      setAutoRunning(false);
    }
    return () => {
      stopRef.current = true;
    };
  }, [open, split.enabled]);

  if (!open || !split.enabled || !primary || !secondary) return null;

  const preset = MODE_PRESETS.find((m) => m.id === mode) ?? MODE_PRESETS[0];

  const handleOpenSideChats = async () => {
    if (busy || autoRunning) return;
    setBusy(true);
    try {
      const [ok1, ok2] = await Promise.all([
        window.museDesk.theaterNewSideChat(primary.id),
        window.museDesk.theaterNewSideChat(secondary.id),
      ]);
      if (ok1 && ok2) {
        setStatusText('已为两侧开启「旁聊」');
      } else if (ok1 || ok2) {
        const okName = ok1 ? primary.name : secondary.name;
        const failName = ok1 ? secondary.name : primary.name;
        setStatusText(`仅「${okName}」开启成功，「${failName}」请手动点击「≡ → 旁聊 +」`);
      } else {
        setStatusText('未检测到旁聊入口，请手动点击两侧顶部「≡ → 旁聊 +」');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRelayOnce = async (direction: 'left-to-right' | 'right-to-left') => {
    if (busy || autoRunning) return;
    setBusy(true);
    try {
      const from = direction === 'left-to-right' ? primary : secondary;
      const to = direction === 'left-to-right' ? secondary : primary;
      const reply = await window.museDesk.theaterExtractLastReply(from.id);
      if (!reply) {
        setStatusText(`未能抓取到「${from.name}」的回复，请先等它回复完成`);
        return;
      }
      const payload = `【来自 ${from.name}】：${reply}`;
      const ok = await window.museDesk.theaterSendText(to.id, payload, true);
      setStatusText(
        ok
          ? `已将「${from.name}」的回复发给「${to.name}」`
          : `未找到「${to.name}」的输入框`
      );
    } finally {
      setBusy(false);
    }
  };

  const waitForStableNewReply = async (
    accountId: string,
    previousReply: string | null
  ): Promise<string | null> => {
    let candidate: string | null = null;
    let stableTicks = 0;
    const deadline = Date.now() + 45_000;

    while (!stopRef.current && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      if (stopRef.current) return null;
      const latest = await window.museDesk.theaterExtractLastReply(accountId);
      if (!latest || latest === previousReply) {
        stableTicks = 0;
        continue;
      }
      if (latest === candidate) {
        stableTicks += 1;
        if (stableTicks >= 2) {
          return latest; // Stable for ~3 seconds
        }
      } else {
        candidate = latest;
        stableTicks = 0;
      }
    }
    return candidate;
  };

  const handleStartOpening = async (autoLoop: boolean) => {
    const rawTopic = topic.trim();
    if (!rawTopic) {
      setStatusText('请先输入一个互动话题');
      return;
    }

    const prefix = noMemoryGuard ? NO_MEMORY_PREFIX : '';
    const opener = `${prefix}${preset.promptPrefix}${rawTopic}`;

    if (!autoLoop) {
      if (busy || autoRunning) return;
      setBusy(true);
      try {
        const ok = await window.museDesk.theaterSendText(primary.id, opener, true);
        setStatusText(
          ok
            ? `已向左屏「${primary.name}」开场，回复后可点「传给右屏 →」`
            : `未找到「${primary.name}」的输入框`
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (busy || autoRunning) return;

    stopRef.current = false;
    setAutoRunning(true);
    try {
      let speaker = primary;
      let listener = secondary;
      let prevReply = await window.museDesk.theaterExtractLastReply(speaker.id);
      setStatusText(`自动剧场：向「${speaker.name}」发送开场…`);

      const sent = await window.museDesk.theaterSendText(speaker.id, opener, true);
      if (!sent) {
        setStatusText(`未找到「${speaker.name}」的输入框`);
        return;
      }

      const totalSteps = rounds * 2;
      for (let step = 1; step <= totalSteps; step++) {
        if (stopRef.current) break;
        setStatusText(`第 ${Math.ceil(step / 2)}/${rounds} 轮：等待「${speaker.name}」回复…`);
        const reply = await waitForStableNewReply(speaker.id, prevReply);
        if (stopRef.current) break;
        if (!reply) {
          setStatusText(`等待「${speaker.name}」回复超时，已自动暂停`);
          break;
        }
        if (step === totalSteps) {
          setStatusText(`已完成 ${rounds} 轮互动剧场！`);
          break;
        }

        const listenerPrev = await window.museDesk.theaterExtractLastReply(listener.id);
        const relayMsg = `${noMemoryGuard && step === 1 ? NO_MEMORY_PREFIX : ''}【来自 ${speaker.name}】：${reply}`;
        setStatusText(`转发「${speaker.name}」→「${listener.name}」…`);
        const ok = await window.museDesk.theaterSendText(listener.id, relayMsg, true);
        if (!ok) {
          setStatusText(`未找到「${listener.name}」输入框，已停止`);
          break;
        }

        const nextSpeaker = listener;
        listener = speaker;
        speaker = nextSpeaker;
        prevReply = listenerPrev;
      }
    } finally {
      stopRef.current = true;
      setAutoRunning(false);
    }
  };

  return (
    <div className="mb-2 px-3 py-2 rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-xs space-y-2 shrink-0">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--wf-accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            双 Muse 互动剧场
          </span>
          <div className="flex items-center rounded-full bg-[var(--wf-well)] p-0.5 gap-0.5">
            {MODE_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={autoRunning}
                onClick={() => setMode(item.id)}
                className={`px-2 py-0.5 rounded-full text-[11px] transition-colors ${
                  mode === item.id
                    ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs'
                    : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-[11px] text-[var(--wf-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={noMemoryGuard}
              onChange={(e) => setNoMemoryGuard(e.target.checked)}
              className="w-3.5 h-3.5 accent-[var(--wf-accent)]"
            />
            免写入长期记忆
          </label>
          <button
            type="button"
            disabled={busy || autoRunning}
            onClick={() => void handleOpenSideChats()}
            title="尝试自动点击两侧的「旁聊 +」开启独立旁聊"
            className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
          >
            <MessageSquarePlus className="w-3 h-3 text-[var(--wf-accent)]" />
            开启旁聊
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="text"
          value={topic}
          disabled={autoRunning}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !autoRunning) {
              e.preventDefault();
              void handleStartOpening(false);
            }
          }}
          placeholder="输入开场话题（如：猫派和狗派谁更胜一筹？）"
          className="flex-1 min-w-[190px] h-7.5 px-3 rounded-full bg-[var(--wf-well)] text-[12px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text"
        />

        <button
          type="button"
          disabled={busy || autoRunning || !topic.trim()}
          onClick={() => void handleStartOpening(false)}
          className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] disabled:opacity-40"
        >
          左屏开场
        </button>

        <div className="flex items-center gap-1 rounded-full bg-[var(--wf-well)] p-0.5">
          <button
            type="button"
            disabled={busy || autoRunning}
            onClick={() => void handleRelayOnce('left-to-right')}
            title={`抓取「${primary.name}」最后一条回复直接发给「${secondary.name}」`}
            className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-page)] inline-flex items-center gap-1 disabled:opacity-40"
          >
            传给右屏
            <ArrowRight className="w-3 h-3 text-[var(--wf-accent)]" />
          </button>
          <button
            type="button"
            disabled={busy || autoRunning}
            onClick={() => void handleRelayOnce('right-to-left')}
            title={`抓取「${secondary.name}」最后一条回复直接发给「${primary.name}」`}
            className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-page)] inline-flex items-center gap-1 disabled:opacity-40"
          >
            <ArrowLeft className="w-3 h-3 text-[#3FA9E0]" />
            传给左屏
          </button>
        </div>

        <div className="flex items-center gap-1">
          <select
            value={rounds}
            disabled={autoRunning}
            onChange={(e) => setRounds(Number(e.target.value))}
            className="h-7 px-2 rounded-full bg-[var(--wf-well)] text-[11px] text-[var(--wf-ink)] outline-none"
          >
            <option value={2}>2 轮</option>
            <option value={3}>3 轮</option>
            <option value={5}>5 轮</option>
          </select>

          {autoRunning ? (
            <button
              type="button"
              onClick={() => {
                stopRef.current = true;
                setAutoRunning(false);
                setStatusText('已手动停止自动接力');
              }}
              className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-flag)] text-white inline-flex items-center gap-1"
            >
              <Square className="w-3 h-3" />
              停止
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !topic.trim()}
              onClick={() => void handleStartOpening(true)}
              className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Play className="w-3 h-3 text-[var(--wf-accent)]" />
              自动接力
            </button>
          )}
        </div>
      </div>

      <div className="text-[11px] text-[var(--wf-tertiary)] truncate">{statusText}</div>
    </div>
  );
};
