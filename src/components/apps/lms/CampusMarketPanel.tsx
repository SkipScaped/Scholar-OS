import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  LmsClass,
  LmsStudent,
  MarketCategory,
  MarketCondition,
  MarketListing,
} from './lmsTypes';
import { soundFx } from '../../../utils/soundFx';

interface CampusMarketPanelProps {
  listings: MarketListing[];
  onSaveListings: (next: MarketListing[]) => void;
  activeClass: LmsClass | null;
  viewerRole: 'teacher' | 'student';
  activeStudent: LmsStudent | null;
  onInquiryToChat: (listing: MarketListing) => void;
}

const CATEGORIES: Array<'All' | MarketCategory> = [
  'All',
  'Books',
  'Past Papers',
  'Stationery',
  'Calculators',
  'Lab Gear',
  'Notes',
];

const CONDITIONS: MarketCondition[] = ['New', 'Like New', 'Used', 'Fair'];

export const CampusMarketPanel: React.FC<CampusMarketPanelProps> = ({
  listings,
  onSaveListings,
  activeClass,
  viewerRole,
  activeStudent,
  onInquiryToChat,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | MarketCategory>('All');
  const [showPendingOnly, setShowPendingOnly] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  // New listing form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newCategory, setNewCategory] = useState<MarketCategory>('Books');
  const [condition, setCondition] = useState<MarketCondition>('Like New');
  const [pricePkr, setPricePkr] = useState('800');
  const [pickupSpot, setPickupSpot] = useState('School Library Counter');
  const [allowSwap, setAllowSwap] = useState(true);

  const isTeacher = viewerRole === 'teacher';
  const actorId = isTeacher ? 'teacher' : activeStudent?.id || 'student';
  const pendingCount = listings.filter((l) => l.status === 'pending').length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter((item) => {
      if (!isTeacher && item.status === 'rejected') return false;
      if (!isTeacher && item.status === 'pending' && item.sellerId !== actorId) return false;
      if (showPendingOnly && item.status !== 'pending') return false;
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [listings, query, category, showPendingOnly, isTeacher, actorId]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    soundFx.playDockTap();
    const created: MarketListing = {
      id: `mk-${Date.now()}`,
      title: title.trim(),
      description: description.trim() || 'Clean student item available for campus pickup.',
      category: newCategory,
      condition,
      pricePkr: Math.max(0, Math.round(Number(pricePkr) || 0)),
      allowSwap,
      sellerId: actorId,
      sellerName: isTeacher ? 'Teacher (Moderator)' : activeStudent?.name || 'Student',
      sellerClass: activeClass?.name || 'Scholar OS Campus',
      pickupSpot: pickupSpot.trim() || 'School Reception',
      status: isTeacher ? 'approved' : 'pending',
      interestedBuyers: [],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onSaveListings([created, ...listings]);
    setTitle('');
    setDescription('');
    setPricePkr('800');
    setFormOpen(false);
  };

  const updateItem = (id: string, patch: Partial<MarketListing>) => {
    soundFx.playDockTap();
    onSaveListings(listings.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleInterest = (item: MarketListing) => {
    const already = item.interestedBuyers.includes(actorId);
    const nextBuyers = already
      ? item.interestedBuyers.filter((id) => id !== actorId)
      : [...item.interestedBuyers, actorId];
    updateItem(item.id, { interestedBuyers: nextBuyers });
    if (!already) {
      onInquiryToChat(item);
    }
  };

  return (
    <div className="space-y-4">
      {/* Safety Banner & Top Bar */}
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 max-w-2xl">
          <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold">Campus Books &amp; Stationery Marketplace</h2>
            <p className="text-[11px] text-muted-foreground">
              Students buy, sell, donate, or swap textbooks, past papers, calculators &amp; lab
              gear inside school — zero commission, teacher-reviewed listings for safety.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {formOpen ? 'Close Form' : 'Sell / Swap Item'}
        </button>
      </div>

      {/* Create Listing Form */}
      {formOpen && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-border bg-card p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            placeholder="Item title (e.g., O Level Maths D 4024 Topical Book)"
            className="md:col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MarketCategory)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
          >
            {CATEGORIES.filter((c) => c !== 'All').map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as MarketCondition)}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
          >
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                Condition: {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            step={50}
            value={pricePkr}
            onChange={(e) => setPricePkr(e.target.value)}
            placeholder="Price in PKR (0 for free)"
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
          />
          <input
            value={pickupSpot}
            onChange={(e) => setPickupSpot(e.target.value)}
            placeholder="On-campus pickup spot (e.g., Library)"
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Short details (edition, markings, included items)..."
            className="md:col-span-2 rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none resize-none"
          />
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={allowSwap}
                onChange={(e) => setAllowSwap(e.target.checked)}
                className="accent-primary"
              />
              Open to book / stationery swap
            </label>
            <div className="flex items-center gap-2">
              {!isTeacher && (
                <span className="text-[10px] text-amber-600 dark:text-amber-300">
                  Sent to teacher for quick approval before publishing.
                </span>
              )}
              <button
                type="submit"
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
              >
                Post Listing
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search books, past papers, calculators, notes..."
            className="w-full rounded-xl border border-border bg-card pl-8 pr-3 py-2 text-xs outline-none"
          />
        </div>
        {isTeacher && (
          <button
            type="button"
            onClick={() => setShowPendingOnly((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              showPendingOnly
                ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-border bg-card text-muted-foreground'
            }`}
          >
            Approval Queue ({pendingCount})
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
              category === cat
                ? 'bg-primary text-primary-foreground'
                : 'bg-card border border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Listings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filtered.map((item) => {
          const isSeller = item.sellerId === actorId;
          const isInterested = item.interestedBuyers.includes(actorId);
          return (
            <div
              key={item.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 bg-card ${
                item.status === 'pending'
                  ? 'border-amber-500/45 bg-amber-500/5'
                  : item.status === 'sold'
                  ? 'opacity-65 border-border'
                  : 'border-border'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-md bg-primary/12 text-primary px-2 py-0.5 text-[10px] font-semibold">
                    {item.category}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      item.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : item.status === 'pending'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : item.status === 'reserved'
                        ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                        : item.status === 'sold'
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {item.status === 'pending' ? 'Needs Approval' : item.status}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold leading-snug">{item.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-baseline justify-between gap-2 pt-1">
                  <p className="text-base font-bold text-primary font-mono">
                    {item.pricePkr === 0 ? 'FREE / DONATE' : `PKR ${item.pricePkr.toLocaleString()}`}
                  </p>
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {item.condition}
                  </span>
                </div>

                <div className="space-y-1 text-[11px] text-muted-foreground border-t border-border pt-2">
                  <p className="flex items-center gap-1.5">
                    <ShoppingBag className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {item.sellerName} · {item.sellerClass}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">Pickup: {item.pickupSpot}</span>
                  </p>
                  {item.allowSwap && (
                    <p className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                      <RefreshCw className="w-3 h-3 shrink-0" /> Open to Swap
                    </p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {isTeacher && item.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => updateItem(item.id, { status: 'approved' })}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 text-white py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => updateItem(item.id, { status: 'rejected' })}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 text-white py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </>
                )}

                {!isSeller && item.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => handleInterest(item)}
                    className={`flex-1 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                      isInterested
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-primary text-primary-foreground'
                    }`}
                  >
                    {isInterested
                      ? `Interested (${item.interestedBuyers.length})`
                      : 'Request in Class Chat'}
                  </button>
                )}

                {(isSeller || isTeacher) && item.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => updateItem(item.id, { status: 'reserved' })}
                    className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium hover:bg-accent cursor-pointer"
                  >
                    Reserve
                  </button>
                )}

                {(isSeller || isTeacher) && item.status !== 'sold' && item.status !== 'pending' && (
                  <button
                    type="button"
                    onClick={() => updateItem(item.id, { status: 'sold' })}
                    className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium hover:bg-accent cursor-pointer"
                  >
                    Mark Sold
                  </button>
                )}

                {(isSeller || isTeacher) && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playDockTap();
                      onSaveListings(listings.filter((x) => x.id !== item.id));
                    }}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer ml-auto"
                    aria-label="Delete listing"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
          No listings found. Be the first student to post a book, past paper, or stationery bundle!
        </div>
      )}
    </div>
  );
};
