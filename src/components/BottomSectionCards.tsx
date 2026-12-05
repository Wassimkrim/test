import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { optimizeStorageUrl } from '../lib/media';
import { prefetchRoute } from '../lib/prefetch';
import type { SectionItem } from '../types/store';

export type BottomSectionKey = 'mugs' | 'poster' | 'puzzle' | 'custom';

interface BottomSectionCardsProps {
  currentSection?: BottomSectionKey;
  homeGrid?: boolean;
}

function resolveCanonicalSection(sec: SectionItem): BottomSectionKey | string {
  const slug = (sec.slug || '').trim().toLowerCase();
  const link = (sec.link || '').trim().toLowerCase();

  if (slug === 'mugs' || link === '/mugs' || link === '/section/mugs') {
    return 'mugs';
  }
  if (
    slug === 'poster' ||
    slug === 'frame' ||
    slug === 'frames' ||
    link === '/section/poster'
  ) {
    return 'poster';
  }
  if (slug === 'puzzle' || link === '/puzzle' || link === '/section/puzzle') {
    return 'puzzle';
  }
  if (slug === 'custom' || slug === 'custom-order' || link === '/custom-order') {
    return 'custom';
  }
  return slug;
}

function resolveSectionLink(sec: SectionItem): string {
  const raw = (sec.link || '').trim();
  if (raw && raw !== '/') return raw;
  const canonical = resolveCanonicalSection(sec);
  if (canonical === 'mugs') return '/mugs';
  if (canonical === 'poster') return '/section/poster';
  if (canonical === 'puzzle') return '/puzzle';
  if (canonical === 'custom') return '/custom-order';
  return raw || '/';
}

export default function BottomSectionCards({
  currentSection,
  homeGrid = false,
}: BottomSectionCardsProps) {
  const { sections } = useStore();

  const visibleSections = (() => {
    const activeSorted = [...sections]
      .filter((s) => s && s.active !== false)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

    const seenKeys = new Set<string>();
    const out: SectionItem[] = [];

    for (const sec of activeSorted) {
      const canonical = resolveCanonicalSection(sec);
      if (currentSection && (sec.slug === currentSection || canonical === currentSection)) {
        continue;
      }
      const dedupeKey = canonical || sec.id;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      out.push(sec);
    }

    return out;
  })();

  if (visibleSections.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Store sections"
      className={`mt-5 grid ${
        homeGrid
          ? 'grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 lg:gap-6'
          : 'grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-5'
      }`}
    >
      {visibleSections.map((sec, idx) => {
        const targetLink = resolveSectionLink(sec);
        const imgSrc = sec.image_url
          ? optimizeStorageUrl(sec.image_url, { width: 800, quality: 78 })
          : '';

        return (
          <div
            key={sec.id}
            className="transition-transform duration-200 hover:-translate-y-1"
          >
            <Link
              to={targetLink}
              onMouseEnter={() => prefetchRoute(targetLink)}
              onFocus={() => prefetchRoute(targetLink)}
              onTouchStart={() => prefetchRoute(targetLink)}
              className={`block rounded-[24px] bg-white border border-white shadow-[0_4px_16px_rgba(0,110,160,0.1)] hover:shadow-[0_10px_26px_rgba(0,110,160,0.18)] transition-shadow focus-visible:outline-2 focus-visible:outline-[#00AEEF] ${
                homeGrid ? 'p-3 lg:p-3.5' : 'p-3'
              }`}
            >
              {/* Large image area (#DDF1FB pale blue placeholder when no image uploaded) */}
              <div
                className={`w-full overflow-hidden rounded-[16px] ${
                  imgSrc ? 'bg-[#EBF7FD]' : 'bg-[#DDF1FB]'
                } ${
                  homeGrid ? 'aspect-[16/8.2] sm:aspect-[16/9]' : 'aspect-[16/8.2]'
                }`}
              >
                {imgSrc ? (
                  <img
                    src={imgSrc}
                    alt={`${sec.title_en} - ${sec.title_ar}`}
                    width={800}
                    height={450}
                    loading={homeGrid ? (idx < 2 ? 'eager' : 'lazy') : 'lazy'}
                    fetchPriority={homeGrid && idx === 0 ? 'high' : undefined}
                    decoding={homeGrid && idx === 0 ? 'sync' : 'async'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
                  />
                ) : (
                  <div className="h-full w-full bg-[#DDF1FB]" aria-hidden="true" />
                )}
              </div>

              {/* Bottom Title Row: English Left, Arabic Right in dark teal #1B5870 */}
              <div className="mt-2.5 px-1 flex items-center justify-between gap-2 min-h-[28px]">
                <span
                  className={`font-latin uppercase tracking-tight leading-none ${
                    homeGrid
                      ? 'text-xl sm:text-2xl lg:text-[26px]'
                      : 'text-xl md:text-base lg:text-lg xl:text-xl'
                  }`}
                  style={{ color: 'var(--color-section-teal)' }}
                >
                  {sec.title_en}
                </span>
                <span
                  dir="rtl"
                  className={`font-arabic leading-tight text-right shrink-0 ${
                    homeGrid
                      ? 'text-lg sm:text-xl lg:text-2xl'
                      : 'text-lg md:text-sm lg:text-base xl:text-lg'
                  }`}
                  style={{ color: 'var(--color-section-teal)' }}
                >
                  {sec.title_ar}
                </span>
              </div>
            </Link>
          </div>
        );
      })}
    </section>
  );
}
