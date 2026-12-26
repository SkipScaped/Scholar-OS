import React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  AiBrain01Icon,
  Atom01Icon,
  Bookmark01Icon,
  BookOpen01Icon,
  BulbIcon,
  Calculator01Icon,
  Calendar01Icon,
  ChartLineData01Icon,
  CheckListIcon,
  Chemistry01Icon,
  Compass01Icon,
  CpuIcon,
  File01Icon,
  FlashIcon,
  Folder01Icon,
  Globe02Icon,
  GoogleDocIcon,
  GoogleDriveIcon,
  GraduationScrollIcon,
  HealthIcon,
  Home01Icon,
  Link01Icon,
  MapsLocation01Icon,
  MathIcon,
  Mortarboard01Icon,
  Note01Icon,
  PinIcon,
  PrismIcon,
  Rocket01Icon,
  Settings01Icon,
  StarIcon,
  Target01Icon,
  TestTube01Icon,
  Timer01Icon,
  Video01Icon,
  YoutubeIcon,
} from '@hugeicons/core-free-icons';
import { cn } from '@/src/lib/utils';

export type HugeIconData = React.ComponentProps<typeof HugeiconsIcon>['icon'];

export const ICON_REGISTRY: Record<string, HugeIconData> = {
  book: BookOpen01Icon,
  folder: Folder01Icon,
  compass: Compass01Icon,
  note: Note01Icon,
  checklist: CheckListIcon,
  chart: ChartLineData01Icon,
  calculator: Calculator01Icon,
  calendar: Calendar01Icon,
  video: Video01Icon,
  lab: TestTube01Icon,
  chemistry: Chemistry01Icon,
  atom: Atom01Icon,
  prism: PrismIcon,
  settings: Settings01Icon,
  gdoc: GoogleDocIcon,
  gdrive: GoogleDriveIcon,
  link: Link01Icon,
  globe: Globe02Icon,
  file: File01Icon,
  star: StarIcon,
  bookmark: Bookmark01Icon,
  pin: PinIcon,
  brain: AiBrain01Icon,
  cpu: CpuIcon,
  math: MathIcon,
  rocket: Rocket01Icon,
  target: Target01Icon,
  flash: FlashIcon,
  bulb: BulbIcon,
  timer: Timer01Icon,
  graduation: Mortarboard01Icon,
  scroll: GraduationScrollIcon,
  youtube: YoutubeIcon,
  home: Home01Icon,
  maps: MapsLocation01Icon,
  health: HealthIcon,
};

export const ICON_PICKER_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'gdoc', label: 'Google Doc' },
  { key: 'link', label: 'Web Link' },
  { key: 'globe', label: 'Website' },
  { key: 'note', label: 'Note' },
  { key: 'book', label: 'Study Book' },
  { key: 'file', label: 'Document' },
  { key: 'folder', label: 'Folder' },
  { key: 'atom', label: 'Physics' },
  { key: 'chemistry', label: 'Chemistry' },
  { key: 'math', label: 'Math' },
  { key: 'cpu', label: 'CS / Logic' },
  { key: 'lab', label: '3D Lab' },
  { key: 'chart', label: 'Graph' },
  { key: 'calculator', label: 'Calculator' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'star', label: 'Star' },
  { key: 'bookmark', label: 'Bookmark' },
  { key: 'pin', label: 'Pin' },
  { key: 'target', label: 'Exam Goal' },
  { key: 'rocket', label: 'Quick Launch' },
  { key: 'brain', label: 'AI Notes' },
  { key: 'graduation', label: 'Syllabus' },
];

export const ACCENT_SWATCHES: Array<{ label: string; value: string }> = [
  { label: 'Ocean Blue', value: 'from-sky-400 via-blue-500 to-blue-600' },
  { label: 'Royal Indigo', value: 'from-indigo-400 via-indigo-500 to-violet-600' },
  { label: 'Emerald', value: 'from-emerald-400 via-teal-500 to-teal-600' },
  { label: 'Cyan Glass', value: 'from-cyan-400 via-sky-500 to-blue-600' },
  { label: 'Amber Gold', value: 'from-amber-400 via-orange-500 to-orange-600' },
  { label: 'Rose Coral', value: 'from-rose-400 via-pink-500 to-rose-600' },
  { label: 'Fuchsia', value: 'from-fuchsia-400 via-purple-500 to-indigo-600' },
  { label: 'Slate Metal', value: 'from-slate-500 via-slate-600 to-slate-800' },
];

export function getRegistryIcon(key: string): HugeIconData {
  return ICON_REGISTRY[key] ?? Link01Icon;
}

interface AppIconTileProps {
  icon: HugeIconData | string;
  accent?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  strokeWidth?: number;
  badgeText?: string;
}

const SIZE_MAP = {
  xs: { box: 'w-6 h-6 rounded-[7px]', glyph: 13 },
  sm: { box: 'w-8 h-8 rounded-[9px]', glyph: 17 },
  md: { box: 'w-11 h-11 rounded-[13px]', glyph: 22 },
  lg: { box: 'w-12 h-12 rounded-[14px]', glyph: 24 },
  xl: { box: 'w-14 h-14 rounded-[16px]', glyph: 28 },
} as const;

export const AppIconTile: React.FC<AppIconTileProps> = ({
  icon,
  accent = 'from-sky-400 via-blue-500 to-blue-600',
  size = 'md',
  className,
  strokeWidth = 1.9,
  badgeText,
}) => {
  const resolved = typeof icon === 'string' ? getRegistryIcon(icon) : icon;
  const dims = SIZE_MAP[size];

  return (
    <div
      className={cn(
        'relative shrink-0 inline-flex items-center justify-center bg-gradient-to-br text-white select-none',
        'shadow-[0_6px_12px_-3px_rgba(2,6,23,0.4),inset_0_1.5px_0.5px_rgba(255,255,255,0.58),inset_0_-1.5px_2px_rgba(2,6,23,0.3)]',
        'ring-1 ring-inset ring-white/25 overflow-hidden transition-transform duration-150 ease-out will-change-transform',
        dims.box,
        accent,
        className,
      )}
    >
      {/* Crisp curved top specular glaze */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 inset-x-0 h-[58%] rounded-b-[100%] bg-gradient-to-b from-white/36 via-white/14 to-transparent"
      />
      {/* Subtle bottom rim bounce light */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 bottom-0 h-[2px] bg-white/25"
      />
      <HugeiconsIcon
        icon={resolved}
        size={dims.glyph}
        strokeWidth={strokeWidth}
        className="relative z-10 drop-shadow-[0_1.5px_1.5px_rgba(2,6,23,0.36)]"
      />
      {badgeText && (
        <span className="absolute -bottom-0.5 right-0.5 z-20 rounded-[4px] bg-slate-950/85 ring-1 ring-white/25 px-1 text-[8px] font-mono font-bold uppercase tracking-tight text-white">
          {badgeText}
        </span>
      )}
    </div>
  );
};
