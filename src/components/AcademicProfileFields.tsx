import React, { useEffect, useId, useMemo, useState } from 'react';
import { BookOpen, Calendar, Compass, FileText, GraduationCap, HardDrive } from 'lucide-react';
import { Switch } from '@/src/components/ui/switch';
import { SearchableCombobox } from '@/src/components/ui/SearchableCombobox';
import { DEGREE_PROGRAMS, EDUCATION_BOARDS, UNIVERSITIES, type CatalogOption } from '@/src/data/academicCatalog';
import { cn } from '@/src/lib/utils';
import { loadAllWorldUniversities } from '@/src/utils/universityLoader';
import {
  TRACK_OPTIONS,
  getAcademicProfileSummary,
  getRecommendedSubjectsForProfile,
  type AcademicProfile,
  type StudentTrack,
  type WorkspaceTogglePrefs,
} from '@/src/utils/academicProfile';
import type { SubjectCode } from '@/src/utils/scholarLogic';
import { soundFx } from '@/src/utils/soundFx';

interface AcademicProfileFieldsProps {
  profile: AcademicProfile;
  onChangeProfile: (updater: (prev: AcademicProfile) => AcademicProfile) => void;
  displayName?: string;
  onChangeDisplayName?: (nextName: string) => void;
  workspacePrefs?: WorkspaceTogglePrefs;
  onChangeWorkspacePrefs?: (updater: (prev: WorkspaceTogglePrefs) => WorkspaceTogglePrefs) => void;
  showWorkspaceToggles?: boolean;
  showDetails?: boolean;
  onApplyRecommendedSubjects?: (subjects: SubjectCode[]) => void;
  activeSubjects?: SubjectCode[];
  className?: string;
}

const TRACK_ICONS: Record<StudentTrack, React.ComponentType<{ className?: string }>> = {
  'high-school': BookOpen,
  university: GraduationCap,
  'self-learner': Compass,
};

