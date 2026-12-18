import { UNIVERSITIES, type CatalogOption } from '../data/academicCatalog';

type CompactUniversityTuple = [name: string, country: string, shortLabel?: string];

let cachedMerged: CatalogOption[] | null = null;
let inflightPromise: Promise<CatalogOption[]> | null = null;

function slugifyUni(name: string, country: string): string {
  const base = `${country}-${name}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return `uni-w-${base || 'entry'}`;
}

function normalizeKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function getBundledUniversities(): CatalogOption[] {
  return UNIVERSITIES;
}

export async function loadAllWorldUniversities(): Promise<CatalogOption[]> {
  if (cachedMerged) return cachedMerged;
  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    try {
      const res = await fetch('/data/world-universities.json');
      if (!res.ok) return UNIVERSITIES;
      const rows = (await res.json()) as CompactUniversityTuple[];
      if (!Array.isArray(rows) || rows.length === 0) return UNIVERSITIES;

      const seenNames = new Set<string>();
      const seenIds = new Set<string>();
      const merged: CatalogOption[] = [];

      for (const existing of UNIVERSITIES) {
        merged.push(existing);
        seenNames.add(normalizeKey(existing.label));
        seenIds.add(existing.id);
      }

      for (const tuple of rows) {
        if (!Array.isArray(tuple) || typeof tuple[0] !== 'string' || typeof tuple[1] !== 'string') continue;
        const name = tuple[0].trim();
        const country = tuple[1].trim();
        const shortLabel = typeof tuple[2] === 'string' && tuple[2].trim() ? tuple[2].trim() : undefined;
        if (!name || !country) continue;
        const nk = normalizeKey(name);
        if (seenNames.has(nk)) continue;
        let id = slugifyUni(name, country);
        if (seenIds.has(id)) {
          id = `${id}-${merged.length}`.slice(0, 80);
        }
        seenNames.add(nk);
        seenIds.add(id);
        merged.push({
          id,
          label: name,
          shortLabel,
          group: country,
          subtitle: country,
          keywords: shortLabel ? [shortLabel.toLowerCase(), country.toLowerCase()] : [country.toLowerCase()],
        });
      }

      cachedMerged = merged;
      return merged;
    } catch {
      return UNIVERSITIES;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}
