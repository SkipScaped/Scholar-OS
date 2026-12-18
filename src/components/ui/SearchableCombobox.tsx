import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { CUSTOM_OPTION_ID, type CatalogOption } from '@/src/data/academicCatalog';
import { cn } from '@/src/lib/utils';
import { filterCatalogItems } from '@/src/utils/academicProfile';

interface SearchableComboboxProps {
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  options: CatalogOption[];
  value: string;
  customValue: string;
  customOptionLabel: string;
  customInputLabel: string;
  customInputPlaceholder: string;
  optional?: boolean;
  helperText?: string;
  maxVisible?: number;
  onChange: (nextId: string, nextCustomValue: string) => void;
  className?: string;
}

export const SearchableCombobox: React.FC<SearchableComboboxProps> = ({
  label,
  placeholder,
  searchPlaceholder,
  options,
  value,
  customValue,
  customOptionLabel,
  customInputLabel,
  customInputPlaceholder,
  optional = false,
  helperText,
  maxVisible = 80,
  onChange,
  className,
}) => {
  const labelId = useId();
  const listboxId = useId();
  const customInputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const customInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const isCustom = value === CUSTOM_OPTION_ID;
  const selectedOption = useMemo(
    () => (value && !isCustom ? options.find((o) => o.id === value) ?? null : null),
    [options, value, isCustom],
  );

  const { grouped, flatItems, totalMatches } = useMemo(() => {
    const allGrouped = filterCatalogItems(options, query);
    let count = 0;
    let remaining = Math.max(10, maxVisible);
    const limited: typeof allGrouped = [];
    const flat: CatalogOption[] = [];
    for (const section of allGrouped) {
      count += section.items.length;
      if (remaining <= 0) continue;
      const slice = section.items.slice(0, remaining);
      if (slice.length > 0) {
        limited.push({ group: section.group, items: slice });
        flat.push(...slice);
        remaining -= slice.length;
      }
    }
    return { grouped: limited, flatItems: flat, totalMatches: count };
  }, [options, query, maxVisible]);
  const totalSelectable = flatItems.length + 1; // +1 for "Other / Custom"

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 10);
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onDocumentKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
        window.setTimeout(() => triggerRef.current?.focus(), 0);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onDocumentKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onDocumentKeyDown, true);
    };
  }, [open]);

  const selectOption = (opt: CatalogOption) => {
    onChange(opt.id, '');
    setQuery('');
    setOpen(false);
  };

  const selectCustom = (seedText?: string) => {
    const seeded = typeof seedText === 'string' ? seedText.trim() : customValue;
    onChange(CUSTOM_OPTION_ID, seeded);
    setQuery('');
    setOpen(false);
    window.setTimeout(() => customInputRef.current?.focus(), 20);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('', '');
    setQuery('');
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % totalSelectable);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + totalSelectable) % totalSelectable);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex < flatItems.length) {
        selectOption(flatItems[activeIndex]);
      } else {
        selectCustom(query.trim() || customValue);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      window.setTimeout(() => triggerRef.current?.focus(), 0);
    }
  };

  const fallbackSlugLabel =
    !isCustom && !selectedOption && value.startsWith('uni-w-')
      ? value
          .slice('uni-w-'.length)
          .split('-')
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ')
      : '';

  const displayLabel = isCustom
    ? customValue.trim()
      ? `${customValue.trim()} (Custom)`
      : customOptionLabel
    : selectedOption
    ? selectedOption.label
    : fallbackSlugLabel;

  const hasValue = Boolean(selectedOption || isCustom);
  const trimmedQuery = query.trim();

  let runningIndex = -1;

  return (
    <div ref={containerRef} className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-xs font-medium text-foreground">
          {label}
          {optional && (
            <span className="ml-1.5 font-normal text-muted-foreground">Optional</span>
          )}
        </span>
      </div>

      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-labelledby={labelId}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'w-full min-h-[40px] flex items-center justify-between gap-2 rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 px-3 py-2 text-left text-xs transition outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
            hasValue ? 'pr-14' : 'pr-9',
            open && 'ring-2 ring-ring border-primary/50',
            hasValue ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          <span className="truncate flex-1">{displayLabel || placeholder}</span>
        </button>
        {hasValue && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={handleClear}
            className="absolute right-8 rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute right-2.5 w-4 h-4 text-muted-foreground transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </div>

      {open && (
        <div className="rounded-xl border border-border bg-white dark:bg-slate-900 shadow-xl overflow-hidden animate-popover-in">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2 bg-slate-50/80 dark:bg-slate-950/60">
            <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={searchPlaceholder}
              aria-label={`Search ${label}`}
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => setQuery('')}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            className="max-h-56 overflow-y-auto py-1"
          >
            {grouped.length === 0 ? (
              <div className="px-3 py-3 text-xs text-muted-foreground">
                No matching entries for &ldquo;{trimmedQuery}&rdquo;. Add it below as a custom entry.
              </div>
            ) : (
              grouped.map((section) => (
                <div key={section.group} role="group" aria-label={section.group} className="pb-1">
                  <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3 py-1 text-[11px] font-semibold text-muted-foreground border-b border-border/50">
                    {section.group}
                  </div>
                  {section.items.map((opt) => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isSelected = value === opt.id;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => selectOption(opt)}
                        className={cn(
                          'w-full flex items-start justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer',
                          isActive && 'bg-accent text-accent-foreground',
                          isSelected && !isActive && 'bg-primary/10',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className={cn('truncate', isSelected ? 'font-semibold text-foreground' : 'text-foreground')}>
                            {opt.label}
                          </p>
                          {opt.subtitle && (
                            <p className="truncate text-[11px] text-muted-foreground">
                              {opt.subtitle}
                            </p>
                          )}
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}

            {totalMatches > flatItems.length && (
              <div className="px-3 py-1.5 text-[11px] text-muted-foreground bg-slate-50/70 dark:bg-slate-950/50 border-t border-border/50">
                Showing {flatItems.length.toLocaleString()} of {totalMatches.toLocaleString()} — type to filter faster.
              </div>
            )}

            <div className="sticky bottom-0 z-10 border-t border-border bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm mt-0.5 pt-0.5">
              <button
                type="button"
                role="option"
                aria-selected={isCustom}
                onMouseEnter={() => setActiveIndex(flatItems.length)}
                onClick={() => selectCustom(trimmedQuery || customValue)}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-primary transition-colors cursor-pointer',
                  activeIndex === flatItems.length && 'bg-accent',
                )}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {trimmedQuery ? `Use "${trimmedQuery}" (${customOptionLabel})` : customOptionLabel}
                  </span>
                </span>
                {isCustom && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {isCustom && (
        <div className="pt-1 space-y-1">
          <label htmlFor={customInputId} className="block text-[11px] font-medium text-muted-foreground">
            {customInputLabel}
          </label>
          <input
            ref={customInputRef}
            id={customInputId}
            type="text"
            value={customValue}
            maxLength={140}
            onChange={(e) => onChange(CUSTOM_OPTION_ID, e.target.value)}
            placeholder={customInputPlaceholder}
            className="w-full min-h-[38px] rounded-xl border border-input bg-white/85 dark:bg-slate-900/90 px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}

      {helperText && !open && (
        <p className="text-[11px] text-muted-foreground">{helperText}</p>
      )}
    </div>
  );
};
