import React, { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  CalendarClock,
  ExternalLink,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  LmsClass,
  LmsPoll,
  LmsResource,
  LmsStudent,
  LmsTimetableSlot,
} from './lmsTypes';
import { soundFx } from '../../../utils/soundFx';

interface LmsScheduleResourcesPanelProps {
  mode: 'schedule' | 'resources';
  activeClass: LmsClass;
  viewerRole: 'teacher' | 'student';
  activeStudent: LmsStudent | null;
  onUpdateClass: (updater: (cls: LmsClass) => LmsClass) => void;
}

const DAYS: LmsTimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const LmsScheduleResourcesPanel: React.FC<LmsScheduleResourcesPanelProps> = ({
  mode,
  activeClass,
  viewerRole,
  activeStudent,
  onUpdateClass,
}) => {
  const isTeacher = viewerRole === 'teacher';
  const voterId = isTeacher ? 'teacher' : activeStudent?.id || 'student';

  // Timetable state
  const [slotDay, setSlotDay] = useState<LmsTimetableSlot['day']>('Mon');
  const [slotTime, setSlotTime] = useState('09:00 – 09:45');
  const [slotSubject, setSlotSubject] = useState('');
  const [slotRoom, setSlotRoom] = useState('Room 101');

  // Poll state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollOpt3, setPollOpt3] = useState('');

  // Resource state
  const [resTitle, setResTitle] = useState('');
  const [resType, setResType] = useState<LmsResource['type']>('PDF');
  const [resTopic, setResTopic] = useState('');
  const [resUrl, setResUrl] = useState('');

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotSubject.trim()) return;
    soundFx.playDockTap();
    onUpdateClass((cls) => ({
      ...cls,
      timetable: [
        ...cls.timetable,
        {
          id: `tt-${Date.now()}`,
          day: slotDay,
          time: slotTime.trim() || '09:00 – 09:45',
          subject: slotSubject.trim(),
          room: slotRoom.trim() || 'Room 101',
        },
      ],
    }));
    setSlotSubject('');
  };

  const handleAddPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = [pollOpt1, pollOpt2, pollOpt3]
      .map((s) => s.trim())
      .filter(Boolean);
    if (!pollQuestion.trim() || opts.length < 2) return;
    soundFx.playDockTap();
    const poll: LmsPoll = {
      id: `poll-${Date.now()}`,
      question: pollQuestion.trim(),
      options: opts.map((label, idx) => ({ id: `op-${Date.now()}-${idx}`, label, votes: [] })),
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onUpdateClass((cls) => ({ ...cls, polls: [poll, ...cls.polls] }));
    setPollQuestion('');
    setPollOpt1('');
    setPollOpt2('');
    setPollOpt3('');
  };

  const handleVote = (pollId: string, optionId: string) => {
    soundFx.playDockTap();
    onUpdateClass((cls) => ({
      ...cls,
      polls: cls.polls.map((poll) => {
        if (poll.id !== pollId || !poll.active) return poll;
        return {
          ...poll,
          options: poll.options.map((op) => {
            const without = op.votes.filter((v) => v !== voterId);
            return op.id === optionId
              ? { ...op, votes: [...without, voterId] }
              : { ...op, votes: without };
          }),
        };
      }),
    }));
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim() || !resUrl.trim()) return;
    soundFx.playDockTap();
    const safeUrl = /^https?:\/\//i.test(resUrl.trim()) ? resUrl.trim() : `https://${resUrl.trim()}`;
    onUpdateClass((cls) => ({
      ...cls,
      resources: [
        {
          id: `res-${Date.now()}`,
          title: resTitle.trim(),
          type: resType,
          topic: resTopic.trim() || 'General',
          url: safeUrl,
          addedAt: new Date().toISOString().slice(0, 10),
        },
        ...cls.resources,
      ],
    }));
    setResTitle('');
    setResTopic('');
    setResUrl('');
  };

  if (mode === 'resources') {
    return (
      <div className="space-y-4">
        {isTeacher && (
          <form
            onSubmit={handleAddResource}
            className="rounded-2xl border border-border bg-card p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5"
          >
            <input
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              placeholder="Resource title (e.g., 5054 Waves Formula Pack)"
              className="md:col-span-4 rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
            />
            <select
              value={resType}
              onChange={(e) => setResType(e.target.value as LmsResource['type'])}
              className="md:col-span-2 rounded-xl border border-border bg-background px-2.5 py-2 text-xs outline-none"
            >
              <option value="PDF">PDF</option>
              <option value="Worksheet">Worksheet</option>
              <option value="Video">Video</option>
              <option value="Link">Link</option>
            </select>
            <input
              value={resTopic}
              onChange={(e) => setResTopic(e.target.value)}
              placeholder="Topic"
              className="md:col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
            />
            <input
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              placeholder="https://..."
              className="md:col-span-3 rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
            />
            <button
              type="submit"
              className="md:col-span-1 rounded-xl bg-primary text-primary-foreground text-xs font-semibold px-3 py-2 cursor-pointer inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeClass.resources.map((res) => (
            <div
              key={res.id}
              className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-primary/12 text-primary px-2 py-0.5 text-[10px] font-semibold">
                    <FileText className="w-3 h-3" /> {res.type}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{res.addedAt}</span>
                </div>
                <p className="text-sm font-bold leading-snug">{res.title}</p>
                <p className="text-xs text-muted-foreground">Topic: {res.topic}</p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
                <a
                  href={res.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Open Resource <ExternalLink className="w-3 h-3" />
                </a>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClass((cls) => ({
                        ...cls,
                        resources: cls.resources.map((r) =>
                          r.id === res.id ? { ...r, bookmarked: !r.bookmarked } : r,
                        ),
                      }))
                    }
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      res.bookmarked ? 'text-amber-500 bg-amber-500/10' : 'text-muted-foreground hover:bg-accent'
                    }`}
                    aria-label="Bookmark resource"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                  </button>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClass((cls) => ({
                          ...cls,
                          resources: cls.resources.filter((r) => r.id !== res.id),
                        }))
                      }
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Delete resource"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {activeClass.resources.length === 0 && (
            <div className="md:col-span-2 rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No shared study materials yet.
            </div>
          )}
        </div>
      </div>
    );
  }

  // Schedule & Live Polls mode
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Weekly Timetable */}
      <section className="xl:col-span-7 rounded-2xl border border-border bg-card p-4 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <CalendarClock className="w-4 h-4 text-primary" />
          Weekly Class Timetable
        </h2>

        {isTeacher && (
          <form onSubmit={handleAddSlot} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <select
              value={slotDay}
              onChange={(e) => setSlotDay(e.target.value as LmsTimetableSlot['day'])}
              className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              value={slotTime}
              onChange={(e) => setSlotTime(e.target.value)}
              placeholder="09:00 – 09:45"
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            />
            <input
              value={slotSubject}
              onChange={(e) => setSlotSubject(e.target.value)}
              placeholder="Topic / Period"
              className="col-span-2 sm:col-span-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            />
            <input
              value={slotRoom}
              onChange={(e) => setSlotRoom(e.target.value)}
              placeholder="Room"
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-primary text-primary-foreground text-xs font-semibold px-2.5 py-1.5 cursor-pointer"
            >
              + Add
            </button>
          </form>
        )}

        <div className="space-y-2">
          {activeClass.timetable.map((slot) => (
            <div
              key={slot.id}
              className="rounded-xl border border-border bg-background px-3 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="rounded-lg bg-primary/12 text-primary px-2.5 py-1 text-[11px] font-bold font-mono shrink-0">
                  {slot.day}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{slot.subject}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {slot.time} · {slot.room}
                  </p>
                </div>
              </div>
              {isTeacher && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateClass((cls) => ({
                      ...cls,
                      timetable: cls.timetable.filter((t) => t.id !== slot.id),
                    }))
                  }
                  className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                  aria-label="Remove slot"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          {activeClass.timetable.length === 0 && (
            <p className="text-xs text-muted-foreground py-4 text-center">No timetable slots added yet.</p>
          )}
        </div>
      </section>

      {/* Live Classroom Polls */}
      <section className="xl:col-span-5 rounded-2xl border border-border bg-card p-4 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <BarChart3 className="w-4 h-4 text-primary" />
          Live Classroom Polls
        </h2>

        {isTeacher && (
          <form onSubmit={handleAddPoll} className="space-y-2 border-b border-border pb-3">
            <input
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask the class a quick poll question..."
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none"
            />
            <div className="grid grid-cols-1 gap-1.5">
              <input
                value={pollOpt1}
                onChange={(e) => setPollOpt1(e.target.value)}
                placeholder="Option 1"
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none"
              />
              <input
                value={pollOpt2}
                onChange={(e) => setPollOpt2(e.target.value)}
                placeholder="Option 2"
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none"
              />
              <input
                value={pollOpt3}
                onChange={(e) => setPollOpt3(e.target.value)}
                placeholder="Option 3 (optional)"
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-primary text-primary-foreground text-xs font-semibold py-1.5 cursor-pointer"
            >
              Launch Live Poll
            </button>
          </form>
        )}

        <div className="space-y-3">
          {activeClass.polls.map((poll) => {
            const totalVotes = poll.options.reduce((s, o) => s + o.votes.length, 0);
            return (
              <div key={poll.id} className="rounded-xl border border-border bg-background p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold leading-snug">{poll.question}</p>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateClass((cls) => ({
                          ...cls,
                          polls: cls.polls.filter((p) => p.id !== poll.id),
                        }))
                      }
                      className="text-rose-500 hover:bg-rose-500/10 rounded p-1 cursor-pointer"
                      aria-label="Delete poll"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {poll.options.map((op) => {
                    const pct = totalVotes > 0 ? Math.round((op.votes.length / totalVotes) * 100) : 0;
                    const voted = op.votes.includes(voterId);
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => handleVote(poll.id, op.id)}
                        className={`w-full relative overflow-hidden rounded-lg border px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                          voted ? 'border-primary' : 'border-border hover:border-primary/40'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-primary/15 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2">
                          <span className="font-medium">{op.label}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {pct}% ({op.votes.length})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {totalVotes} total vote{totalVotes === 1 ? '' : 's'} · Tap an option to vote
                </p>
              </div>
            );
          })}
          {activeClass.polls.length === 0 && (
            <p className="text-xs text-muted-foreground py-4 text-center">No active polls yet.</p>
          )}
        </div>
      </section>
    </div>
  );
};
