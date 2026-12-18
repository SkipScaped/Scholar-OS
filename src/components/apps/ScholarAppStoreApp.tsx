import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calculator,
  CheckCircle2,
  Cloud,
  Code2,
  Compass,
  Download,
  FlaskConical,
  Gamepad2,
  Globe,
  Layers,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Timer,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import {
  deleteCommunityApp,
  incrementCommunityAppDownload,
  listCommunityApps,
  publishCommunityApp,
  type CommunityAppCategory,
  type CommunityAppLanguage,
  type CommunityAppRecord,
} from '../../lib/firebase';
import type { ScholarState } from '../../utils/storage';
import {
  APP_STORE_ACCENTS,
  APP_STORE_ICON_OPTIONS,
  exportAppBundleJson,
  parseImportedApp,
  SCHOLAR_APP_CATEGORIES,
  type ScholarAppCategory,
  type ScholarAppIconKey,
  type ScholarAppPackage,
} from '../../utils/scholarAppStore';
import { checkQuanta, createStarterQuanta } from '../../utils/quantaLang';
import {
  checkScholarScript,
  createStarterScholarScript,
  type SsPermission,
  type SsSavedNoteRequest,
} from '../../utils/scholarScript';
import { QuantaRunnerPanel } from '../QuantaRunnerPanel';
import { ScholarScriptRunner } from '../ScholarScriptRunner';
import { Button } from '../ui/button';

interface ScholarAppStoreAppProps {
  state: ScholarState;
  updateState: (updater: (prev: ScholarState) => ScholarState) => void;
  defaultAuthor: string;
  user?: User | null;
  emailVerified?: boolean;
  isAdmin?: boolean;
  onOpenAuthModal?: (tab?: 'signup' | 'login') => void;
  onLaunchSsApp: (appId: string) => void;
  onSaveSsNote: (note: SsSavedNoteRequest) => void;
  pendingDraft?: { name: string; source: string } | null;
  onConsumePendingDraft?: () => void;
}

function mapLocalToCommunityCategory(cat: ScholarAppCategory): CommunityAppCategory {
  switch (cat) {
    case 'Math & Science':
      return 'Science';
    case 'Mini Games':
      return 'Games';
    case 'Notes & Productivity':
      return 'Productivity';
    case 'Study & Flashcards':
      return 'Notes';
    default:
      return 'Utilities';
  }
}

function mapCommunityToLocalCategory(cat: CommunityAppCategory): ScholarAppCategory {
  switch (cat) {
    case 'Math':
    case 'Science':
      return 'Math & Science';
    case 'Games':
      return 'Mini Games';
    case 'Productivity':
      return 'Notes & Productivity';
    case 'Notes':
      return 'Study & Flashcards';
    default:
      return 'Utilities';
  }
}

export function renderStoreIcon(key: ScholarAppIconKey, className = 'h-5 w-5 text-white') {
  switch (key) {
    case 'calculator': return <Calculator className={className} />;
    case 'flask': return <FlaskConical className={className} />;
    case 'cards': return <Layers className={className} />;
    case 'timer': return <Timer className={className} />;
    case 'gamepad': return <Gamepad2 className={className} />;
    case 'note': return <StickyNote className={className} />;
    case 'code': return <Code2 className={className} />;
    case 'bolt': return <Zap className={className} />;
    case 'compass': return <Compass className={className} />;
    default: return <Sparkles className={className} />;
  }
}

