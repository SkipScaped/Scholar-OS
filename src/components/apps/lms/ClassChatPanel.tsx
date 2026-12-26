import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  EyeOff,
  Flag,
  Lock,
  Pin,
  Send,
  Shield,
  ShieldAlert,
  ThumbsUp,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  checkMessageModeration,
  type LmsChatMessage,
  type LmsChatSettings,
  type LmsClass,
  type LmsStudent,
} from './lmsTypes';
import { soundFx } from '../../../utils/soundFx';

interface ClassChatPanelProps {
  activeClass: LmsClass;
  viewerRole: 'teacher' | 'student';
  activeStudent: LmsStudent | null;
  onUpdateClass: (updater: (cls: LmsClass) => LmsClass) => void;
}

type ChatFilter = 'all' | 'flagged' | 'pinned' | 'teacher';

export const ClassChatPanel: React.FC<ClassChatPanelProps> = ({
  activeClass,
  viewerRole,
  activeStudent,
  onUpdateClass,
}) => {
  const [draft, setDraft] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [newWord, setNewWord] = useState('');
  const [showModPanel, setShowModPanel] = useState(viewerRole === 'teacher');
  const [notice, setNotice] = useState<string | null>(null);

  const settings = activeClass.chatSettings;
  const isTeacher = viewerRole === 'teacher';
  const isStudentMuted = Boolean(!isTeacher && activeStudent?.muted);
  const flaggedCount = activeClass.chatMessages.filter((m) => m.status === 'flagged').length;

  const visibleMessages = useMemo(() => {
    const base = activeClass.chatMessages.filter((m) => {
      if (!isTeacher) {
        if (m.status === 'hidden') return false;
        if (m.status === 'flagged' && m.senderId !== activeStudent?.id) return false;
      }
      if (filter === 'flagged') return m.status === 'flagged';
      if (filter === 'pinned') return Boolean(m.pinned);
      if (filter === 'teacher') return m.senderRole === 'teacher';
      return true;
    });
    return [...base].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [activeClass.chatMessages, filter, isTeacher, activeStudent?.id]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    if (!isTeacher && settings.locked) {
      setNotice('Chat is currently locked by the teacher.');
      return;
    }
    if (isStudentMuted) {
      setNotice('You are muted by the teacher and cannot send messages right now.');
      return;
    }

    const modResult = isTeacher
      ? { status: 'approved' as const }
      : checkMessageModeration(clean, settings);

    const newMsg: LmsChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: isTeacher ? 'teacher' : activeStudent?.id || 'student',
      senderName: isTeacher ? 'Teacher (Moderator)' : activeStudent?.name || 'Student',
      senderRole: isTeacher ? 'teacher' : 'student',
      text: clean,
      createdAt: new Date().toISOString(),
      status: modResult.status,
      flaggedReason: modResult.reason,
      likes: [],
    };

    soundFx.playDockTap();
    onUpdateClass((cls) => ({
      ...cls,
      chatMessages: [...cls.chatMessages, newMsg],
      students: !isTeacher && activeStudent
        ? cls.students.map((st) =>
            st.id === activeStudent.id && modResult.status === 'approved'
              ? { ...st, xp: (st.xp ?? 0) + 5 }
              : st,
          )
        : cls.students,
    }));

    setDraft('');
    if (modResult.status === 'flagged') {
      setNotice(`Held for teacher review: ${modResult.reason}`);
    } else {
      setNotice(null);
    }
  };

  const updateSettings = (patch: Partial<LmsChatSettings>) => {
    soundFx.playDockTap();
    onUpdateClass((cls) => ({
      ...cls,
      chatSettings: { ...cls.chatSettings, ...patch },
    }));
  };

  const updateMessage = (msgId: string, updater: (m: LmsChatMessage) => LmsChatMessage) => {
    soundFx.playDockTap();
    onUpdateClass((cls) => ({
      ...cls,
      chatMessages: cls.chatMessages.map((m) => (m.id === msgId ? updater(m) : m)),
    }));
  };

  const handleToggleMuteStudent = (studentId: string) => {
    soundFx.playDockTap();
    onUpdateClass((cls) => ({
      ...cls,
      students: cls.students.map((st) =>
        st.id === studentId ? { ...st, muted: !st.muted } : st,
      ),
    }));
  };

  const handleAddBlockedWord = (e: React.FormEvent) => {
    e.preventDefault();
    const w = newWord.trim().toLowerCase();
    if (!w || settings.blockedWords.includes(w)) return;
    updateSettings({ blockedWords: [...settings.blockedWords, w] });
    setNewWord('');
  };

  const handleLike = (msgId: string) => {
    const actor = isTeacher ? 'teacher' : activeStudent?.id || 'student';
    updateMessage(msgId, (m) => {
      const likes = m.likes ?? [];
      return {
        ...m,
        likes: likes.includes(actor) ? likes.filter((id) => id !== actor) : [...likes, actor],
      };
    });
  };

  const handleReport = (msgId: string) => {
    const actor = activeStudent?.id || 'student';
    updateMessage(msgId, (m) => ({
      ...m,
      status: 'flagged',
      flaggedReason: m.flaggedReason || 'Reported by a classmate for teacher review.',
      reportedBy: Array.from(new Set([...(m.reportedBy ?? []), actor])),
    }));
    setNotice('Message reported to your teacher moderator.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full min-h-[480px]">
      {/* Main Monitored Chat Stream */}
      <div
        className={`${
          isTeacher && showModPanel ? 'lg:col-span-8' : 'lg:col-span-12'
        } flex flex-col rounded-2xl border border-border bg-card overflow-hidden min-h-[480px]`}
      >
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/40">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-500 shrink-0" />
            <div>
              <p className="text-xs font-bold">
                {activeClass.name} · Monitored Study Chat
              </p>
              <p className="text-[10px] text-muted-foreground">
                {settings.locked
                  ? 'Locked by teacher (read-only)'
                  : settings.autoModerate
                  ? 'Teacher-monitored · Auto-filter active'
                  : 'Teacher-monitored classroom chat'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(['all', 'pinned', 'teacher', ...(isTeacher ? ['flagged'] : [])] as ChatFilter[]).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                    filter === f
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background border border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {f}
                  {f === 'flagged' && flaggedCount > 0 ? ` (${flaggedCount})` : ''}
                </button>
              ),
            )}
            {isTeacher && (
              <button
                type="button"
                onClick={() => setShowModPanel((v) => !v)}
                className="rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              >
                {showModPanel ? 'Hide Controls' : 'Mod Controls'}
              </button>
            )}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-background/40">
          {visibleMessages.length === 0 && (
            <div className="text-center py-12 text-xs text-muted-foreground">
              No messages match this filter yet.
            </div>
          )}

          {visibleMessages.map((msg) => {
            const isMsgTeacher = msg.senderRole === 'teacher';
            const isFlagged = msg.status === 'flagged';
            const isHidden = msg.status === 'hidden';
            const actorId = isTeacher ? 'teacher' : activeStudent?.id || 'student';
            const liked = (msg.likes ?? []).includes(actorId);

            return (
              <div
                key={msg.id}
                className={`rounded-xl border p-3 space-y-1.5 ${
                  isFlagged
                    ? 'border-amber-500/45 bg-amber-500/10'
                    : isHidden
                    ? 'border-rose-500/35 bg-rose-500/5 opacity-70'
                    : msg.pinned
                    ? 'border-primary/40 bg-primary/8'
                    : isMsgTeacher
                    ? 'border-indigo-500/30 bg-indigo-500/5'
                    : 'border-border bg-card'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="font-bold">{msg.senderName}</span>
                    {isMsgTeacher && (
                      <span className="rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 px-1.5 py-0.5 text-[10px] font-semibold">
                        Moderator
                      </span>
                    )}
                    {msg.pinned && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-semibold">
                        <Pin className="w-2.5 h-2.5" /> Pinned
                      </span>
                    )}
                    {isFlagged && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 text-[10px] font-semibold">
                        <AlertTriangle className="w-2.5 h-2.5" /> Pending Review
                      </span>
                    )}
                    {isHidden && (
                      <span className="rounded bg-rose-500/20 text-rose-600 dark:text-rose-300 px-1.5 py-0.5 text-[10px] font-semibold">
                        Hidden from Students
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <p className="text-xs leading-relaxed whitespace-pre-wrap select-text">{msg.text}</p>

                {msg.flaggedReason && (isTeacher || msg.senderId === activeStudent?.id) && (
                  <p className="text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                    Safety note: {msg.flaggedReason}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleLike(msg.id)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                        liked
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:bg-accent'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      {(msg.likes ?? []).length}
                    </button>

                    {!isTeacher && !isMsgTeacher && msg.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleReport(msg.id)}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10 cursor-pointer"
                      >
                        <Flag className="w-3 h-3" /> Report
                      </button>
                    )}
                  </div>

                  {isTeacher && (
                    <div className="flex items-center gap-1">
                      {msg.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateMessage(msg.id, (m) => ({
                              ...m,
                              status: 'approved',
                              flaggedReason: undefined,
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                        >
                          <Check className="w-3 h-3" /> Approve
                        </button>
                      )}
                      {msg.status !== 'hidden' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateMessage(msg.id, (m) => ({ ...m, status: 'hidden' }))
                          }
                          className="inline-flex items-center gap-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                        >
                          <EyeOff className="w-3 h-3" /> Hide
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updateMessage(msg.id, (m) => ({ ...m, pinned: !m.pinned }))
                        }
                        className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[10px] font-medium hover:bg-accent cursor-pointer"
                      >
                        <Pin className="w-3 h-3" /> {msg.pinned ? 'Unpin' : 'Pin'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playDockTap();
                          onUpdateClass((cls) => ({
                            ...cls,
                            chatMessages: cls.chatMessages.filter((m) => m.id !== msg.id),
                          }));
                        }}
                        className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        aria-label="Delete message"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Composer */}
        <div className="p-3 border-t border-border bg-card space-y-2">
          {notice && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-1.5">
              {notice}
            </p>
          )}
          <form onSubmit={handleSend} className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={(!isTeacher && settings.locked) || isStudentMuted}
              placeholder={
                isStudentMuted
                  ? 'You are muted by the teacher moderator.'
                  : !isTeacher && settings.locked
                  ? 'Chat is locked by the teacher.'
                  : isTeacher
                  ? 'Post as Teacher Moderator...'
                  : `Message class as ${activeStudent?.name || 'Student'} (monitored)...`
              }
              className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={(!isTeacher && settings.locked) || isStudentMuted || !draft.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </form>
        </div>
      </div>

      {/* Teacher Moderation Console */}
      {isTeacher && showModPanel && (
        <aside className="lg:col-span-4 space-y-3">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-primary" />
              Teacher Moderation
            </h3>

            <button
              type="button"
              onClick={() => updateSettings({ locked: !settings.locked })}
              className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                settings.locked
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                  : 'border-border bg-background hover:bg-accent'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {settings.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {settings.locked ? 'Chat Locked (Exam Mode)' : 'Chat Open for Students'}
              </span>
              <span className="text-[10px]">{settings.locked ? 'ON' : 'OFF'}</span>
            </button>

            <label className="flex items-center justify-between text-xs rounded-xl border border-border bg-background px-3 py-2 cursor-pointer">
              <span>Auto-filter unsafe words &amp; phone #s</span>
              <input
                type="checkbox"
                checked={settings.autoModerate}
                onChange={(e) => updateSettings({ autoModerate: e.target.checked })}
                className="accent-primary"
              />
            </label>

            <label className="flex items-center justify-between text-xs rounded-xl border border-border bg-background px-3 py-2 cursor-pointer">
              <span>Require manual approval for all posts</span>
              <input
                type="checkbox"
                checked={settings.requireApproval}
                onChange={(e) => updateSettings({ requireApproval: e.target.checked })}
                className="accent-primary"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Blocked Words / Filters
            </p>
            <form onSubmit={handleAddBlockedWord} className="flex gap-1.5">
              <input
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Add blocked word..."
                className="flex-1 min-w-0 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
              >
                Add
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {settings.blockedWords.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() =>
                    updateSettings({
                      blockedWords: settings.blockedWords.filter((w) => w !== word),
                    })
                  }
                  className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[10px] hover:border-rose-500/40 hover:text-rose-500 cursor-pointer"
                  title="Click to remove filter"
                >
                  {word} ×
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Student Mute Controls
            </p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {activeClass.students.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium">
                    {st.name}{' '}
                    <span className="text-[10px] text-muted-foreground font-mono">{st.rollNo}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleMuteStudent(st.id)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                      st.muted
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {st.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                    {st.muted ? 'Muted' : 'Active'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
