import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  Grid,
  Home,
  Layout,
  Monitor,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Mortarboard01Icon } from '@hugeicons/core-free-icons';
import { AppIconTile } from './AppIconTile';
import { renderStoreIcon } from './apps/ScholarAppStoreApp';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/src/components/ui/dropdown-menu';
import { cn } from '@/src/lib/utils';
import { getTailoredHubCopy } from '@/src/utils/academicProfile';
import { soundFx } from '@/src/utils/soundFx';
import type { ExperienceMode, ScholarState } from '@/src/utils/storage';

type HugeIconData = React.ComponentProps<typeof HugeiconsIcon>['icon'];

export interface WorkspaceCatalogItem {
  id: string;
  title: string;
  shortTitle: string;
  accent: string;
  icon: HugeIconData;
}

interface SharedModeShellProps {
  state: ScholarState;
  apps: WorkspaceCatalogItem[];
  activeAppId: string | null;
  activeAppTitle: string | null;
  isOnline: boolean;
  user: User | null;
  emailVerified: boolean;
  controlCenterOpen: boolean;
  onSelectApp: (appId: string) => void;
  onGoHome: () => void;
  onSetExperienceMode: (mode: ExperienceMode) => void;
  onOpenSpotlight: () => void;
  onToggleControlCenter: () => void;
  onToggleDarkMode: () => void;
  onOpenAuthModal: () => void;
  onOpenLanding: () => void;
  renderAppBody: (appId: string) => React.ReactNode;
}

const MODE_OPTIONS: Array<{
  id: ExperienceMode;
  label: string;
  shortLabel: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'auto', label: 'Auto (Responsive)', shortLabel: 'Auto', desc: 'Phone → Mobile, Laptop → OS', icon: Sparkles },
  { id: 'os', label: 'Full OS Mode', shortLabel: 'OS', desc: 'Windows, wallpaper & dock', icon: Monitor },
  { id: 'desktop', label: 'Desktop App', shortLabel: 'Desktop', desc: 'Clean single-window rail', icon: Layout },
  { id: 'mobile', label: 'Mobile App', shortLabel: 'Mobile', desc: 'Bottom tabs & full-screen', icon: Smartphone },
];

