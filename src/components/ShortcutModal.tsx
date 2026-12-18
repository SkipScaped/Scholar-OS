import React, { useEffect, useState } from 'react';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { cn } from '@/src/lib/utils';
import type { NoteItem } from '../data/scholarSeed';
import { sanitizeShortcutUrl } from '../utils/securityHelpers';
import { soundFx } from '../utils/soundFx';
import type { DesktopShortcut, ShortcutKind, VfsFile } from '../utils/storage';
import { ACCENT_SWATCHES, AppIconTile, ICON_PICKER_OPTIONS } from './AppIconTile';

interface ShortcutModalProps {
  open: boolean;
  onClose: () => void;
  editing?: DesktopShortcut | null;
  apps: Array<{ id: string; shortTitle: string }>;
  notes: NoteItem[];
  files: VfsFile[];
  onSave: (shortcut: DesktopShortcut) => void;
}

export const ShortcutModal: React.FC<ShortcutModalProps> = ({
  open,
  onClose,
  editing,
  apps,
  notes,
  files,
  onSave,
}) => {
  const [kind, setKind] = useState<ShortcutKind>('url');
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  const [iconKey, setIconKey] = useState('link');
  const [accent, setAccent] = useState(ACCENT_SWATCHES[0].value);
  const [error, setError] = useState<string | null>(null);

  const visibleFiles = files.filter((f) => !f.trashed);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setKind(editing.kind);
      setLabel(editing.label);
      setTarget(editing.target);
      setIconKey(editing.iconKey);
      setAccent(editing.accent);
    } else {
      setKind('url');
      setLabel('');
      setTarget('');
      setIconKey('link');
      setAccent(ACCENT_SWATCHES[0].value);
    }
  }, [open, editing]);

  const handleKindChange = (next: ShortcutKind) => {
    setKind(next);
    setError(null);
    if (next === 'app') {
      setTarget(apps[0]?.id ?? 'scholar-hub');
      if (!label) setLabel(apps[0]?.shortTitle ?? 'App');
      setIconKey('rocket');
    } else if (next === 'note') {
      setTarget(notes[0]?.id ?? '');
      if (!label && notes[0]) setLabel(notes[0].title.slice(0, 30));
      setIconKey('note');
    } else if (next === 'file') {
      setTarget(visibleFiles[0]?.id ?? '');
      if (!label && visibleFiles[0]) setLabel(visibleFiles[0].name.slice(0, 30));
      setIconKey('file');
    } else if (next === 'gdoc') {
      setTarget('');
      setIconKey('gdoc');
      setAccent('from-sky-400 via-blue-500 to-blue-600');
    } else {
      setTarget('');
      setIconKey('globe');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setError('Enter a shortcut name.');
      return;
    }

    let finalTarget = target.trim();
    if (kind === 'url' || kind === 'gdoc') {
      const safe = sanitizeShortcutUrl(finalTarget);
      if (!safe) {
        setError('Enter a valid http:// or https:// link (unsafe schemes are blocked).');
        return;
      }
      finalTarget = safe;
    } else if (!finalTarget) {
      setError(`Choose a ${kind} to link to.`);
      return;
    }

    soundFx.playSuccess();
    onSave({
      id: editing?.id ?? `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel.slice(0, 48),
      kind,
      target: finalTarget,
      iconKey,
      accent,
    });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-md max-h-[88vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit Desktop Shortcut' : 'New Desktop Shortcut'}</DialogTitle>
          <DialogDescription>
            Pin a website, Google Doc, app, saved note, or Finder file directly to your desktop.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Preview */}
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card/60 p-3">
            <AppIconTile icon={iconKey} accent={accent} size="lg" />
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{label.trim() || 'Shortcut Preview'}</p>
              <p className="text-[11px] text-muted-foreground capitalize truncate">
                {kind === 'gdoc' ? 'Google Doc' : kind} shortcut
              </p>
            </div>
          </div>

          {/* Kind selector */}
          <div className="space-y-1.5">
            <label className="font-semibold">Shortcut Type</label>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  ['url', 'Website'],
                  ['gdoc', 'Google Doc'],
                  ['app', 'App'],
                  ['note', 'Note'],
                  ['file', 'File'],
                ] as Array<[ShortcutKind, string]>
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleKindChange(id)}
                  className={cn(
                    'py-1.5 rounded-lg font-medium border transition cursor-pointer text-[11px]',
                    kind === id
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-secondary/60 border-border hover:bg-secondary',
                  )}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          {/* Label */}
          <div className="space-y-1.5">
            <label htmlFor="shortcut-label" className="font-semibold">
              Display Label
            </label>
            <input
              id="shortcut-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={48}
              placeholder="e.g. Physics Formula Sheet"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Target */}
          <div className="space-y-1.5">
            <label htmlFor="shortcut-target" className="font-semibold">
              {kind === 'url'
                ? 'Website URL'
                : kind === 'gdoc'
                ? 'Google Doc URL'
                : kind === 'app'
                ? 'Application'
                : kind === 'note'
                ? 'Saved Note'
                : 'Finder File'}
            </label>
            {kind === 'url' || kind === 'gdoc' ? (
              <input
                id="shortcut-target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={
                  kind === 'gdoc'
                    ? 'https://docs.google.com/document/d/...'
                    : 'https://phet.colorado.edu'
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-ring"
              />
            ) : kind === 'app' ? (
              <select
                id="shortcut-target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.shortTitle}
                  </option>
                ))}
              </select>
            ) : kind === 'note' ? (
              <select
                id="shortcut-target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                {notes.length === 0 ? (
                  <option value="">No notes saved yet</option>
                ) : (
                  notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title} ({n.subject})
                    </option>
                  ))
                )}
              </select>
            ) : (
              <select
                id="shortcut-target"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
              >
                {visibleFiles.length === 0 ? (
                  <option value="">No files in Finder yet</option>
                ) : (
                  visibleFiles.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          {/* Accent Color */}
          <div className="space-y-1.5">
            <span className="font-semibold">Tile Color</span>
            <div className="flex flex-wrap gap-2">
              {ACCENT_SWATCHES.map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  title={sw.label}
                  aria-label={sw.label}
                  onClick={() => setAccent(sw.value)}
                  className={cn(
                    'w-7 h-7 rounded-lg bg-gradient-to-br cursor-pointer transition-transform',
                    sw.value,
                    accent === sw.value ? 'ring-2 ring-offset-2 ring-primary ring-offset-background scale-110' : 'opacity-85 hover:opacity-100',
                  )}
                />
              ))}
            </div>
          </div>

          {/* Icon Picker */}
          <div className="space-y-1.5">
            <span className="font-semibold">Icon</span>
            <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-32 overflow-auto p-1 rounded-xl border border-border bg-card/40">
              {ICON_PICKER_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  title={opt.label}
                  aria-label={opt.label}
                  onClick={() => setIconKey(opt.key)}
                  className={cn(
                    'p-1 rounded-lg flex items-center justify-center cursor-pointer transition',
                    iconKey === opt.key ? 'bg-primary/20 ring-2 ring-primary' : 'hover:bg-secondary',
                  )}
                >
                  <AppIconTile icon={opt.key} accent={accent} size="sm" />
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-rose-600 dark:text-rose-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              {editing ? 'Save Shortcut' : 'Add Shortcut'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
