import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  FolderOpen,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { runUnifiedText } from '../../utils/localLlm';
import { soundFx } from '../../utils/soundFx';
import type { ScholarState } from '../../utils/storage';
import {
  computeAttendanceRate,
  computeGradeLetter,
  DEFAULT_CHAT_SETTINGS,
  LMS_STORAGE_KEY,
  loadClasses,
  loadMarketListings,
  MARKET_STORAGE_KEY,
  type LmsClass,
  type LmsStudent,
  type MarketListing,
} from './lms/lmsTypes';
import { ClassChatPanel } from './lms/ClassChatPanel';
import { CampusMarketPanel } from './lms/CampusMarketPanel';
import { LmsScheduleResourcesPanel } from './lms/LmsScheduleResourcesPanel';

interface TeacherLmsAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
}

type LmsTab =
  | 'overview'
  | 'chat'
  | 'marketplace'
  | 'roster'
  | 'assignments'
  | 'gradebook'
  | 'schedule'
  | 'resources'
  | 'ai-builder';

export const TeacherLmsApp: React.FC<TeacherLmsAppProps> = ({ state }) => {
  const [classes, setClasses] = useState<LmsClass[]>(loadClasses);
  const [marketListings, setMarketListings] = useState<MarketListing[]>(loadMarketListings);
  const [activeClassId, setActiveClassId] = useState<string>(() => loadClasses()[0]?.id || '');
  const [tab, setTab] = useState<LmsTab>('overview');
  const [viewerRole, setViewerRole] = useState<'teacher' | 'student'>('teacher');
  const [activeStudentId, setActiveStudentId] = useState<string>(() => loadClasses()[0]?.students[0]?.id || '');
  const [attendanceDate, setAttendanceDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [copiedReportId, setCopiedReportId] = useState<string | null>(null);

  // Add forms
  const [newClassName, setNewClassName] = useState('');
  const [newClassBoard, setNewClassBoard] = useState('CAIE O Level');
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentRoll, setNewStudentRoll] = useState('');
  const [newAsgTitle, setNewAsgTitle] = useState('');
  const [newAsgMax, setNewAsgMax] = useState('20');
  const [newAsgRubric, setNewAsgRubric] = useState('');
  const [newAnnouncement, setNewAnnouncement] = useState('');

  // AI Quiz / Lesson / Grading Assistant
  const [aiTopic, setAiTopic] = useState('Newton Laws & Momentum (5054)');
  const [aiMode, setAiMode] = useState<'quiz' | 'lesson' | 'rubric'>('quiz');
  const [aiOutput, setAiOutput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const persistClasses = (next: LmsClass[]) => {
    setClasses(next);
    try {
      window.localStorage.setItem(LMS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const persistMarket = (next: MarketListing[]) => {
    setMarketListings(next);
    try {
      window.localStorage.setItem(MARKET_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) || classes[0] || null,
    [classes, activeClassId],
  );

  const activeStudent: LmsStudent | null = useMemo(() => {
    if (!activeClass || activeClass.students.length === 0) return null;
    return activeClass.students.find((s) => s.id === activeStudentId) || activeClass.students[0];
  }, [activeClass, activeStudentId]);

  const updateActiveClass = (updater: (cls: LmsClass) => LmsClass) => {
    if (!activeClass) return;
    persistClasses(classes.map((c) => (c.id === activeClass.id ? updater(c) : c)));
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    soundFx.playDockTap();
    const created: LmsClass = {
      id: `cls-${Date.now()}`,
      name: newClassName.trim(),
      board: newClassBoard.trim() || 'General',
      subject: newClassName.trim(),
      students: [],
      assignments: [],
      announcements: [],
      chatMessages: [
        {
          id: `msg-${Date.now()}`,
          senderId: 'teacher',
          senderName: 'Teacher (Moderator)',
          senderRole: 'teacher',
          text: 'Welcome to this class! All chat messages are monitored by the teacher.',
          createdAt: new Date().toISOString(),
          status: 'approved',
          pinned: true,
        },
      ],
      chatSettings: DEFAULT_CHAT_SETTINGS,
      timetable: [],
      resources: [],
      polls: [],
    };
    persistClasses([created, ...classes]);
    setActiveClassId(created.id);
    setNewClassName('');
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentName.trim()) return;
    soundFx.playDockTap();
    const newId = `st-${Date.now()}`;
    updateActiveClass((cls) => ({
      ...cls,
      students: [
        ...cls.students,
        {
          id: newId,
          name: newStudentName.trim(),
          rollNo: newStudentRoll.trim() || `ID-${cls.students.length + 1}`,
          attendance: {},
          scores: {},
          xp: 50,
        },
      ],
    }));
    setActiveStudentId(newId);
    setNewStudentName('');
    setNewStudentRoll('');
  };

  const handleAddAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAsgTitle.trim()) return;
    soundFx.playDockTap();
    updateActiveClass((cls) => ({
      ...cls,
      assignments: [
        ...cls.assignments,
        {
          id: `asg-${Date.now()}`,
          title: newAsgTitle.trim(),
          dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          maxMarks: Math.max(1, Number(newAsgMax) || 20),
          rubric: newAsgRubric.trim() || 'Accuracy, method marks, and presentation.',
          submissionsCount: 0,
        },
      ],
    }));
    setNewAsgTitle('');
    setNewAsgRubric('');
  };

  const handleAddAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnouncement.trim()) return;
    soundFx.playDockTap();
    updateActiveClass((cls) => ({
      ...cls,
      announcements: [
        { id: `ann-${Date.now()}`, text: newAnnouncement.trim(), date: new Date().toISOString().slice(0, 10) },
        ...cls.announcements,
      ],
    }));
    setNewAnnouncement('');
  };

  const handleCycleAttendance = (studentId: string) => {
    if (viewerRole !== 'teacher') return;
    soundFx.playDockTap();
    const order: Array<'present' | 'late' | 'absent'> = ['present', 'late', 'absent'];
    updateActiveClass((cls) => ({
      ...cls,
      students: cls.students.map((st) => {
        if (st.id !== studentId) return st;
        const curr = st.attendance[attendanceDate] || 'absent';
        const next = order[(order.indexOf(curr) + 1) % order.length];
        return {
          ...st,
          attendance: { ...st.attendance, [attendanceDate]: next },
          xp: (st.xp ?? 0) + (next === 'present' ? 10 : 0),
        };
      }),
    }));
  };

  const handleUpdateScore = (studentId: string, asgId: string, val: string) => {
    if (viewerRole !== 'teacher') return;
    const num = Number(val);
    if (!Number.isFinite(num)) return;
    updateActiveClass((cls) => ({
      ...cls,
      students: cls.students.map((st) =>
        st.id === studentId ? { ...st, scores: { ...st.scores, [asgId]: Math.max(0, num) } } : st,
      ),
    }));
  };

  const handleExportCsv = () => {
    if (!activeClass) return;
    const headers = ['Roll No', 'Student Name', 'Attendance %', ...activeClass.assignments.map((a) => `${a.title} (/${a.maxMarks})`), 'Average %', 'Grade'];
    const totalMax = activeClass.assignments.reduce((s, a) => s + a.maxMarks, 0);
    const rows = activeClass.students.map((st) => {
      const earned = activeClass.assignments.reduce((s, a) => s + (st.scores[a.id] ?? 0), 0);
      const pct = totalMax > 0 ? Math.round((earned / totalMax) * 100) : 0;
      return [
        st.rollNo,
        st.name,
        `${computeAttendanceRate(st)}%`,
        ...activeClass.assignments.map((a) => String(st.scores[a.id] ?? 0)),
        `${pct}%`,
        computeGradeLetter(pct),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeClass.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-gradebook.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
  };

  const handleCopyReportCard = (st: LmsStudent) => {
    if (!activeClass) return;
    const totalMax = activeClass.assignments.reduce((s, a) => s + a.maxMarks, 0);
    const earned = activeClass.assignments.reduce((s, a) => s + (st.scores[a.id] ?? 0), 0);
    const pct = totalMax > 0 ? Math.round((earned / totalMax) * 100) : 0;
    const text = [
      `Scholar OS Progress Report — ${activeClass.name} (${activeClass.board})`,
      `Student: ${st.name} (${st.rollNo})`,
      `Attendance: ${computeAttendanceRate(st)}%`,
      `Overall Score: ${earned}/${totalMax} (${pct}% · Grade ${computeGradeLetter(pct)})`,
      `Assignments: ${activeClass.assignments.map((a) => `${a.title}: ${st.scores[a.id] ?? 0}/${a.maxMarks}`).join(' | ')}`,
    ].join('\n');
    void navigator.clipboard?.writeText(text);
    setCopiedReportId(st.id);
    window.setTimeout(() => setCopiedReportId(null), 1800);
  };

  const handleInquiryToChat = (listing: MarketListing) => {
    if (!activeClass) return;
    const buyerName = viewerRole === 'teacher' ? 'Teacher (Moderator)' : activeStudent?.name || 'Student';
    const buyerId = viewerRole === 'teacher' ? 'teacher' : activeStudent?.id || 'student';
    updateActiveClass((cls) => ({
      ...cls,
      chatMessages: [
        ...cls.chatMessages,
        {
          id: `msg-${Date.now()}`,
          senderId: buyerId,
          senderName: buyerName,
          senderRole: viewerRole,
          text: `Hi ${listing.sellerName}, I'm interested in your marketplace listing: "${listing.title}" (${listing.pricePkr === 0 ? 'Free' : `PKR ${listing.pricePkr}`}) at ${listing.pickupSpot}.`,
          createdAt: new Date().toISOString(),
          status: 'approved',
        },
      ],
    }));
    setTab('chat');
  };

  const handleGenerateAi = async () => {
    if (!aiTopic.trim() || aiBusy) return;
    setAiBusy(true);
    setAiOutput('');
    try {
      const prompt =
        aiMode === 'quiz'
          ? `Create a 5-question exam-ready quiz (3 MCQs + 2 structured short questions) with a concise mark scheme for teachers on: "${aiTopic}". Board: ${activeClass?.board || 'O Level'}.`
          : aiMode === 'lesson'
          ? `Create a structured 45-minute classroom lesson plan (Objectives, Warm-up, Core Explanation, Worked Example, Exit Ticket) for: "${aiTopic}". Board: ${activeClass?.board || 'O Level'}.`
          : `Write a clear 20-mark grading rubric with band descriptors (A*, A, B, C, Needs Help) for an assignment on: "${aiTopic}".`;
      const out = await runUnifiedText({
        state,
        prompt,
        profileSummary: `Teacher LMS · ${activeClass?.board || 'All Boards'}`,
        maxNewTokens: 520,
      });
      setAiOutput(out.text);
    } catch (err) {
      setAiOutput(err instanceof Error ? err.message : 'AI generation failed. Check AI Settings.');
    } finally {
      setAiBusy(false);
    }
  };

  const classAverage = useMemo(() => {
    if (!activeClass || activeClass.assignments.length === 0 || activeClass.students.length === 0) return 0;
    const totalMax = activeClass.assignments.reduce((s, a) => s + a.maxMarks, 0);
    if (totalMax <= 0) return 0;
    const sumPct = activeClass.students.reduce((s, st) => {
      const earned = activeClass.assignments.reduce((aSum, a) => aSum + (st.scores[a.id] ?? 0), 0);
      return s + (earned / totalMax) * 100;
    }, 0);
    return Math.round(sumPct / activeClass.students.length);
  }, [activeClass]);

  const flaggedChatCount = activeClass?.chatMessages.filter((m) => m.status === 'flagged').length ?? 0;
  const pendingMarketCount = marketListings.filter((l) => l.status === 'pending').length;

  const leaderboard = useMemo(() => {
    if (!activeClass) return [];
    return [...activeClass.students].sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0)).slice(0, 5);
  }, [activeClass]);

  const navItems: Array<{
    id: LmsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: BookOpen },
    { id: 'chat', label: 'Class Chat', icon: MessageSquare, badge: viewerRole === 'teacher' ? flaggedChatCount : 0 },
    { id: 'marketplace', label: 'Books & Market', icon: ShoppingBag, badge: viewerRole === 'teacher' ? pendingMarketCount : 0 },
    { id: 'roster', label: 'Attendance', icon: Users },
    { id: 'assignments', label: 'Assignments', icon: ClipboardList },
    { id: 'gradebook', label: 'Gradebook', icon: CalendarCheck },
    { id: 'schedule', label: 'Timetable & Polls', icon: CalendarClock },
    { id: 'resources', label: 'Resources', icon: FolderOpen },
    { id: 'ai-builder', label: 'AI Builder', icon: Sparkles },
  ];

  return (
    <div className="flex h-full min-h-0 bg-background text-foreground">
      {/* Left Classes Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-border bg-card/60">
        <div className="p-3.5 border-b border-border space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-bold">Scholar LMS</p>
              <p className="text-[10px] text-muted-foreground">Teachers &amp; Students Hub</p>
            </div>
          </div>

          {viewerRole === 'teacher' && (
            <form onSubmit={handleAddClass} className="space-y-1.5 pt-1">
              <input
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="New class name..."
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none"
              />
              <div className="flex gap-1">
                <input
                  value={newClassBoard}
                  onChange={(e) => setNewClassBoard(e.target.value)}
                  placeholder="Board"
                  className="flex-1 min-w-0 rounded-lg border border-border bg-background px-2 py-1 text-[11px] outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground cursor-pointer"
                  aria-label="Add class"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {classes.map((cls) => {
            const active = cls.id === activeClass?.id;
            const clsFlagged = cls.chatMessages.filter((m) => m.status === 'flagged').length;
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => setActiveClassId(cls.id)}
                className={`w-full rounded-xl p-2.5 text-left transition cursor-pointer ${
                  active ? 'bg-primary/12 text-primary font-semibold' : 'hover:bg-accent text-foreground'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs truncate">{cls.name}</p>
                  {viewerRole === 'teacher' && clsFlagged > 0 && (
                    <span className="rounded-full bg-amber-500 text-black text-[9px] font-bold px-1.5 py-0.5 shrink-0">
                      {clsFlagged}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground truncate">
                  {cls.board} · {cls.students.length} students
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main LMS Workspace */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="border-b border-border bg-card/85 px-4 py-2.5 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-sm sm:text-base font-bold">{activeClass?.name || 'Scholar LMS'}</h1>
              <p className="text-[11px] text-muted-foreground">
                {activeClass?.board} · Avg: {classAverage}% · {viewerRole === 'teacher' ? 'Teacher Moderator View' : `Student View: ${activeStudent?.name || 'Guest'}`}
              </p>
            </div>

            {/* Role View Switcher */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setViewerRole('teacher')}
                  className={`rounded-md px-2.5 py-1 cursor-pointer ${
                    viewerRole === 'teacher' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                  }`}
                >
                  Teacher
                </button>
                <button
                  type="button"
                  onClick={() => setViewerRole('student')}
                  className={`rounded-md px-2.5 py-1 cursor-pointer ${
                    viewerRole === 'student' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                  }`}
                >
                  Student
                </button>
              </div>

              {viewerRole === 'student' && activeClass && activeClass.students.length > 0 && (
                <select
                  value={activeStudent?.id || ''}
                  onChange={(e) => setActiveStudentId(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-medium outline-none"
                  aria-label="Preview as student"
                >
                  {activeClass.students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.rollNo})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {navItems.map(({ id, label, icon: Icon, badge }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  tab === id ? 'bg-primary text-primary-foreground' : 'hover:bg-accent text-muted-foreground'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
                {badge && badge > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none ${
                      tab === id ? 'bg-white text-black' : 'bg-amber-500 text-black'
                    }`}
                  >
                    {badge}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {tab === 'overview' && activeClass && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-[11px] text-muted-foreground">Enrolled Students</p>
                  <p className="text-2xl font-bold mt-1">{activeClass.students.length}</p>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-[11px] text-muted-foreground">Class Average</p>
                  <p className="text-2xl font-bold text-primary mt-1">{classAverage}%</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('chat')}
                  className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 cursor-pointer"
                >
                  <p className="text-[11px] text-muted-foreground">Moderation Queue</p>
                  <p className="text-2xl font-bold text-amber-500 mt-1">{flaggedChatCount}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('marketplace')}
                  className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 cursor-pointer"
                >
                  <p className="text-[11px] text-muted-foreground">Market Listings</p>
                  <p className="text-2xl font-bold text-emerald-500 mt-1">{marketListings.length}</p>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-4 space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-primary" />
                    Class Announcements
                  </h2>
                  {viewerRole === 'teacher' && (
                    <form onSubmit={handleAddAnnouncement} className="flex gap-2">
                      <input
                        value={newAnnouncement}
                        onChange={(e) => setNewAnnouncement(e.target.value)}
                        placeholder="Post an announcement to this class..."
                        className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                      >
                        Post
                      </button>
                    </form>
                  )}
                  <div className="space-y-2">
                    {activeClass.announcements.map((a) => (
                      <div key={a.id} className="rounded-lg border border-border bg-background p-3 flex items-start justify-between gap-3">
                        <p className="text-xs">{a.text}</p>
                        <span className="text-[10px] text-muted-foreground shrink-0">{a.date}</span>
                      </div>
                    ))}
                    {activeClass.announcements.length === 0 && (
                      <p className="text-xs text-muted-foreground">No announcements yet.</p>
                    )}
                  </div>
                </section>

                <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-4 space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    Participation Leaderboard (XP)
                  </h2>
                  <div className="space-y-2">
                    {leaderboard.map((st, idx) => (
                      <div key={st.id} className="rounded-lg border border-border bg-background px-3 py-2 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-primary">#{idx + 1}</span>
                          <span className="font-medium truncate">{st.name}</span>
                        </div>
                        <span className="font-mono font-bold text-amber-500 shrink-0">{st.xp ?? 0} XP</span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}

          {tab === 'chat' && activeClass && (
            <ClassChatPanel
              activeClass={activeClass}
              viewerRole={viewerRole}
              activeStudent={activeStudent}
              onUpdateClass={updateActiveClass}
            />
          )}

          {tab === 'marketplace' && (
            <CampusMarketPanel
              listings={marketListings}
              onSaveListings={persistMarket}
              activeClass={activeClass}
              viewerRole={viewerRole}
              activeStudent={activeStudent}
              onInquiryToChat={handleInquiryToChat}
            />
          )}

          {tab === 'roster' && activeClass && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {viewerRole === 'teacher' ? (
                  <form onSubmit={handleAddStudent} className="flex flex-wrap gap-2">
                    <input
                      value={newStudentName}
                      onChange={(e) => setNewStudentName(e.target.value)}
                      placeholder="Student full name"
                      className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none"
                    />
                    <input
                      value={newStudentRoll}
                      onChange={(e) => setNewStudentRoll(e.target.value)}
                      placeholder="Roll No"
                      className="w-28 rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
                    >
                      Add Student
                    </button>
                  </form>
                ) : (
                  <p className="text-xs text-muted-foreground">Attendance sheet (view-only in Student mode).</p>
                )}
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="rounded-xl border border-border overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/60 text-left">
                    <tr>
                      <th className="p-3">Roll</th>
                      <th className="p-3">Student</th>
                      <th className="p-3">Status ({attendanceDate})</th>
                      <th className="p-3">Attendance %</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {activeClass.students.map((st) => {
                      const status = st.attendance[attendanceDate] || 'absent';
                      const rate = computeAttendanceRate(st);
                      return (
                        <tr key={st.id} className="bg-card">
                          <td className="p-3 font-mono text-muted-foreground">{st.rollNo}</td>
                          <td className="p-3 font-medium">
                            {st.name}
                            {st.muted && (
                              <span className="ml-2 rounded bg-rose-500/15 text-rose-500 px-1.5 py-0.5 text-[10px]">
                                Chat Muted
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              disabled={viewerRole !== 'teacher'}
                              onClick={() => handleCycleAttendance(st.id)}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${
                                viewerRole === 'teacher' ? 'cursor-pointer' : 'cursor-default'
                              } ${
                                status === 'present'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : status === 'late'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {status}
                            </button>
                          </td>
                          <td className="p-3 font-mono font-semibold">{rate}%</td>
                          <td className="p-3 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleCopyReportCard(st)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded border border-border hover:bg-accent cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedReportId === st.id ? 'Copied!' : 'Report'}
                            </button>
                            {viewerRole === 'teacher' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveClass((cls) => ({
                                    ...cls,
                                    students: cls.students.filter((x) => x.id !== st.id),
                                  }))
                                }
                                className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer align-middle"
                                aria-label="Remove student"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === 'assignments' && activeClass && (
            <section className="space-y-4">
              {viewerRole === 'teacher' && (
                <form onSubmit={handleAddAssignment} className="grid grid-cols-1 md:grid-cols-12 gap-2">
                  <input
                    value={newAsgTitle}
                    onChange={(e) => setNewAsgTitle(e.target.value)}
                    placeholder="Assignment title..."
                    className="md:col-span-5 rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
                  />
                  <input
                    value={newAsgRubric}
                    onChange={(e) => setNewAsgRubric(e.target.value)}
                    placeholder="Marking rubric summary..."
                    className="md:col-span-4 rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
                  />
                  <input
                    type="number"
                    value={newAsgMax}
                    onChange={(e) => setNewAsgMax(e.target.value)}
                    min={1}
                    max={500}
                    className="md:col-span-1 rounded-lg border border-border bg-background px-2.5 py-2 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="md:col-span-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
                  >
                    Create
                  </button>
                </form>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeClass.assignments.map((a) => (
                  <div key={a.id} className="rounded-xl border border-border bg-card p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{a.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Due {a.dueDate} · {a.maxMarks} marks
                        </p>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    </div>
                    <p className="text-xs text-muted-foreground">Rubric: {a.rubric}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'gradebook' && activeClass && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Automatic percentages &amp; CAIE-style grade bands (A*, A, B, C, D, U).
                </p>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-accent cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
              <div className="rounded-xl border border-border overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/60 text-left">
                    <tr>
                      <th className="p-3">Student</th>
                      {activeClass.assignments.map((a) => (
                        <th key={a.id} className="p-3 whitespace-nowrap">
                          {a.title} <span className="text-muted-foreground">(/{a.maxMarks})</span>
                        </th>
                      ))}
                      <th className="p-3">Average</th>
                      <th className="p-3">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {activeClass.students.map((st) => {
                      const max = activeClass.assignments.reduce((s, a) => s + a.maxMarks, 0);
                      const earned = activeClass.assignments.reduce((s, a) => s + (st.scores[a.id] ?? 0), 0);
                      const pct = max > 0 ? Math.round((earned / max) * 100) : 0;
                      return (
                        <tr key={st.id} className="bg-card">
                          <td className="p-3 font-medium whitespace-nowrap">{st.name}</td>
                          {activeClass.assignments.map((a) => (
                            <td key={a.id} className="p-2">
                              <input
                                type="number"
                                min={0}
                                max={a.maxMarks}
                                disabled={viewerRole !== 'teacher'}
                                value={st.scores[a.id] ?? ''}
                                onChange={(e) => handleUpdateScore(st.id, a.id, e.target.value)}
                                className="w-16 rounded border border-border bg-background px-2 py-1 text-xs disabled:opacity-70"
                              />
                            </td>
                          ))}
                          <td className="p-3 font-bold text-primary">{pct}%</td>
                          <td className="p-3 font-mono font-bold">{computeGradeLetter(pct)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'schedule' && activeClass && (
            <LmsScheduleResourcesPanel
              mode="schedule"
              activeClass={activeClass}
              viewerRole={viewerRole}
              activeStudent={activeStudent}
              onUpdateClass={updateActiveClass}
            />
          )}

          {tab === 'resources' && activeClass && (
            <LmsScheduleResourcesPanel
              mode="resources"
              activeClass={activeClass}
              viewerRole={viewerRole}
              activeStudent={activeStudent}
              onUpdateClass={updateActiveClass}
            />
          )}

          {tab === 'ai-builder' && (
            <section className="space-y-3 max-w-3xl">
              <div className="flex flex-wrap gap-2">
                {(['quiz', 'lesson', 'rubric'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAiMode(m)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                      aiMode === m ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {m === 'quiz' ? 'Exam Quiz Builder' : m === 'lesson' ? '45-Min Lesson Plan' : 'Grading Rubric'}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Enter topic & syllabus code..."
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none"
                />
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleGenerateAi()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiBusy ? 'Generating...' : 'Generate'}
                </button>
              </div>
              {aiOutput && (
                <div className="rounded-xl border border-border bg-card p-4 text-xs whitespace-pre-wrap leading-relaxed select-text">
                  {aiOutput}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