export function ModeSwitcherDropdown({
  currentMode,
  onSelect,
  triggerClassName,
}: {
  currentMode: ExperienceMode;
  onSelect: (mode: ExperienceMode) => void;
  triggerClassName?: string;
}) {
  const activeOption = MODE_OPTIONS.find((m) => m.id === currentMode) ?? MODE_OPTIONS[0];
  const ActiveIcon = activeOption.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Switch workspace experience mode"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/70 px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent transition cursor-pointer whitespace-nowrap',
            triggerClassName,
          )}
        >
          <ActiveIcon className="w-3.5 h-3.5 text-primary" />
          <span>{activeOption.shortLabel}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-56">
        <DropdownMenuLabel>Workspace Mode</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const selected = currentMode === opt.id;
          return (
            <DropdownMenuItem
              key={opt.id}
              onSelect={() => {
                soundFx.playDockTap();
                onSelect(opt.id);
              }}
              className="flex items-start gap-2.5 py-2"
            >
              <Icon className={cn('w-4 h-4 mt-0.5 shrink-0', selected ? 'text-primary' : 'opacity-70')} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold leading-none flex items-center justify-between gap-2">
                  <span>{opt.label}</span>
                  {selected && <span className="text-[10px] text-primary">Active</span>}
                </p>
                <p className="text-[11px] opacity-70 mt-1 leading-tight">{opt.desc}</p>
              </div>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LauncherGrid({
  state,
  apps,
  onSelectApp,
  compact = false,
}: {
  state: ScholarState;
  apps: WorkspaceCatalogItem[];
  onSelectApp: (appId: string) => void;
  compact?: boolean;
}) {
  const installedPackages = state.appStoreApps.filter((pkg) =>
    state.installedAppIds.includes(pkg.id),
  );
  const hubTitle = getTailoredHubCopy(state.academicProfile).windowTitle;

  return (
    <div className={cn('mx-auto w-full max-w-6xl space-y-6', compact ? 'p-4 pb-24' : 'p-6 sm:p-8')}>
      <div className="space-y-1">
        <h1 className={cn('font-display font-bold tracking-tight text-foreground', compact ? 'text-xl' : 'text-2xl')}>
          {compact ? 'Scholar Apps' : 'Scholar Workspace'}
        </h1>
        <p className="text-xs text-muted-foreground">
          {hubTitle} · {state.offlineOnlyMode ? 'Offline-Only AI' : 'Hybrid Local + Cloud AI'}
        </p>
      </div>

      <div className={cn('grid gap-3', compact ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5')}>
        {apps.map((app) => (
          <button
            key={app.id}
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              onSelectApp(app.id);
            }}
            className={cn(
              'group rounded-2xl border border-border bg-card text-left transition-all duration-150 hover:border-primary/40 hover:bg-accent/50 active:scale-[0.98] cursor-pointer',
              compact ? 'p-3 flex flex-col items-center text-center gap-2' : 'p-4 space-y-3',
            )}
          >
            <AppIconTile icon={app.icon} accent={app.accent} size="md" />
            <div className="min-w-0 w-full">
              <p className="text-xs sm:text-sm font-semibold text-foreground truncate">
                {app.shortTitle}
              </p>
              {!compact && (
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  {app.id === 'scholar-hub' ? hubTitle : app.title}
                </p>
              )}
            </div>
          </button>
        ))}
      </div>

      {installedPackages.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Installed Plugins &amp; .ss Apps ({installedPackages.length})
            </h2>
            <button
              type="button"
              onClick={() => onSelectApp('app-store')}
              className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
            >
              App Store
            </button>
          </div>
          <div className={cn('grid gap-2.5', compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4')}>
            {installedPackages.map((pkg) => (
              <button
                key={pkg.id}
                type="button"
                onClick={() => onSelectApp(`ss-app:${pkg.id}`)}
                className="rounded-xl border border-border bg-card p-3 text-left hover:border-primary/40 hover:bg-accent/50 transition cursor-pointer flex items-center gap-2.5 min-w-0"
              >
                <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${pkg.accent} flex items-center justify-center shrink-0`}>
                  {renderStoreIcon(pkg.iconKey, 'w-4 h-4 text-white')}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">{pkg.name}</p>
                  <p className="text-[10px] text-muted-foreground truncate">v{pkg.version} · .ss</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function DesktopAppShell({
  state,
  apps,
  activeAppId,
  activeAppTitle,
  isOnline,
  user,
  emailVerified,
  controlCenterOpen,
  onSelectApp,
  onGoHome,
  onSetExperienceMode,
  onOpenSpotlight,
  onToggleControlCenter,
  onToggleDarkMode,
  onOpenAuthModal,
  onOpenLanding,
  renderAppBody,
}: SharedModeShellProps) {
  const [railExpanded, setRailExpanded] = useState(true);
  const installedPackages = state.appStoreApps.filter((pkg) =>
    state.installedAppIds.includes(pkg.id),
  );

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-slate-100 dark:bg-slate-950 text-foreground select-none">
      {/* Slim Left Navigation Rail */}
      <aside
        className={cn(
          'no-print flex flex-col border-r border-border bg-background/95 backdrop-blur-xl transition-all duration-200 shrink-0',
          railExpanded ? 'w-56' : 'w-16',
        )}
      >
        <div className="h-12 px-3 border-b border-border flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2 min-w-0 cursor-pointer"
            aria-label="Scholar Desktop Home"
          >
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <HugeiconsIcon icon={Mortarboard01Icon} size={17} strokeWidth={2} />
            </span>
            {railExpanded && (
              <span className="font-display font-bold text-sm tracking-tight truncate">
                Scholar OS
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            aria-label={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer shrink-0"
          >
            {railExpanded ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          <button
            type="button"
            onClick={onGoHome}
            className={cn(
              'w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition cursor-pointer',
              !activeAppId
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent',
            )}
          >
            <Home className="w-4 h-4 shrink-0" />
            {railExpanded && <span className="truncate">Home</span>}
          </button>

          <div className="my-2 border-t border-border/70" />

          {apps.map((app) => {
            const isActive = activeAppId === app.id;
            return (
              <button
                key={app.id}
                type="button"
                title={app.shortTitle}
                onClick={() => {
                  soundFx.playDockTap();
                  onSelectApp(app.id);
                }}
                className={cn(
                  'w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium transition cursor-pointer',
                  isActive
                    ? 'bg-primary/12 text-primary font-semibold'
                    : 'text-foreground/80 hover:bg-accent hover:text-foreground',
                )}
              >
                <AppIconTile icon={app.icon} accent={app.accent} size="sm" />
                {railExpanded && <span className="truncate">{app.shortTitle}</span>}
              </button>
            );
          })}

          {installedPackages.length > 0 && (
            <>
              <div className="my-2 border-t border-border/70" />
              {railExpanded && (
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Installed Apps
                </p>
              )}
              {installedPackages.map((pkg) => {
                const appId = `ss-app:${pkg.id}`;
                const isActive = activeAppId === appId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    title={pkg.name}
                    onClick={() => onSelectApp(appId)}
                    className={cn(
                      'w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium transition cursor-pointer',
                      isActive
                        ? 'bg-primary/12 text-primary font-semibold'
                        : 'text-foreground/80 hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <div className={`w-6 h-6 rounded-md bg-gradient-to-br ${pkg.accent} flex items-center justify-center shrink-0`}>
                      {renderStoreIcon(pkg.iconKey, 'w-3.5 h-3.5 text-white')}
                    </div>
                    {railExpanded && <span className="truncate">{pkg.name}</span>}
                  </button>
                );
              })}
            </>
          )}
        </nav>

        <div className="p-2 border-t border-border space-y-1">
          <button
            type="button"
            onClick={() => onSelectApp('settings')}
            className={cn(
              'w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition cursor-pointer',
              activeAppId === 'settings'
                ? 'bg-primary/12 text-primary'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent',
            )}
          >
            <Settings className="w-4 h-4 shrink-0" />
            {railExpanded && <span>Settings</span>}
          </button>
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition cursor-pointer"
          >
            <Cloud className={cn('w-4 h-4 shrink-0', user && emailVerified ? 'text-emerald-500' : user ? 'text-amber-500' : '')} />
            {railExpanded && (
              <span className="truncate">{user ? user.displayName || user.email : 'Sign In'}</span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Single-Window Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="no-print h-12 px-4 border-b border-border bg-background/95 backdrop-blur-xl flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold truncate">
              {activeAppTitle || 'Workspace Home'}
            </h2>
            <span className="hidden sm:inline text-[11px] font-mono text-muted-foreground">
              {state.offlineOnlyMode ? 'Offline-Only' : isOnline ? 'Online' : 'Offline'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSpotlight}
              aria-label="Open Spotlight search"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Search</span>
              <span className="hidden lg:inline text-[10px] font-mono opacity-60">⌘K</span>
            </button>

            <ModeSwitcherDropdown
              currentMode={state.experienceMode ?? 'auto'}
              onSelect={onSetExperienceMode}
            />

            <button
              type="button"
              onClick={onOpenLanding}
              className="hidden md:inline-flex items-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
            >
              Free Tour
            </button>

            <button
              type="button"
              onClick={onToggleControlCenter}
              aria-label="Open Control Center"
              className={cn(
                'p-1.5 rounded-lg cursor-pointer transition',
                controlCenterOpen ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent',
              )}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={state.darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
            >
              {state.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-hidden bg-background">
          {activeAppId ? (
            <div className="h-full w-full overflow-auto select-text">
              {renderAppBody(activeAppId)}
            </div>
          ) : (
            <div className="h-full w-full overflow-auto">
              <LauncherGrid state={state} apps={apps} onSelectApp={onSelectApp} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

const MOBILE_PRIMARY_TABS: Array<{ id: string; label: string }> = [
  { id: 'ai-chat', label: 'AI' },
  { id: 'notes', label: 'Notes' },
  { id: 'past-papers', label: 'Papers' },
];

export function MobileAppShell({
  state,
  apps,
  activeAppId,
  activeAppTitle,
  isOnline,
  user,
  emailVerified,
  onSelectApp,
  onGoHome,
  onSetExperienceMode,
  onOpenSpotlight,
  onToggleDarkMode,
  onOpenAuthModal,
  renderAppBody,
  drawerOpen,
  onSetDrawerOpen,
}: SharedModeShellProps & {
  drawerOpen: boolean;
  onSetDrawerOpen: (open: boolean) => void;
}) {
  const mobileApps = apps.filter((app) => app.id !== 'scholar-code');
  const installedPackages = state.appStoreApps.filter((pkg) =>
    state.installedAppIds.includes(pkg.id),
  );

  return (
    <div className="relative flex flex-col h-[100dvh] w-full overflow-hidden bg-background text-foreground select-none">
      {/* Compact Sticky Top Header */}
      <header className="no-print h-12 px-3 border-b border-border bg-background/95 backdrop-blur-xl flex items-center justify-between gap-2 shrink-0 pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 min-w-0">
          {activeAppId ? (
            <button
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                onGoHome();
              }}
              aria-label="Back to apps"
              className="p-1.5 -ml-1 rounded-lg hover:bg-accent cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          ) : (
            <span className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <HugeiconsIcon icon={Mortarboard01Icon} size={15} strokeWidth={2.1} />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-bold truncate leading-tight">
              {activeAppTitle || 'Scholar OS'}
            </h1>
            {!activeAppId && (
              <p className="text-[10px] text-muted-foreground leading-none">
                {state.offlineOnlyMode ? 'Offline-Only' : isOnline ? 'Online' : 'Offline'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenSpotlight}
            aria-label="Search apps and notes"
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          <ModeSwitcherDropdown
            currentMode={state.experienceMode ?? 'auto'}
            onSelect={onSetExperienceMode}
            triggerClassName="px-2 py-1 text-[11px]"
          />
        </div>
      </header>

      {/* Full-Screen Single-App Body or Launcher */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeAppId ? (
          <div className="h-full w-full overflow-auto pb-16 select-text">
            {renderAppBody(activeAppId)}
          </div>
        ) : (
          <div className="h-full w-full overflow-auto">
            <LauncherGrid
              state={state}
              apps={mobileApps}
              onSelectApp={onSelectApp}
              compact
            />
          </div>
        )}
      </main>

      {/* Touch-Friendly Bottom Tab Bar */}
      <nav
        aria-label="Mobile workspace tabs"
        className="no-print fixed bottom-0 left-0 right-0 z-[95] border-t border-border bg-background/95 backdrop-blur-xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1"
      >
        <button
          type="button"
          onClick={() => {
            soundFx.playDockTap();
            onSetDrawerOpen(false);
            onGoHome();
          }}
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
            !activeAppId && !drawerOpen ? 'text-primary' : 'text-muted-foreground',
          )}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        {MOBILE_PRIMARY_TABS.map((tab) => {
          const catalogItem = mobileApps.find((a) => a.id === tab.id);
          const isActive = activeAppId === tab.id && !drawerOpen;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundFx.playDockTap();
                onSetDrawerOpen(false);
                onSelectApp(tab.id);
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
                isActive ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              {catalogItem ? (
                <HugeiconsIcon icon={catalogItem.icon} size={20} strokeWidth={1.9} />
              ) : (
                <Grid className="w-5 h-5" />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            soundFx.playDockTap();
            onSetDrawerOpen(!drawerOpen);
          }}
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-medium cursor-pointer',
            drawerOpen ? 'text-primary' : 'text-muted-foreground',
          )}
        >
          <Grid className="w-5 h-5" />
          <span>Apps</span>
        </button>
      </nav>

      {/* Slide-Up All Apps & Mode Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => onSetDrawerOpen(false)}
              className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-label="All apps and workspace controls"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="fixed inset-x-0 bottom-0 z-[115] max-h-[82vh] rounded-t-3xl border-t border-border bg-background flex flex-col overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h2 className="text-sm font-bold">All Apps</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Switch apps, plugins, or workspace layout
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSetDrawerOpen(false)}
                  aria-label="Close app drawer"
                  className="p-2 rounded-lg hover:bg-accent cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-5">
                {/* Quick Mode Switcher */}
                <div className="grid grid-cols-4 gap-1.5">
                  {MODE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = (state.experienceMode ?? 'auto') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundFx.playDockTap();
                          onSetExperienceMode(opt.id);
                          onSetDrawerOpen(false);
                        }}
                        className={cn(
                          'flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-semibold cursor-pointer transition',
                          active
                            ? 'border-primary bg-primary/12 text-primary'
                            : 'border-border bg-card text-muted-foreground',
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* App Catalog */}
                <div className="grid grid-cols-4 gap-3">
                  {mobileApps.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        soundFx.playDockTap();
                        onSetDrawerOpen(false);
                        onSelectApp(app.id);
                      }}
                      className="flex flex-col items-center gap-1.5 text-center cursor-pointer active:scale-95 transition"
                    >
                      <AppIconTile icon={app.icon} accent={app.accent} size="md" />
                      <span className="text-[11px] font-medium text-foreground leading-tight line-clamp-2">
                        {app.shortTitle}
                      </span>
                    </button>
                  ))}
                </div>

                {installedPackages.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Installed .ss Apps
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {installedPackages.map((pkg) => (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => {
                            onSetDrawerOpen(false);
                            onSelectApp(`ss-app:${pkg.id}`);
                          }}
                          className="flex items-center gap-2 rounded-xl border border-border bg-card p-2.5 text-left cursor-pointer"
                        >
                          <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${pkg.accent} flex items-center justify-center shrink-0`}>
                            {renderStoreIcon(pkg.iconKey, 'w-3.5 h-3.5 text-white')}
                          </div>
                          <span className="text-xs font-semibold truncate">{pkg.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleDarkMode();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-2.5 text-xs font-medium cursor-pointer"
                  >
                    {state.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    <span>{state.darkMode ? 'Light Mode' : 'Dark Mode'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetDrawerOpen(false);
                      onOpenAuthModal();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-2.5 text-xs font-medium cursor-pointer"
                  >
                    <Cloud className={cn('w-4 h-4', user && emailVerified ? 'text-emerald-500' : '')} />
                    <span>{user ? 'Account' : 'Sign In'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
