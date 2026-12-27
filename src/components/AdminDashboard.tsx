import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  ExternalLink,
  GraduationCap,
  Link2,
  Plus,
  Presentation,
  RefreshCw,
  Server,
  Trash2,
} from 'lucide-react';
import type { VerifiedLicense } from '@/src/utils/license';
import { PitchDeckSection } from './landing/PitchDeckSection';
import { LandingMotionProvider } from './landing/LandingMotionContext';
import { BitmapSvgText, PixelIcon } from './landing/PixelGraphics';
import { ScrollProgressBar } from './landing/MotionVisuals';
import { TOKENS } from './landing/glyphs';

interface AdminDashboardProps {
  license: VerifiedLicense;
  adminReceipt: string;
  deviceId: string;
  onEnterOs: (openAppId?: string) => void;
  onBack: () => void;
}

type AdminTab = 'overview' | 'pitch-deck' | 'teachers' | 'developer';

interface RedirectItem {
  slug: string;
  label: string;
  targetUrl: string;
  category: 'revenue' | 'school' | 'social' | 'campaign';
  hits: number;
  createdAt: string;
}

interface DevStatus {
  ok: boolean;
  nodeVersion: string;
  env: string;
  uptimeSec: number;
  memoryMb: { rss: number; heapUsed: number };
  aiProviders: Record<string, boolean>;
  services: {
    databaseSql: boolean;
    firebaseAdmin: boolean;
    patreonConfigured: boolean;
    adminPasswordSource: string;
    edgeTtsReady: boolean;
    compilerSandboxCount: number;
  };
  redirectsCount: number;
  totalRedirectHits: number;
  endpoints: Array<{ method: string; path: string; auth: string; desc: string }>;
  timestamp: string;
}

interface TeacherRecord {
  id: string;
  name: string;
  school: string;
  board: string;
  seats: number;
  status: 'active' | 'pilot';
}

const TEACHER_ADMIN_KEY = 'scholar_os_admin_teachers_v1';

const DEFAULT_TEACHERS: TeacherRecord[] = [
  { id: 't-1', name: 'Ms. Hina Mahmood', school: 'Beaconhouse Pilot Cohort', board: 'CAIE O Level', seats: 35, status: 'pilot' },
  { id: 't-2', name: 'Mr. Tariq Siddiqui', school: 'Federal Model College', board: 'FBISE Matric', seats: 50, status: 'active' },
];