export const ScholarAppStoreApp: React.FC<ScholarAppStoreAppProps> = ({
  state,
  updateState,
  defaultAuthor,
  user = null,
  emailVerified = false,
  isAdmin = false,
  onOpenAuthModal,
  onLaunchSsApp,
  onSaveSsNote,
  pendingDraft,
  onConsumePendingDraft,
}) => {
  const [tab, setTab] = useState<'discover' | 'community' | 'installed' | 'publish'>('discover');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ScholarAppCategory | 'All'>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Community Cloud Apps (Firestore)
  const [communityApps, setCommunityApps] = useState<CommunityAppRecord[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [uploadingCloud, setUploadingCloud] = useState(false);
  const [publishToCloud, setPublishToCloud] = useState(false);

  // Create / Edit form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formLanguage, setFormLanguage] = useState<CommunityAppLanguage>('scholarscript');
  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [author, setAuthor] = useState(defaultAuthor || 'Muhammad Aaliyan Adnan');
  const [description, setDescription] = useState('');
  const [formCategory, setFormCategory] = useState<ScholarAppCategory>('Utilities');
  const [iconKey, setIconKey] = useState<ScholarAppIconKey>('sparkles');
  const [accent, setAccent] = useState<string>(APP_STORE_ACCENTS[0]);
  const [tagsText, setTagsText] = useState('offline, study');
  const [permissions, setPermissions] = useState<SsPermission[]>(['storage', 'notes']);
  const [source, setSource] = useState(() => createStarterScholarScript('My Study App'));
  const [showTestPreview, setShowTestPreview] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCommunityApps = useCallback(async () => {
    setCommunityLoading(true);
    setCommunityError(null);
    try {
      const items = await listCommunityApps(50);
      setCommunityApps(items);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load community apps.';
      setCommunityError(
        msg.includes('permission') || msg.includes('offline')
          ? 'Could not reach the Community Store right now. Check your connection and try again.'
          : 'Could not load community apps right now.',
      );
    } finally {
      setCommunityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'community') {
      void refreshCommunityApps();
    }
  }, [tab, refreshCommunityApps]);

  useEffect(() => {
    if (!pendingDraft) return;
    const isQuanta =
      pendingDraft.name.toLowerCase().endsWith('.qnt') ||
      /^\s*(bind|mut|emit|when|repeat|plot)\b/m.test(pendingDraft.source);
    setEditingId(null);
    setFormLanguage(isQuanta ? 'quanta' : 'scholarscript');
    setName(pendingDraft.name.replace(/\.(ss|qnt)$/i, '') || 'Custom Scholar App');
    setVersion('1.0.0');
    setAuthor(defaultAuthor || 'Muhammad Aaliyan Adnan');
    setDescription(`Published from Scholar Code (${isQuanta ? 'Quanta .qnt' : 'ScholarScript .ss'}).`);
    setSource(pendingDraft.source);
    setTab('publish');
    setShowTestPreview(true);
    onConsumePendingDraft?.();
  }, [pendingDraft, defaultAuthor, onConsumePendingDraft]);

  const installedSet = useMemo(() => new Set(state.installedAppIds), [state.installedAppIds]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.appStoreApps.filter((app) => {
      if (tab === 'installed' && !installedSet.has(app.id)) return false;
      if (category !== 'All' && app.category !== category) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q) ||
        app.author.toLowerCase().includes(q) ||
        app.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [state.appStoreApps, tab, installedSet, category, query]);

  const selectedApp = useMemo(
    () => state.appStoreApps.find((a) => a.id === selectedId) || null,
    [state.appStoreApps, selectedId],
  );

  const toggleInstall = (appId: string) => {
    updateState((prev) => {
      const has = prev.installedAppIds.includes(appId);
      return {
        ...prev,
        installedAppIds: has
          ? prev.installedAppIds.filter((id) => id !== appId)
          : [...prev.installedAppIds, appId],
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleRate = (appId: string, stars: number) => {
    updateState((prev) => ({
      ...prev,
      appStoreApps: prev.appStoreApps.map((app) => {
        if (app.id !== appId) return app;
        const prevRating = app.userRating;
        const total = app.rating * app.ratingCount - (prevRating ?? 0) + stars;
        const count = prevRating ? app.ratingCount : app.ratingCount + 1;
        return {
          ...app,
          rating: Number((total / Math.max(1, count)).toFixed(1)),
          ratingCount: count,
          userRating: stars,
        };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  const startEdit = (app: ScholarAppPackage) => {
    setEditingId(app.builtIn ? null : app.id);
    setFormLanguage(app.language === 'quanta' ? 'quanta' : 'scholarscript');
    setName(app.builtIn ? `${app.name} Remix` : app.name);
    setVersion(app.builtIn ? '1.0.0' : app.version);
    setAuthor(defaultAuthor || app.author || 'Muhammad Aaliyan Adnan');
    setDescription(app.description);
    setFormCategory(app.category);
    setIconKey(app.iconKey);
    setAccent(app.accent);
    setTagsText(app.tags.join(', '));
    setPermissions([...app.permissions]);
    setSource(app.source);
    setSelectedId(null);
    setTab('publish');
  };

  const resetForm = (nextLang: CommunityAppLanguage = 'scholarscript') => {
    setEditingId(null);
    setFormLanguage(nextLang);
    setName('');
    setVersion('1.0.0');
    setAuthor(defaultAuthor || 'Muhammad Aaliyan Adnan');
    setDescription('');
    setFormCategory('Utilities');
    setIconKey('sparkles');
    setAccent(APP_STORE_ACCENTS[0]);
    setTagsText(nextLang === 'quanta' ? 'quanta, stem, math' : 'offline, study');
    setPermissions(['storage', 'notes']);
    setSource(nextLang === 'quanta' ? createStarterQuanta('my_quanta_app') : createStarterScholarScript('My Study App'));
    setPublishToCloud(false);
    setShowTestPreview(false);
  };

  const handleInstallCommunityApp = async (rec: CommunityAppRecord) => {
    const localId = `cloud-${rec.id}`;
    const pkg: ScholarAppPackage = {
      id: localId,
      name: rec.name,
      version: rec.version,
      author: rec.authorName,
      description: rec.description,
      category: mapCommunityToLocalCategory(rec.category),
      iconKey: rec.iconKey,
      accent: rec.accent,
      tags: rec.tags,
      permissions: rec.permissions,
      source: rec.source,
      language: rec.language,
      rating: 5.0,
      ratingCount: Math.max(1, rec.downloadsCount + 1),
      builtIn: false,
      updatedAt: new Date(rec.updatedAtMs).toISOString(),
    };
    updateState((prev) => ({
      ...prev,
      appStoreApps: prev.appStoreApps.some((a) => a.id === localId)
        ? prev.appStoreApps.map((a) => (a.id === localId ? pkg : a))
        : [pkg, ...prev.appStoreApps],
      installedAppIds: prev.installedAppIds.includes(localId)
        ? prev.installedAppIds
        : [...prev.installedAppIds, localId],
      updatedAt: new Date().toISOString(),
    }));
    setBanner({ tone: 'ok', text: `Installed "${rec.name}" locally.` });
    if (user && emailVerified) {
      try {
        await incrementCommunityAppDownload(rec.id);
        setCommunityApps((prev) =>
          prev.map((c) => (c.id === rec.id ? { ...c, downloadsCount: c.downloadsCount + 1 } : c)),
        );
      } catch {
        // Non-fatal; app is already installed locally.
      }
    }
  };

  const handleDeleteCommunityApp = async (rec: CommunityAppRecord) => {
    try {
      await deleteCommunityApp(rec.id);
      setCommunityApps((prev) => prev.filter((c) => c.id !== rec.id));
      setBanner({ tone: 'ok', text: `Removed "${rec.name}" from the Community Store.` });
    } catch {
      setBanner({ tone: 'err', text: 'Could not delete this community app.' });
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setBanner({ tone: 'err', text: 'Enter an app name before publishing.' });
      return;
    }
    if (formLanguage === 'quanta') {
      const diag = checkQuanta(source);
      if (!diag.ok && diag.error) {
        setBanner({ tone: 'err', text: `Quanta syntax error at line ${diag.error.line}:${diag.error.col} — ${diag.error.message}` });
        return;
      }
    } else {
      const diag = checkScholarScript(source);
      if (!diag.ok) {
        setBanner({ tone: 'err', text: `ScholarScript error at line ${diag.error.line}:${diag.error.col} — ${diag.error.message}` });
        return;
      }
    }

    if (publishToCloud && (!user || !emailVerified)) {
      setBanner({ tone: 'err', text: 'Sign in with a verified email address to upload to the Community Store.' });
      return;
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 6);
    const id = editingId || `ss-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const cleanDesc =
      description.trim().slice(0, 260) ||
      (formLanguage === 'quanta' ? 'Offline Quanta (.qnt) STEM app.' : 'Offline ScholarScript utility.');
    const pkg: ScholarAppPackage = {
      id,
      name: cleanName.slice(0, 48),
      version: version.trim().slice(0, 16) || '1.0.0',
      author: author.trim().slice(0, 48) || defaultAuthor || 'Muhammad Aaliyan Adnan',
      description: cleanDesc,
      category: formCategory,
      iconKey,
      accent,
      tags,
      permissions: [...permissions],
      source,
      language: formLanguage,
      rating: 5.0,
      ratingCount: 1,
      builtIn: false,
      updatedAt: now,
    };

    if (publishToCloud && user && emailVerified) {
      setUploadingCloud(true);
      try {
        const created = await publishCommunityApp(user, {
          name: pkg.name,
          version: pkg.version,
          description: pkg.description,
          category: mapLocalToCommunityCategory(pkg.category),
          language: formLanguage,
          iconKey: pkg.iconKey,
          accent: pkg.accent,
          tags: pkg.tags,
          permissions: pkg.permissions.filter((p): p is 'storage' | 'notes' => p === 'storage' || p === 'notes'),
          source: pkg.source,
          authorName: pkg.author,
        });
        setCommunityApps((prev) => [created, ...prev]);
      } catch {
        setUploadingCloud(false);
        setBanner({ tone: 'err', text: 'Could not upload to the Community Store. Check your connection and try again.' });
        return;
      } finally {
        setUploadingCloud(false);
      }
    }

    updateState((prev) => {
      const exists = prev.appStoreApps.some((a) => a.id === id);
      return {
        ...prev,
        appStoreApps: exists
          ? prev.appStoreApps.map((a) => (a.id === id ? { ...pkg, rating: a.rating, ratingCount: a.ratingCount, userRating: a.userRating } : a))
          : [pkg, ...prev.appStoreApps],
        installedAppIds: prev.installedAppIds.includes(id) ? prev.installedAppIds : [...prev.installedAppIds, id],
        updatedAt: now,
      };
    });

    setBanner({
      tone: 'ok',
      text: publishToCloud
        ? `${pkg.name} uploaded to the Community Store & installed locally.`
        : `${pkg.name} ${editingId ? 'updated' : 'published & installed'} locally.`,
    });
    const nextTab = publishToCloud ? 'community' : 'discover';
    resetForm();
    setSelectedId(publishToCloud ? null : id);
    setTab(nextTab);
  };

  const handleDeleteCustom = (appId: string) => {
    updateState((prev) => ({
      ...prev,
      appStoreApps: prev.appStoreApps.filter((a) => a.id !== appId || a.builtIn),
      installedAppIds: prev.installedAppIds.filter((id) => id !== appId),
      updatedAt: new Date().toISOString(),
    }));
    setSelectedId(null);
  };

  const downloadText = (filename: string, body: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([body], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedApp(text, file.name, defaultAuthor || 'Muhammad Aaliyan Adnan');
      if ('error' in parsed) {
        setBanner({ tone: 'err', text: parsed.error });
        return;
      }
      const pkg: ScholarAppPackage = {
        ...parsed.draft,
        id: `ss-imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        rating: 5,
        ratingCount: 1,
        builtIn: false,
        updatedAt: new Date().toISOString(),
      };
      updateState((prev) => ({
        ...prev,
        appStoreApps: [pkg, ...prev.appStoreApps],
        installedAppIds: [...prev.installedAppIds, pkg.id],
        updatedAt: new Date().toISOString(),
      }));
      setBanner({ tone: 'ok', text: `Imported & installed "${pkg.name}".` });
      setSelectedId(pkg.id);
      setTab('discover');
    } catch {
      setBanner({ tone: 'err', text: 'Could not read the selected file.' });
    }
  };

  const togglePerm = (perm: SsPermission) => {
    setPermissions((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#070b14] text-slate-100">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/70 px-5 py-3">
        <div>
          <h2 className="font-display text-base font-semibold text-white">Scholar App Store</h2>
          <p className="text-[11px] text-slate-400">
            Browse, install, and upload ScholarScript (.ss) &amp; Quanta (.qnt) mini-apps
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['discover', 'community', 'installed', 'publish'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                if (t === 'publish' && !editingId && !name) {
                  setAuthor(defaultAuthor || 'Muhammad Aaliyan Adnan');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                tab === t ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {t === 'community' && <Globe className="h-3.5 w-3.5" />}
              {t === 'discover'
                ? 'Discover'
                : t === 'community'
                ? 'Community'
                : t === 'installed'
                ? `Installed (${state.installedAppIds.length})`
                : 'Create & Publish'}
            </button>
          ))}
          <input
            ref={importInputRef}
            type="file"
            accept=".json,.ss,.txt"
            className="hidden"
            onChange={handleImportFile}
          />
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1 px-2.5 text-xs"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </Button>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between border-b px-5 py-2 text-xs ${
            banner.tone === 'ok'
              ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-400/25 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-[11px] underline">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'publish' ? (
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-auto lg:grid-cols-12">
          <form onSubmit={(e) => void handlePublish(e)} className="space-y-4 p-5 lg:col-span-7 lg:border-r lg:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-xs">
              <span className="text-slate-300 font-medium">Language</span>
              <div className="inline-flex gap-1 rounded-lg bg-slate-950 p-0.5">
                {(['scholarscript', 'quanta'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      if (formLanguage === lang) return;
                      setFormLanguage(lang);
                      if (!editingId) {
                        setSource(
                          lang === 'quanta'
                            ? createStarterQuanta(name || 'my_quanta_app')
                            : createStarterScholarScript(name || 'My Study App'),
                        );
                      }
                    }}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                      formLanguage === lang ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'quanta' ? 'Quanta (.qnt)' : 'ScholarScript (.ss)'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-slate-300">App name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Molar Mass Calculator"
                  required
                  className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-300">Version</span>
                <input
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="1.0.0"
                  className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="text-slate-300">Author</span>
                <input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-300">Category</span>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as ScholarAppCategory)}
                  className="w-full rounded-lg border border-white/15 bg-slate-950/90 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                >
                  {SCHOLAR_APP_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-slate-300">Description</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this mini-app help students do?"
                className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 text-xs">
                <span className="text-slate-300">Icon</span>
                <div className="flex flex-wrap gap-1.5">
                  {APP_STORE_ICON_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setIconKey(opt.key)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                        iconKey === opt.key ? 'border-sky-400 bg-sky-500/20' : 'border-white/10 bg-slate-900/60'
                      }`}
                      title={opt.label}
                    >
                      {renderStoreIcon(opt.key, 'h-4 w-4 text-white')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <span className="text-slate-300">Accent & permissions</span>
                <div className="flex flex-wrap gap-1.5">
                  {APP_STORE_ACCENTS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAccent(a)}
                      className={`h-6 w-6 rounded-full bg-gradient-to-br ${a} ${
                        accent === a ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950' : ''
                      }`}
                      aria-label={`Select accent ${a}`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 pt-1">
                  {(['storage', 'notes', 'canvas'] as SsPermission[]).map((p) => (
                    <label key={p} className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={permissions.includes(p)}
                        onChange={() => togglePerm(p)}
                        className="accent-sky-400"
                      />
                      {p}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-slate-300">Tags (comma-separated)</span>
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-slate-950/80 px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">
                  {formLanguage === 'quanta' ? 'Quanta (.qnt) source code' : 'ScholarScript (.ss) source code'}
                </span>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 gap-1 px-2 text-[11px]"
                    onClick={() => {
                      if (formLanguage === 'quanta') {
                        const d = checkQuanta(source);
                        setBanner(
                          d.ok
                            ? { tone: 'ok', text: `Quanta check passed (${d.statements} statements).` }
                            : { tone: 'err', text: `Line ${d.error?.line}:${d.error?.col} — ${d.error?.message}` },
                        );
                      } else {
                        const d = checkScholarScript(source);
                        setBanner(
                          d.ok
                            ? { tone: 'ok', text: `Syntax check passed (${d.statements} statements).` }
                            : { tone: 'err', text: `Line ${d.error.line}:${d.error.col} — ${d.error.message}` },
                        );
                      }
                    }}
                  >
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    Check Syntax
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setShowTestPreview((v) => !v)}
                  >
                    {showTestPreview ? 'Hide Preview' : 'Test Preview'}
                  </Button>
                </div>
              </div>
              <textarea
                rows={12}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                spellCheck={false}
                className="w-full rounded-lg border border-white/15 bg-slate-950/90 p-3 font-mono text-xs leading-relaxed text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </label>

            <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3 space-y-2 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishToCloud}
                  onChange={(e) => setPublishToCloud(e.target.checked)}
                  className="mt-0.5 accent-sky-400"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-semibold text-white">
                    <Cloud className="h-3.5 w-3.5 text-sky-400" />
                    Upload publicly to Community App Store
                  </span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">
                    Share this app with all Scholar OS users. Leave unchecked to keep it saved locally on this device only.
                  </span>
                </span>
              </label>
              {publishToCloud && (!user || !emailVerified) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  <span>
                    {user
                      ? 'Verify your email address first to publish publicly.'
                      : 'Sign in with a verified account to upload to the Community Store.'}
                  </span>
                  {onOpenAuthModal && (
                    <Button type="button" size="sm" variant="secondary" className="h-7 text-[11px]" onClick={() => onOpenAuthModal('login')}>
                      {user ? 'Verify Email' : 'Sign In'}
                    </Button>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={uploadingCloud} className="gap-1.5">
                {publishToCloud ? <Cloud className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {uploadingCloud
                  ? 'Uploading...'
                  : publishToCloud
                  ? 'Upload to Community & Install'
                  : editingId
                  ? 'Save & Update App'
                  : 'Publish & Install Locally'}
              </Button>
              {editingId && (
                <Button type="button" size="sm" variant="ghost" onClick={() => resetForm()}>
                  Cancel Edit
                </Button>
              )}
            </div>
          </form>

          <div className="flex min-h-[320px] flex-col bg-slate-950/40 lg:col-span-5">
            {showTestPreview ? (
              formLanguage === 'quanta' ? (
                <QuantaRunnerPanel source={source} title={name || 'Quanta Preview'} />
              ) : (
                <ScholarScriptRunner
                  source={source}
                  title={name || 'Preview App'}
                  permissions={permissions}
                  onSaveNote={onSaveSsNote}
                />
              )
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-xs text-slate-400 space-y-2">
                <Code2 className="h-8 w-8 text-sky-400/70" />
                <p>Click <strong className="text-slate-200">Test Preview</strong> to run your {formLanguage === 'quanta' ? 'Quanta' : 'ScholarScript'} app safely before publishing.</p>
                <p className="text-[11px] text-slate-500">Local apps stay in IndexedDB; community uploads are saved in the shared catalog.</p>
              </div>
            )}
          </div>
        </div>
      ) : tab === 'community' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
            <div className="text-xs text-slate-300">
              <strong className="text-white">Community App Store</strong> · Public .ss &amp; .qnt apps uploaded by verified Scholar OS members
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={communityLoading}
                onClick={() => void refreshCommunityApps()}
                className="h-7 gap-1 px-2.5 text-xs"
              >
                <RefreshCw className={`h-3 w-3 ${communityLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setPublishToCloud(true);
                  setTab('publish');
                }}
                className="h-7 gap-1 px-2.5 text-xs"
              >
                <Cloud className="h-3 w-3" />
                Upload App
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {communityError && (
              <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                {communityError}
              </div>
            )}
            {communityLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading community apps...</div>
            ) : communityApps.length === 0 ? (
              <div className="py-14 text-center space-y-3 text-xs text-slate-400">
                <Globe className="h-8 w-8 mx-auto text-sky-400/60" />
                <p className="text-sm font-medium text-slate-200">No community apps published yet</p>
                <p className="max-w-sm mx-auto">
                  Be the first to share a ScholarScript (.ss) or Quanta (.qnt) mini-app with students worldwide.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setPublishToCloud(true);
                    setTab('publish');
                  }}
                >
                  Publish First App
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {communityApps.map((rec) => {
                  const localId = `cloud-${rec.id}`;
                  const installed = installedSet.has(localId);
                  const canDelete = Boolean(isAdmin || (user && emailVerified && user.uid === rec.authorUid));
                  return (
                    <div
                      key={rec.id}
                      className="flex flex-col justify-between rounded-xl border border-white/10 bg-slate-900/55 p-4 gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start gap-3">
                          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${rec.accent}`}>
                            {renderStoreIcon(rec.iconKey)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="truncate text-sm font-semibold text-white">{rec.name}</h3>
                              <span className="shrink-0 font-mono text-[10px] text-sky-300">
                                {rec.language === 'quanta' ? '.qnt' : '.ss'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                              by {rec.authorName} · v{rec.version} · {rec.category}
                            </p>
                          </div>
                        </div>
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">{rec.description}</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                          <Download className="h-3 w-3" />
                          {rec.downloadsCount}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {canDelete && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-rose-300 hover:text-rose-200"
                              onClick={() => void handleDeleteCommunityApp(rec)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                          {installed ? (
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 gap-1 px-2.5 text-xs"
                              onClick={() => onLaunchSsApp(localId)}
                            >
                              <Play className="h-3 w-3" />
                              Open
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-7 px-3 text-xs"
                              onClick={() => void handleInstallCommunityApp(rec)}
                            >
                              Install
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            {/* Search & Categories */}
            <div className="space-y-2.5 border-b border-white/10 px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ScholarScript apps, authors, or tags..."
                  className="w-full rounded-lg border border-white/15 bg-slate-950/75 py-1.5 pr-3 pl-8 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['All', ...SCHOLAR_APP_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-md px-2.5 py-1 text-[11px] transition ${
                      category === cat
                        ? 'bg-sky-500/20 text-sky-200 font-medium'
                        : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid */}
            <div className="flex-1 overflow-y-auto p-5">
              {filteredApps.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  No matching ScholarScript apps found.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredApps.map((app) => {
                    const installed = installedSet.has(app.id);
                    const active = selectedId === app.id;
                    return (
                      <div
                        key={app.id}
                        onClick={() => setSelectedId(app.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && setSelectedId(app.id)}
                        className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition ${
                          active
                            ? 'border-sky-400/60 bg-sky-500/10'
                            : 'border-white/10 bg-slate-900/50 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${app.accent} shadow-md`}>
                            {renderStoreIcon(app.iconKey)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="truncate text-sm font-semibold text-white">{app.name}</h3>
                              <span className="shrink-0 font-mono text-[10px] text-slate-400">v{app.version}</span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {app.category} · {app.author}
                            </p>
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
                              {app.description}
                            </p>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                          <span className="inline-flex items-center gap-1 text-xs text-amber-300 tabular-nums">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {app.rating.toFixed(1)}
                            <span className="text-slate-500">({app.ratingCount})</span>
                          </span>
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            {installed ? (
                              <>
                                <Button size="sm" className="h-7 gap-1 px-2.5 text-xs" onClick={() => onLaunchSsApp(app.id)}>
                                  <Play className="h-3 w-3" />
                                  Open
                                </Button>
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-slate-400" onClick={() => toggleInstall(app.id)}>
                                  Remove
                                </Button>
                              </>
                            ) : (
                              <Button size="sm" variant="secondary" className="h-7 px-3 text-xs" onClick={() => toggleInstall(app.id)}>
                                Install
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Detail Drawer */}
          {selectedApp && (
            <aside className="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-white/10 bg-slate-950/65 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${selectedApp.accent}`}>
                  {renderStoreIcon(selectedApp.iconKey, 'h-6 w-6 text-white')}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-white">{selectedApp.name}</h3>
                  <p className="text-xs text-slate-400">
                    v{selectedApp.version} · {selectedApp.author}
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">{selectedApp.description}</p>
              <div className="space-y-1 text-[11px] text-slate-400">
                <div>Category: <span className="text-slate-200">{selectedApp.category}</span></div>
                <div>Permissions: <span className="text-slate-200">{selectedApp.permissions.join(', ') || 'none'}</span></div>
                {selectedApp.tags.length > 0 && (
                  <div>Tags: <span className="text-slate-200">{selectedApp.tags.join(', ')}</span></div>
                )}
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-slate-400">Rate this app</div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleRate(selectedApp.id, s)}
                      aria-label={`Rate ${s} stars`}
                      className="p-0.5"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          s <= (selectedApp.userRating ?? 0)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-600 hover:text-amber-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {installedSet.has(selectedApp.id) ? (
                  <Button size="sm" className="flex-1 gap-1.5" onClick={() => onLaunchSsApp(selectedApp.id)}>
                    <Play className="h-3.5 w-3.5" />
                    Launch App
                  </Button>
                ) : (
                  <Button size="sm" className="flex-1" onClick={() => toggleInstall(selectedApp.id)}>
                    Install
                  </Button>
                )}
                <Button size="sm" variant="outline" className="gap-1 px-2.5" onClick={() => startEdit(selectedApp)}>
                  <Pencil className="h-3 w-3" />
                  {selectedApp.builtIn ? 'Remix' : 'Edit'}
                </Button>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() =>
                    downloadText(
                      `${selectedApp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.scholarapp.json`,
                      exportAppBundleJson(selectedApp),
                      'application/json',
                    )
                  }
                >
                  <Download className="h-3 w-3" />
                  Export JSON
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() =>
                    downloadText(
                      `${selectedApp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ss`,
                      selectedApp.source,
                    )
                  }
                >
                  <Download className="h-3 w-3" />
                  Export .ss
                </Button>
                {!selectedApp.builtIn && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1 px-2 text-xs text-rose-300 hover:text-rose-200"
                    onClick={() => handleDeleteCustom(selectedApp.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </Button>
                )}
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-400">Source code preview</div>
                <pre className="max-h-56 overflow-auto rounded-lg border border-white/10 bg-slate-900/90 p-2.5 font-mono text-[10px] leading-relaxed text-slate-300 whitespace-pre">
                  {selectedApp.source}
                </pre>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
};