export const AcademicProfileFields: React.FC<AcademicProfileFieldsProps> = ({
  profile,
  onChangeProfile,
  displayName,
  onChangeDisplayName,
  workspacePrefs,
  onChangeWorkspacePrefs,
  showWorkspaceToggles = false,
  showDetails = true,
  onApplyRecommendedSubjects,
  activeSubjects,
  className,
}) => {
  const nameInputId = useId();
  const stageInputId = useId();
  const focusInputId = useId();
  const trackLabelId = useId();

  const [worldUniversities, setWorldUniversities] = useState<CatalogOption[]>(UNIVERSITIES);
  const [loadingUniversities, setLoadingUniversities] = useState(false);

  useEffect(() => {
    if (profile.track !== 'university') return;
    if (worldUniversities.length > 500) return;
    let cancelled = false;
    setLoadingUniversities(true);
    void loadAllWorldUniversities().then((merged) => {
      if (!cancelled) {
        setWorldUniversities(merged);
        setLoadingUniversities(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profile.track, worldUniversities.length]);

  const summary = useMemo(() => getAcademicProfileSummary(profile), [profile]);
  const recommendedSubjects = useMemo(() => getRecommendedSubjectsForProfile(profile), [profile]);

  const subjectsDiffer = useMemo(() => {
    if (!activeSubjects) return false;
    if (activeSubjects.length !== recommendedSubjects.length) return true;
    return recommendedSubjects.some((s) => !activeSubjects.includes(s));
  }, [activeSubjects, recommendedSubjects]);

  const handleSelectTrack = (track: StudentTrack) => {
    if (profile.track === track) return;
    soundFx.playDockTap();
    onChangeProfile((prev) => ({
      ...prev,
      track,
      updatedAt: new Date().toISOString(),
    }));
  };

  return (
    <div className={cn('space-y-5', className)}>
      {onChangeDisplayName && (
        <div className="space-y-1.5">
          <label htmlFor={nameInputId} className="block text-xs font-medium text-foreground">
            Display Name
            <span className="ml-1.5 font-normal text-muted-foreground">Optional</span>
          </label>
          <input
            id={nameInputId}
            type="text"
            value={displayName ?? ''}
            maxLength={40}
            onChange={(e) => onChangeDisplayName(e.target.value)}
            placeholder="e.g. Ayesha Khan"
            className="w-full min-h-[40px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}

      {/* 1. Student Level / Track Selector */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span id={trackLabelId} className="text-xs font-medium text-foreground">
            Student Level / Track
          </span>
          <span className="text-[11px] text-muted-foreground">
            Saves offline immediately
          </span>
        </div>

        <div
          role="group"
          aria-labelledby={trackLabelId}
          className="grid grid-cols-1 sm:grid-cols-3 gap-2"
        >
          {TRACK_OPTIONS.map((option) => {
            const selected = profile.track === option.id;
            const Icon = TRACK_ICONS[option.id];
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                aria-label={option.label}
                onClick={() => handleSelectTrack(option.id)}
                className={cn(
                  'flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                  selected
                    ? 'border-primary bg-primary/10 text-foreground shadow-sm'
                    : 'border-border bg-white/55 dark:bg-slate-900/50 text-foreground hover:bg-secondary/70',
                )}
              >
                <div className="flex items-center gap-2 w-full">
                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0',
                      selected ? 'text-primary' : 'text-muted-foreground',
                    )}
                  />
                  <span className="text-xs font-semibold leading-snug">
                    {option.shortLabel}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2 & 3. Conditional Curriculum / University / Self-Learner Fields */}
      {showDetails && profile.track === 'high-school' && (
        <div className="space-y-3.5 pt-0.5">
          <SearchableCombobox
            label="Educational Board / Curriculum"
            placeholder="Select a board or curriculum..."
            searchPlaceholder="Search Cambridge, FBISE, BISE Rawalpindi, CBSE, IB, AP..."
            options={EDUCATION_BOARDS}
            value={profile.boardId}
            customValue={profile.customBoard}
            customOptionLabel="Other / Custom Board"
            customInputLabel="Enter your board or curriculum name"
            customInputPlaceholder="e.g. Regional Board, State Exam, or Custom Syllabus"
            optional
            onChange={(nextId, nextCustom) => {
              soundFx.playDockTap();
              onChangeProfile((prev) => ({
                ...prev,
                boardId: nextId,
                customBoard: nextCustom,
                updatedAt: new Date().toISOString(),
              }));
            }}
          />

          <div className="space-y-1.5">
            <label htmlFor={stageInputId} className="block text-xs font-medium text-foreground">
              Grade / Year / Exam Stage
              <span className="ml-1.5 font-normal text-muted-foreground">Optional</span>
            </label>
            <input
              id={stageInputId}
              type="text"
              value={profile.gradeLevel}
              maxLength={60}
              onChange={(e) =>
                onChangeProfile((prev) => ({
                  ...prev,
                  gradeLevel: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="e.g. O2, Grade 10, Class 12, FSc Part 1, IB Year 1"
              className="w-full min-h-[40px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
      )}

      {showDetails && profile.track === 'university' && (
        <div className="space-y-3.5 pt-0.5">
          <SearchableCombobox
            label="University / Institution"
            placeholder="Search or choose your university..."
            searchPlaceholder="Search 10,000+ universities worldwide (MIT, Oxford, NUST, Tokyo, NUS...)"
            options={worldUniversities}
            value={profile.universityId}
            customValue={profile.customUniversity}
            customOptionLabel="Other University"
            customInputLabel="Enter your university or college name"
            customInputPlaceholder="e.g. University of Engineering & Technology Taxila"
            helperText={
              loadingUniversities
                ? 'Loading full global directory (10,000+ universities)...'
                : `${worldUniversities.length.toLocaleString()} universities indexed across 200+ countries. See Student Benefits in Settings for verified perks.`
            }
            maxVisible={80}
            optional
            onChange={(nextId, nextCustom) => {
              soundFx.playDockTap();
              onChangeProfile((prev) => ({
                ...prev,
                universityId: nextId,
                customUniversity: nextCustom,
                updatedAt: new Date().toISOString(),
              }));
            }}
          />

          <SearchableCombobox
            label="Degree Program"
            placeholder="Choose your degree or major..."
            searchPlaceholder="Search Computer Science, Electrical, Physics, BBA, MBBS..."
            options={DEGREE_PROGRAMS}
            value={profile.degreeId}
            customValue={profile.customDegree}
            customOptionLabel="Other Degree"
            customInputLabel="Enter your degree program or major"
            customInputPlaceholder="e.g. BS Computational Linguistics, MSc Robotics"
            optional
            onChange={(nextId, nextCustom) => {
              soundFx.playDockTap();
              onChangeProfile((prev) => ({
                ...prev,
                degreeId: nextId,
                customDegree: nextCustom,
                updatedAt: new Date().toISOString(),
              }));
            }}
          />

          <div className="space-y-1.5">
            <label htmlFor={stageInputId} className="block text-xs font-medium text-foreground">
              Year / Semester
              <span className="ml-1.5 font-normal text-muted-foreground">Optional</span>
            </label>
            <input
              id={stageInputId}
              type="text"
              value={profile.gradeLevel}
              maxLength={60}
              onChange={(e) =>
                onChangeProfile((prev) => ({
                  ...prev,
                  gradeLevel: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="e.g. Year 2, Semester 4, Final Year"
              className="w-full min-h-[40px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
      )}

      {showDetails && profile.track === 'self-learner' && (
        <div className="space-y-1.5 pt-0.5">
          <label htmlFor={focusInputId} className="block text-xs font-medium text-foreground">
            Learning Focus / Goal
            <span className="ml-1.5 font-normal text-muted-foreground">Optional</span>
          </label>
          <input
            id={focusInputId}
            type="text"
            value={profile.customFocus}
            maxLength={160}
            onChange={(e) =>
              onChangeProfile((prev) => ({
                ...prev,
                customFocus: e.target.value,
                updatedAt: new Date().toISOString(),
              }))
            }
            placeholder="e.g. Machine Learning, Competitive Programming, SAT, Languages"
            className="w-full min-h-[40px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}

      {/* Quiet Tailoring Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
        <p className="min-w-0 truncate">
          Study &amp; AI context:{' '}
          <span className="font-medium text-foreground">{summary.compactLabel}</span>
        </p>
        {onApplyRecommendedSubjects && subjectsDiffer && (
          <button
            type="button"
            onClick={() => {
              soundFx.playDockTap();
              onApplyRecommendedSubjects(recommendedSubjects);
            }}
            className="text-primary hover:underline font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Match subjects ({recommendedSubjects.join(', ')})
          </button>
        )}
      </div>

      {/* 4. Optional Google Workspace Toggles */}
      {showWorkspaceToggles && workspacePrefs && onChangeWorkspacePrefs && (
        <div className="space-y-2.5 border-t border-border/70 pt-4">
          <div className="space-y-0.5">
            <h4 className="text-xs font-semibold text-foreground">
              Optional Google Workspace Sync
            </h4>
            <p className="text-[11px] text-muted-foreground">
              Choose which Google services to request when signing in. Everything works offline without them.
            </p>
          </div>

          <div className="divide-y divide-border/60 rounded-xl border border-border bg-white/45 dark:bg-slate-900/40">
            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer">
              <span className="flex items-center gap-2.5 min-w-0">
                <HardDrive className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-foreground">Google Drive</span>
                  <span className="block text-[11px] text-muted-foreground truncate">
                    Browse, import, and export study files
                  </span>
                </span>
              </span>
              <Switch
                aria-label="Enable Google Drive sync"
                checked={workspacePrefs.drive}
                onCheckedChange={(checked) => {
                  soundFx.playDockTap();
                  onChangeWorkspacePrefs((prev) => ({ ...prev, drive: checked }));
                }}
              />
            </label>

            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer">
              <span className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-foreground">Google Docs</span>
                  <span className="block text-[11px] text-muted-foreground truncate">
                    Import and update notes directly in Docs
                  </span>
                </span>
              </span>
              <Switch
                aria-label="Enable Google Docs sync"
                checked={workspacePrefs.docs}
                onCheckedChange={(checked) => {
                  soundFx.playDockTap();
                  onChangeWorkspacePrefs((prev) => ({ ...prev, docs: checked }));
                }}
              />
            </label>

            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer">
              <span className="flex items-center gap-2.5 min-w-0">
                <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-foreground">Google Calendar &amp; Tasks</span>
                  <span className="block text-[11px] text-muted-foreground truncate">
                    Sync study blocks, exam dates, and tasks
                  </span>
                </span>
              </span>
              <Switch
                aria-label="Enable Google Calendar sync"
                checked={workspacePrefs.calendar}
                onCheckedChange={(checked) => {
                  soundFx.playDockTap();
                  onChangeWorkspacePrefs((prev) => ({ ...prev, calendar: checked }));
                }}
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