function loadTeachers(): TeacherRecord[] {
  try {
    const raw = window.localStorage.getItem(TEACHER_ADMIN_KEY);
    if (!raw) return DEFAULT_TEACHERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_TEACHERS;
  } catch {
    return DEFAULT_TEACHERS;
  }
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  license: _license,
  adminReceipt,
  deviceId,
  onEnterOs,
  onBack,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [redirects, setRedirects] = useState<RedirectItem[]>([]);
  const [devStatus, setDevStatus] = useState<DevStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Free adoption & optional school sponsor simulator
  const [studentsCount, setStudentsCount] = useState(1200);
  const [schoolPartners, setSchoolPartners] = useState(5);
  const [sponsorMonthlyUsd, setSponsorMonthlyUsd] = useState(120);

  // Redirect creation form
  const [newSlug, setNewSlug] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newCategory, setNewCategory] = useState<'revenue' | 'school' | 'social' | 'campaign'>('campaign');

  // Teacher admin state
  const [teachers, setTeachers] = useState<TeacherRecord[]>(loadTeachers);
  const [tName, setTName] = useState('');
  const [tSchool, setTSchool] = useState('');
  const [tBoard, setTBoard] = useState('CAIE O Level');
  const [tSeats, setTSeats] = useState('35');

  // Safe API tester state
  const [testEndpoint, setTestEndpoint] = useState('/api/ai/health');
  const [testResponse, setTestResponse] = useState<string>('');
  const [testing, setTesting] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      'x-admin-receipt': adminReceipt,
      'x-admin-device-id': deviceId,
    }),
    [adminReceipt, deviceId],
  );

  const refreshBackendData = useCallback(async () => {
    setLoading(true);
    setStatusError(null);
    try {
      const [redRes, devRes] = await Promise.all([
        fetch('/api/admin/redirects', { headers: authHeaders() }),
        fetch('/api/dev/status', { headers: authHeaders() }),
      ]);
      if (redRes.ok) {
        const rd = (await redRes.json()) as { redirects?: RedirectItem[] };
        if (Array.isArray(rd.redirects)) setRedirects(rd.redirects);
      }
      if (devRes.ok) {
        const dd = (await devRes.json()) as DevStatus;
        setDevStatus(dd);
      } else {
        setStatusError('Could not load backend diagnostics (verify admin session).');
      }
    } catch {
      setStatusError('Network error while contacting backend.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void refreshBackendData();
  }, [refreshBackendData]);

  const handleSaveRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlug.trim() || !newTarget.trim()) return;
    const res = await fetch('/api/admin/redirects', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        slug: newSlug.trim(),
        label: newLabel.trim() || newSlug.trim(),
        targetUrl: newTarget.trim(),
        category: newCategory,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { redirects?: RedirectItem[] };
      if (Array.isArray(data.redirects)) setRedirects(data.redirects);
      setNewSlug('');
      setNewLabel('');
      setNewTarget('');
    }
  };

  const handleDeleteRedirect = async (slug: string) => {
    const res = await fetch(`/api/admin/redirects/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = (await res.json()) as { redirects?: RedirectItem[] };
      if (Array.isArray(data.redirects)) setRedirects(data.redirects);
    }
  };

  const saveTeachers = (next: TeacherRecord[]) => {
    setTeachers(next);
    window.localStorage.setItem(TEACHER_ADMIN_KEY, JSON.stringify(next));
  };

  const handleAddTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim() || !tSchool.trim()) return;
    saveTeachers([
      {
        id: `t-${Date.now()}`,
        name: tName.trim(),
        school: tSchool.trim(),
        board: tBoard.trim() || 'All Boards',
        seats: Math.max(1, Number(tSeats) || 35),
        status: 'pilot',
      },
      ...teachers,
    ]);
    setTName('');
    setTSchool('');
  };

  const handleToggleTeacherStatus = (id: string) => {
    saveTeachers(
      teachers.map((t) =>
        t.id === id ? { ...t, status: t.status === 'active' ? 'pilot' : 'active' } : t,
      ),
    );
  };

  const handleDeleteTeacher = (id: string) => {
    saveTeachers(teachers.filter((t) => t.id !== id));
  };

  const handleTestApi = async () => {
    setTesting(true);
    setTestResponse('');
    try {
      const res = await fetch(testEndpoint, { headers: authHeaders() });
      const text = await res.text();
      try {
        setTestResponse(`HTTP ${res.status}\n` + JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setTestResponse(`HTTP ${res.status}\n${text.slice(0, 1200)}`);
      }
    } catch (err) {
      setTestResponse(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setTesting(false);
    }
  };

  const totalHits = redirects.reduce((s, r) => s + r.hits, 0);
  const totalSeats = teachers.reduce((s, t) => s + t.seats, 0);
  const activeTeachers = teachers.filter((t) => t.status === 'active').length;
  const sponsorMrr = schoolPartners * sponsorMonthlyUsd;
  const readyServicesCount = devStatus
    ? Object.values({
        ...devStatus.aiProviders,
        databaseSql: devStatus.services.databaseSql,
        firebaseAdmin: devStatus.services.firebaseAdmin,
        edgeNeuralTts: devStatus.services.edgeTtsReady,
      }).filter(Boolean).length
    : 0;

  return (
    <div
      ref={scrollRef}
      className="scholar-landing-scope fixed inset-0 z-[225] flex flex-col bg-[var(--paper)] text-[var(--ink)] overflow-y-auto overflow-x-hidden"
    >
      <LandingMotionProvider scrollRef={scrollRef}>
        <ScrollProgressBar />

        {/* Neo-Swiss Sticky Admin Header */}
        <header
          data-surface="sodium"
          className="sticky top-0 z-40 border-b border-[var(--ink)] bg-[var(--sodium)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="btn-swiss-outline btn-sm !px-2.5 shrink-0"
              aria-label="Back to Scholar OS"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center justify-center w-5 h-5 bg-[var(--ink)] text-[var(--sodium)] shrink-0">
                  <PixelIcon name="arrow-ur" size={10} />
                </span>
                <BitmapSvgText text="ADMIN OS" cellH={2.0} fill={TOKENS.ink} bold />
              </div>
              <p className="font-mono-tech text-[10px] sm:text-[11px] text-[var(--ink)]/80 truncate">
                FREE COMMUNITY EDITION · GROWTH · PITCH DECK · TEACHERS · BACKEND
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onEnterOs('ai-datasets')}
              className="hidden md:inline-flex btn-swiss-outline btn-sm text-xs font-mono-tech font-semibold whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Datasets</span>
            </button>
            <button
              type="button"
              onClick={() => onEnterOs('teacher-lms')}
              className="hidden sm:inline-flex btn-swiss-outline btn-sm text-xs font-mono-tech font-semibold whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Teacher LMS</span>
            </button>
            <button
              type="button"
              onClick={() => onEnterOs('scholar-code')}
              className="hidden lg:inline-flex btn-swiss-outline btn-sm text-xs font-mono-tech font-semibold whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Scholar Code</span>
            </button>
            <button
              type="button"
              onClick={() => onEnterOs()}
              className="btn-swiss btn-sm text-xs font-semibold whitespace-nowrap"
            >
              <span>Open Scholar OS</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Neo-Swiss Hairline Tab Strip */}
        <nav
          data-surface="ink"
          aria-label="Admin sections"
          className="bg-[var(--ink)] text-[var(--paper)] border-b border-[var(--ink)] px-4 sm:px-6 flex items-stretch overflow-x-auto no-scrollbar shrink-0"
        >
          {(
            [
              ['overview', '01 Growth & Redirects', Link2],
              ['pitch-deck', '02 Pitch Deck (Private)', Presentation],
              ['teachers', '03 Teacher Admin', GraduationCap],
              ['developer', '04 Developer & Backend', Server],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-2 px-4 py-3 font-mono-tech text-xs font-semibold whitespace-nowrap border-r border-white/20 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--paper)] text-[var(--ink)]'
                    : 'bg-transparent text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Panel Body */}
        <main className="flex-1 bg-[var(--paper)] text-[var(--ink)]">
          {/* ================= TAB 1: GROWTH & REDIRECTS ================= */}
          {tab === 'overview' && (
            <div className="swiss-container py-6 sm:py-8 space-y-6">
              {/* Top Section Banner */}
              <div className="border-2 border-[var(--ink)] bg-[var(--sodium)] p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="font-mono-tech text-xs font-semibold text-[var(--rust-text)]">
                    01 / FREE WEB OS &amp; MOBILE PWA COMMAND
                  </p>
                  <h1 className="t-h2 font-semibold leading-tight">
                    Growth, Community Impact &amp; Live Redirects
                  </h1>
                  <p className="text-sm text-[var(--ink)]/85 max-w-2xl">
                    Scholar OS is 100% free for students and teachers. Track live campaign links,
                    school pilot cohorts, and optional sponsorship sustainability from one desk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshBackendData()}
                  className="btn-swiss btn-sm text-xs font-mono-tech shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh Live Data</span>
                </button>
              </div>

              {/* 4-Column Hairline KPI Matrix */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--ink)] bg-[var(--paper)]">
                {[
                  { label: 'STUDENT PRICE', value: '$0', sub: '100% free forever', accent: 'text-[var(--green)]' },
                  { label: 'SCHOOL SEATS', value: totalSeats.toLocaleString(), sub: `${activeTeachers}/${teachers.length} active teachers`, accent: 'text-[var(--blue)]' },
                  { label: 'TRACKED LINKS', value: String(redirects.length), sub: `${totalHits.toLocaleString()} total hits`, accent: 'text-[var(--rust-text)]' },
                  { label: 'SERVICES READY', value: devStatus ? String(readyServicesCount) : '—', sub: `${devStatus?.services.compilerSandboxCount ?? 26}+ code sandboxes`, accent: 'text-[var(--ink)]' },
                ].map((kpi, idx) => (
                  <div
                    key={kpi.label}
                    className={`p-4 sm:p-5 ${
                      idx % 2 === 0 ? 'border-r border-[var(--ink)]' : 'lg:border-r lg:border-[var(--ink)]'
                    } ${idx < 2 ? 'border-b lg:border-b-0 border-[var(--ink)]' : ''} ${
                      idx === 3 ? 'lg:border-r-0' : ''
                    }`}
                  >
                    <p className="font-mono-tech text-[11px] font-semibold text-[var(--ink)]/70">{kpi.label}</p>
                    <p className={`font-mono-tech text-2xl sm:text-3xl font-bold mt-1 tnum ${kpi.accent}`}>
                      {kpi.value}
                    </p>
                    <p className="text-xs text-[var(--ink)]/70 mt-1">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              {/* Adoption & Optional Sponsorship Simulator */}
              <section className="border border-[var(--ink)] bg-[var(--paper)]">
                <div className="border-b border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-mono-tech text-xs font-semibold uppercase">
                    Free Reach &amp; Optional School Sponsorship Model
                  </h2>
                  <span className="font-mono-tech text-[11px] text-[var(--sodium)]">
                    EST. SPONSORSHIP: ${sponsorMrr.toLocaleString()}/MO (${(sponsorMrr * 12).toLocaleString()}/YR)
                  </span>
                </div>
                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                  <label className="space-y-2">
                    <span className="flex justify-between font-mono-tech font-semibold">
                      <span>Free Student Users</span>
                      <span className="text-[var(--blue)]">{studentsCount.toLocaleString()}</span>
                    </span>
                    <input
                      type="range"
                      min={100}
                      max={50000}
                      step={100}
                      value={studentsCount}
                      onChange={(e) => setStudentsCount(Number(e.target.value))}
                      className="w-full accent-[var(--blue)] cursor-pointer"
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="flex justify-between font-mono-tech font-semibold">
                      <span>Partner Schools / Grants</span>
                      <span className="text-[var(--green)]">{schoolPartners}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={schoolPartners}
                      onChange={(e) => setSchoolPartners(Number(e.target.value))}
                      className="w-full accent-[var(--green)] cursor-pointer"
                    />
                  </label>
                  <label className="space-y-2">
                    <span className="flex justify-between font-mono-tech font-semibold">
                      <span>Optional Sponsor Tier (USD/mo)</span>
                      <span className="text-[var(--rust-text)]">${sponsorMonthlyUsd}</span>
                    </span>
                    <input
                      type="range"
                      min={25}
                      max={500}
                      step={25}
                      value={sponsorMonthlyUsd}
                      onChange={(e) => setSponsorMonthlyUsd(Number(e.target.value))}
                      className="w-full accent-[var(--rust)] cursor-pointer"
                    />
                  </label>
                </div>
              </section>

              {/* Live Redirect Manager (/r/:slug) */}
              <section className="border border-[var(--ink)] bg-[var(--paper)]">
                <div className="border-b border-[var(--ink)] px-5 py-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--sodium)]/35">
                  <h2 className="font-mono-tech text-xs font-bold flex items-center gap-2">
                    <Link2 className="w-4 h-4" />
                    LIVE CAMPAIGN &amp; SCHOOL REDIRECTS (<code>/r/:slug</code>)
                  </h2>
                  <span className="font-mono-tech text-[11px]">{redirects.length} routes</span>
                </div>

                <form onSubmit={handleSaveRedirect} className="p-4 border-b border-[var(--ink)] grid grid-cols-1 md:grid-cols-5 gap-2">
                  <input
                    value={newSlug}
                    onChange={(e) => setNewSlug(e.target.value)}
                    placeholder="slug (e.g. mobile-pwa)"
                    className="min-h-[40px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs font-mono-tech"
                  />
                  <input
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Label"
                    className="min-h-[40px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs"
                  />
                  <input
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    placeholder="https://... or /"
                    className="min-h-[40px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs font-mono-tech"
                  />
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as 'revenue' | 'school' | 'social' | 'campaign')}
                    className="min-h-[40px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs font-mono-tech"
                  >
                    <option value="campaign">Campaign</option>
                    <option value="school">School Pilot</option>
                    <option value="social">Student Community</option>
                    <option value="revenue">Sponsor / Grant</option>
                  </select>
                  <button type="submit" className="btn-swiss min-h-[40px] text-xs font-semibold">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save Redirect</span>
                  </button>
                </form>

                {redirects.length === 0 ? (
                  <p className="p-6 text-xs font-mono-tech text-[var(--ink)]/65">
                    No redirects saved yet. Create a slug above to track clicks for schools, WhatsApp, or mobile PWA installs.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--ink)]">
                    {redirects.map((r) => {
                      const full = `${window.location.origin}/r/${r.slug}`;
                      return (
                        <div key={r.slug} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-[var(--sodium)]/15 transition-colors">
                          <div className="min-w-0">
                            <p className="font-semibold flex flex-wrap items-center gap-2">
                              <code className="font-mono-tech bg-[var(--ink)] text-[var(--sodium)] px-1.5 py-0.5">/r/{r.slug}</code>
                              <span>{r.label}</span>
                            </p>
                            <p className="font-mono-tech text-[11px] text-[var(--ink)]/70 truncate max-w-md mt-0.5">
                              {r.targetUrl}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="border border-[var(--ink)] px-2 py-0.5 font-mono-tech text-[11px] tnum font-semibold">
                              {r.hits} hits
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(full);
                                setCopiedSlug(r.slug);
                                setTimeout(() => setCopiedSlug(null), 1500);
                              }}
                              className="min-h-[34px] min-w-[34px] border border-[var(--ink)] flex items-center justify-center hover:bg-[var(--ink)] hover:text-[var(--paper)] cursor-pointer"
                              title="Copy redirect URL"
                            >
                              {copiedSlug === r.slug ? <CheckCircle2 className="w-3.5 h-3.5 text-[var(--green)]" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRedirect(r.slug)}
                              className="min-h-[34px] min-w-[34px] border border-[var(--ink)] text-[var(--rust-text)] flex items-center justify-center hover:bg-[var(--rust)] hover:text-white cursor-pointer"
                              title="Delete redirect"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ================= TAB 2: PITCH DECK (ADMIN ONLY) ================= */}
          {tab === 'pitch-deck' && (
            <div>
              <div className="swiss-container py-6 sm:py-8">
                <div className="border-2 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono-tech text-[11px] font-semibold text-[var(--sodium)]">
                        ADMIN-ONLY PITCH VIDEO · FULL HD 1080P @ 30FPS
                      </p>
                      <h2 className="text-base sm:text-lg font-semibold mt-0.5">
                        Scholar OS — Offline ML/AI Hackathon Pitch (3:18 · 10.8 MB · Real OS Captures)
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href="/assets/scholar-os-bazaar-pitch.mp4"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-swiss-outline btn-sm text-xs font-mono-tech !text-[var(--paper)] !border-white/50"
                      >
                        Open Video Tab
                      </a>
                      <a
                        href="/assets/scholar-os-bazaar-pitch.mp4"
                        download="scholar-os-bazaar-pitch-1080p.mp4"
                        className="btn-swiss btn-sm text-xs font-semibold !bg-[var(--sodium)] !text-[var(--ink)] !border-[var(--sodium)]"
                      >
                        <span>Download MP4 Instantly</span>
                      </a>
                    </div>
                  </div>
                  <video
                    src="/assets/scholar-os-bazaar-pitch.mp4"
                    poster="/assets/bazaar-pitch-poster.jpg"
                    controls
                    preload="metadata"
                    playsInline
                    className="w-full border border-white/25 bg-black aspect-video"
                  />
                </div>
              </div>

              <div className="border-t-2 border-[var(--ink)]">
                <PitchDeckSection />
              </div>
            </div>
          )}

          {/* ================= TAB 3: TEACHER ADMIN ================= */}
          {tab === 'teachers' && (
            <div className="swiss-container py-6 sm:py-8 space-y-6">
              <div className="border-2 border-[var(--ink)] bg-[var(--paper)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-mono-tech text-xs font-semibold text-[var(--blue)]">
                    03 / SCHOOL &amp; EDUCATOR CONSOLE
                  </p>
                  <h2 className="t-h2 font-semibold">Teacher &amp; Classroom Directory</h2>
                  <p className="text-sm text-[var(--ink)]/80">
                    Onboard free teacher cohorts, manage school pilots, and track total student seats ({totalSeats} seats).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterOs('teacher-lms')}
                  className="btn-swiss text-xs font-semibold shrink-0"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Launch Full Teacher LMS</span>
                </button>
              </div>

              <form onSubmit={handleAddTeacher} className="border border-[var(--ink)] bg-[var(--sodium)]/35 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="Teacher name"
                  className="min-h-[42px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs"
                />
                <input
                  value={tSchool}
                  onChange={(e) => setTSchool(e.target.value)}
                  placeholder="School / College"
                  className="min-h-[42px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs"
                />
                <input
                  value={tBoard}
                  onChange={(e) => setTBoard(e.target.value)}
                  placeholder="Board (CAIE, FBISE, IAL...)"
                  className="min-h-[42px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs"
                />
                <input
                  type="number"
                  value={tSeats}
                  onChange={(e) => setTSeats(e.target.value)}
                  placeholder="Seats"
                  className="min-h-[42px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs font-mono-tech"
                />
                <button type="submit" className="btn-swiss min-h-[42px] text-xs font-semibold">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Teacher</span>
                </button>
              </form>

              <div className="border border-[var(--ink)] overflow-x-auto bg-[var(--paper)]">
                <table className="w-full text-xs min-w-[560px]">
                  <thead className="bg-[var(--ink)] text-[var(--paper)] font-mono-tech text-left">
                    <tr>
                      <th className="p-3 font-semibold">TEACHER</th>
                      <th className="p-3 font-semibold">SCHOOL / COLLEGE</th>
                      <th className="p-3 font-semibold">BOARD</th>
                      <th className="p-3 font-semibold">SEATS</th>
                      <th className="p-3 font-semibold">STATUS</th>
                      <th className="p-3 font-semibold text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ink)]">
                    {teachers.map((t) => (
                      <tr key={t.id} className="hover:bg-[var(--sodium)]/15">
                        <td className="p-3 font-semibold">{t.name}</td>
                        <td className="p-3">{t.school}</td>
                        <td className="p-3 font-mono-tech text-[11px]">{t.board}</td>
                        <td className="p-3 font-mono-tech font-bold tnum">{t.seats}</td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => handleToggleTeacherStatus(t.id)}
                            className={`border border-[var(--ink)] px-2 py-0.5 font-mono-tech text-[10px] font-bold uppercase cursor-pointer ${
                              t.status === 'active'
                                ? 'bg-[var(--green)] text-[var(--ink)]'
                                : 'bg-[var(--sodium)] text-[var(--ink)]'
                            }`}
                          >
                            {t.status}
                          </button>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteTeacher(t.id)}
                            className="inline-flex min-h-[30px] min-w-[30px] border border-[var(--ink)] items-center justify-center text-[var(--rust-text)] hover:bg-[var(--rust)] hover:text-white cursor-pointer"
                            aria-label={`Remove ${t.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 4: DEVELOPER & BACKEND ================= */}
          {tab === 'developer' && (
            <div className="swiss-container py-6 sm:py-8 space-y-6">
              {statusError && (
                <div className="border-2 border-[var(--coral)] bg-[var(--coral)]/12 p-3 text-xs font-mono-tech">
                  {statusError}
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--ink)] bg-[var(--paper)]">
                {[
                  { label: 'NODE RUNTIME', val: devStatus?.nodeVersion || '—' },
                  {
                    label: 'MEMORY (RSS / HEAP)',
                    val: devStatus ? `${devStatus.memoryMb.rss} / ${devStatus.memoryMb.heapUsed} MB` : '—',
                  },
                  { label: 'UPTIME', val: devStatus ? `${devStatus.uptimeSec}s` : '—' },
                  { label: 'CODE SANDBOXES', val: `${devStatus?.services.compilerSandboxCount ?? 26}+` },
                ].map((stat, idx) => (
                  <div
                    key={stat.label}
                    className={`p-4 ${
                      idx % 2 === 0 ? 'border-r border-[var(--ink)]' : 'lg:border-r lg:border-[var(--ink)]'
                    } ${idx < 2 ? 'border-b lg:border-b-0 border-[var(--ink)]' : ''} ${
                      idx === 3 ? 'lg:border-r-0' : ''
                    }`}
                  >
                    <p className="font-mono-tech text-[10px] font-semibold text-[var(--ink)]/70">{stat.label}</p>
                    <p className="font-mono-tech text-lg sm:text-xl font-bold mt-1 tnum">{stat.val}</p>
                  </div>
                ))}
              </div>

              {/* Service Matrix */}
              <section className="border border-[var(--ink)] bg-[var(--paper)]">
                <div className="border-b border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] px-5 py-3 flex items-center justify-between gap-2">
                  <h2 className="font-mono-tech text-xs font-semibold flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[var(--sodium)]" />
                    BACKEND SERVICES &amp; AI PROVIDER MATRIX
                  </h2>
                  <button
                    type="button"
                    onClick={() => void refreshBackendData()}
                    className="font-mono-tech text-[11px] underline text-[var(--sodium)] cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 border-collapse">
                  {devStatus &&
                    Object.entries({
                      ...devStatus.aiProviders,
                      databaseSql: devStatus.services.databaseSql,
                      firebaseAdmin: devStatus.services.firebaseAdmin,
                      edgeNeuralTts: devStatus.services.edgeTtsReady,
                      patreonOAuth: devStatus.services.patreonConfigured,
                    }).map(([k, ok]) => (
                      <div
                        key={k}
                        className="px-4 py-3 border-b sm:border-r border-[var(--ink)]/20 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-mono-tech truncate">{k}</span>
                        <span
                          className={`px-2 py-0.5 border border-[var(--ink)] font-mono-tech text-[10px] font-bold shrink-0 ${
                            ok ? 'bg-[var(--green)] text-[var(--ink)]' : 'bg-[var(--sodium)]/60 text-[var(--ink)]'
                          }`}
                        >
                          {ok ? 'READY' : 'ENV'}
                        </span>
                      </div>
                    ))}
                </div>
              </section>

              {/* Safe Live Backend Endpoint Tester */}
              <section className="border border-[var(--ink)] bg-[var(--paper)]">
                <div className="border-b border-[var(--ink)] px-5 py-3 bg-[var(--sodium)]/35">
                  <h2 className="font-mono-tech text-xs font-bold">LIVE BACKEND ENDPOINT TESTER</h2>
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={testEndpoint}
                      onChange={(e) => setTestEndpoint(e.target.value)}
                      className="flex-1 min-w-[220px] min-h-[42px] border border-[var(--ink)] bg-[var(--paper)] px-3 text-xs font-mono-tech"
                    >
                      <option value="/api/ai/health">GET /api/ai/health</option>
                      <option value="/api/ai/providers">GET /api/ai/providers</option>
                      <option value="/api/code/runtimes">GET /api/code/runtimes</option>
                      <option value="/api/dev/status">GET /api/dev/status</option>
                      <option value="/api/admin/redirects">GET /api/admin/redirects</option>
                    </select>
                    <button
                      type="button"
                      disabled={testing}
                      onClick={() => void handleTestApi()}
                      className="btn-swiss min-h-[42px] px-5 text-xs font-semibold"
                    >
                      <span>{testing ? 'Testing...' : 'Send Request'}</span>
                    </button>
                  </div>
                  {testResponse && (
                    <pre className="max-h-72 overflow-auto border border-[var(--ink)] bg-[var(--ink)] text-[var(--mint)] p-4 font-mono-tech text-[11px] select-text">
                      {testResponse}
                    </pre>
                  )}
                </div>
              </section>

              {/* Endpoint Catalog */}
              {devStatus?.endpoints && devStatus.endpoints.length > 0 && (
                <section className="border border-[var(--ink)] bg-[var(--paper)] overflow-x-auto">
                  <table className="w-full text-xs min-w-[540px]">
                    <thead className="bg-[var(--ink)] text-[var(--paper)] font-mono-tech text-left">
                      <tr>
                        <th className="p-3">METHOD</th>
                        <th className="p-3">ENDPOINT</th>
                        <th className="p-3">AUTH</th>
                        <th className="p-3">DESCRIPTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ink)]">
                      {devStatus.endpoints.map((ep) => (
                        <tr key={`${ep.method}-${ep.path}`}>
                          <td className="p-3 font-mono-tech font-bold text-[var(--blue)]">{ep.method}</td>
                          <td className="p-3 font-mono-tech">{ep.path}</td>
                          <td className="p-3 font-mono-tech text-[11px]">{ep.auth}</td>
                          <td className="p-3 text-[var(--ink)]/80">{ep.desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </div>
          )}
        </main>
      </LandingMotionProvider>
    </div>
  );
};
