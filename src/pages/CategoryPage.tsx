import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ChevronRight } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import PageShell from '../components/PageShell';
import ProductCard from '../components/ProductCard';
import BottomSectionCards from '../components/BottomSectionCards';
import BottomFooterBar from '../components/BottomFooterBar';
import LoadMorePill from '../components/LoadMorePill';
import ProductGridSkeleton from '../components/ProductSkeleton';
import HeroBanner from '../components/HeroBanner';
import PromoStrip from '../components/PromoStrip';
import ProductTypesRow from '../components/ProductTypesRow';
import type { CroppedHexItem } from '../components/puzzle/CustomHexWhatsAppModal';
import { useStore } from '../context/StoreContext';
import {
  fetchCategorySubFilters,
  fetchSectionCategories,
  fetchSectionProducts,
  fetchSectionProductTypes,
  getCachedCategoryBySlug,
  getCachedCategorySubFilters,
  getCachedSectionCategories,
  getCachedSectionProducts,
  getCachedSectionProductTypes,
  getCachedTrendingProducts,
  getTrendingProducts,
  guardSectionProducts,
  resolveCategoryBySlug,
  subscribeToSectionChanges,
} from '../services/products';
import { isAbortError, stableHash } from '../lib/cache';
import { useCategorySeo } from '../lib/seo';
import { useAppReducedMotion, useSkipCategorySlide } from '../lib/motion';
import { getOrderedSectionTypes, productMatchesTypeFilter } from '../lib/variants';
import { optimizeStorageUrl, productHasImage, shouldHideProductsWithoutImage } from '../lib/media';
import { prefetchCategorySlug } from '../lib/prefetch';
import { useDelayedFlag } from '../lib/useDelayedFlag';
import type {
  Category,
  Product,
  ProductType,
  SectionKey,
  SubFilter,
} from '../types/store';

const CropModal = lazy(() => import('../components/puzzle/CropModal'));
const CustomHexAddCard = lazy(() => import('../components/puzzle/CustomHexAddCard'));
const CustomHexWhatsAppModal = lazy(() => import('../components/puzzle/CustomHexWhatsAppModal'));

interface CategoryPageProps {
  sectionMode?: SectionKey;
}

interface CategoryPageSnapshot {
  activeCategory: Category | null;
  sectionCategories: Category[];
  categorySubFilters: SubFilter[];
  sectionProductTypes: ProductType[];
  rawProducts: Product[];
  trendingProducts: Product[];
  hasWarmCache: boolean;
}

function readCachedCategoryPageSnapshot(
  sectionMode?: SectionKey,
  slug?: string
): CategoryPageSnapshot {
  if (sectionMode) {
    const cats = getCachedSectionCategories(sectionMode) || [];
    const types = getCachedSectionProductTypes(sectionMode);
    const prods = getCachedSectionProducts(sectionMode);
    const trending =
      getCachedTrendingProducts({ section: sectionMode, limit: 9 }) || [];
    return {
      activeCategory: null,
      sectionCategories: cats.filter((c) => c.section === sectionMode && c.active !== false),
      categorySubFilters: [],
      sectionProductTypes: types,
      rawProducts: prods ? guardSectionProducts(prods, sectionMode) : [],
      trendingProducts: guardSectionProducts(trending, sectionMode),
      hasWarmCache: prods !== null,
    };
  }

  if (slug) {
    const resolved = getCachedCategoryBySlug(slug);
    if (resolved && resolved.active !== false && resolved.section) {
      const catSection = resolved.section;
      const cats = getCachedSectionCategories(catSection) || [];
      const subFilters = getCachedCategorySubFilters(resolved.id) || [];
      const types = getCachedSectionProductTypes(catSection);
      const prods = getCachedSectionProducts(catSection, resolved.id);
      const trending =
        getCachedTrendingProducts({
          section: catSection,
          categoryId: resolved.id,
          limit: 9,
        }) || [];
      return {
        activeCategory: resolved,
        sectionCategories: cats.filter((c) => c.section === catSection && c.active !== false),
        categorySubFilters: subFilters.filter((sf) => sf.category_id === resolved.id),
        sectionProductTypes: types,
        rawProducts: prods ? guardSectionProducts(prods, catSection, resolved.id) : [],
        trendingProducts: guardSectionProducts(trending, catSection, resolved.id),
        hasWarmCache: prods !== null,
      };
    }
  }

  return {
    activeCategory: null,
    sectionCategories: [],
    categorySubFilters: [],
    sectionProductTypes: [],
    rawProducts: [],
    trendingProducts: [],
    hasWarmCache: false,
  };
}

export default function CategoryPage({ sectionMode }: CategoryPageProps) {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const navType = useNavigationType();
  const { settings, bootSplashActive } = useStore();
  const prefersReducedMotion = useAppReducedMotion();
  const skipSlide = useSkipCategorySlide();

  const subFilterScrollRef = useRef<HTMLDivElement | null>(null);
  const catScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollCats, setCanScrollCats] = useState(false);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [isPopSnap, setIsPopSnap] = useState(false);
  const pendingSlugRef = useRef<string | null>(null);
  const committedRef = useRef(false);
  const safetyTimerRef = useRef<number | null>(null);

  const initialSnapRef = useRef<CategoryPageSnapshot | null>(null);
  if (initialSnapRef.current === null) {
    initialSnapRef.current = readCachedCategoryPageSnapshot(sectionMode, slug);
  }

  const [activeCategory, setActiveCategory] = useState<Category | null>(
    initialSnapRef.current.activeCategory
  );
  const [sectionCategories, setSectionCategories] = useState<Category[]>(
    initialSnapRef.current.sectionCategories
  );
  const [categorySubFilters, setCategorySubFilters] = useState<SubFilter[]>(
    initialSnapRef.current.categorySubFilters
  );
  const [sectionProductTypes, setSectionProductTypes] = useState<ProductType[]>(
    initialSnapRef.current.sectionProductTypes
  );
  const [rawProducts, setRawProducts] = useState<Product[]>(
    initialSnapRef.current.rawProducts
  );
  const [trendingProducts, setTrendingProducts] = useState<Product[]>(
    initialSnapRef.current.trendingProducts
  );
  const [pageLoading, setPageLoading] = useState(!initialSnapRef.current.hasWarmCache);

  const hashesRef = useRef({
    activeCategory: stableHash(initialSnapRef.current.activeCategory),
    sectionCategories: stableHash(initialSnapRef.current.sectionCategories),
    categorySubFilters: stableHash(initialSnapRef.current.categorySubFilters),
    sectionProductTypes: stableHash(initialSnapRef.current.sectionProductTypes),
    rawProducts: stableHash(initialSnapRef.current.rawProducts),
    trendingProducts: stableHash(initialSnapRef.current.trendingProducts),
  });
  const lastRouteKeyRef = useRef(`${sectionMode || ''}:${slug || ''}`);

  const [selectedSubFilterId, setSelectedSubFilterId] = useState<string | null>(null);
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(12);
  const [trendingVisible, setTrendingVisible] = useState(10);

  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [customHexItems, setCustomHexItems] = useState<CroppedHexItem[]>([]);
  const [customHexModalOpen, setCustomHexModalOpen] = useState(false);
  const [customHexError, setCustomHexError] = useState<string | null>(null);
  const hexErrTimerRef = useRef<number | null>(null);

  const showHexError = useCallback((msg: string) => {
    setCustomHexError(msg);
    if (hexErrTimerRef.current !== null) {
      window.clearTimeout(hexErrTimerRef.current);
    }
    hexErrTimerRef.current = window.setTimeout(() => {
      setCustomHexError(null);
    }, 3500);
  }, []);

  const handleCropComplete = useCallback(
    ({ custom_path, previewUrl }: { custom_path: string; previewUrl: string }) => {
      setCustomHexItems((prev) => [
        ...prev,
        {
          id: `hex-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          custom_path,
          previewUrl,
          shareUrl: custom_path,
        },
      ]);
      setCustomHexModalOpen(true);
    },
    []
  );

  const applyCategorySnapshot = useCallback((next: Omit<CategoryPageSnapshot, 'hasWarmCache'>) => {
    const hCat = stableHash(next.activeCategory);
    if (hCat !== hashesRef.current.activeCategory) {
      hashesRef.current.activeCategory = hCat;
      setActiveCategory(next.activeCategory);
    }
    const hCats = stableHash(next.sectionCategories);
    if (hCats !== hashesRef.current.sectionCategories) {
      hashesRef.current.sectionCategories = hCats;
      setSectionCategories(next.sectionCategories);
    }
    const hSub = stableHash(next.categorySubFilters);
    if (hSub !== hashesRef.current.categorySubFilters) {
      hashesRef.current.categorySubFilters = hSub;
      setCategorySubFilters(next.categorySubFilters);
    }
    const hTypes = stableHash(next.sectionProductTypes);
    if (hTypes !== hashesRef.current.sectionProductTypes) {
      hashesRef.current.sectionProductTypes = hTypes;
      setSectionProductTypes(next.sectionProductTypes);
    }
    const hProds = stableHash(next.rawProducts);
    if (hProds !== hashesRef.current.rawProducts) {
      hashesRef.current.rawProducts = hProds;
      setRawProducts(next.rawProducts);
    }
    const hTrend = stableHash(next.trendingProducts);
    if (hTrend !== hashesRef.current.trendingProducts) {
      hashesRef.current.trendingProducts = hTrend;
      setTrendingProducts(next.trendingProducts);
    }
  }, []);

  const loadPageData = useCallback(
    async (signal?: AbortSignal) => {
      try {
        if (sectionMode) {
          const [cats, types, prods, trending] = await Promise.all([
            fetchSectionCategories(sectionMode, signal),
            fetchSectionProductTypes(sectionMode, signal),
            fetchSectionProducts({ section: sectionMode, signal }),
            getTrendingProducts({ section: sectionMode, limit: 9, signal }),
          ]);
          if (signal?.aborted) return;
          applyCategorySnapshot({
            activeCategory: null,
            sectionCategories: cats.filter((c) => c.section === sectionMode && c.active !== false),
            categorySubFilters: [],
            sectionProductTypes: types,
            rawProducts: guardSectionProducts(prods, sectionMode),
            trendingProducts: guardSectionProducts(trending, sectionMode),
          });
          return;
        }

        if (!slug) {
          if (signal?.aborted) return;
          applyCategorySnapshot({
            activeCategory: null,
            sectionCategories: [],
            categorySubFilters: [],
            sectionProductTypes: [],
            rawProducts: [],
            trendingProducts: [],
          });
          return;
        }

        const cachedCat = getCachedCategoryBySlug(slug);
        if (cachedCat && cachedCat.active !== false && cachedCat.section) {
          const catSection = cachedCat.section;
          const [resolved, cats, subFilters, types, prods, trending] = await Promise.all([
            resolveCategoryBySlug(slug, signal),
            fetchSectionCategories(catSection, signal),
            fetchCategorySubFilters(cachedCat.id, signal),
            fetchSectionProductTypes(catSection, signal),
            fetchSectionProducts({ section: catSection, categoryId: cachedCat.id, signal }),
            getTrendingProducts({
              section: catSection,
              categoryId: cachedCat.id,
              limit: 9,
              signal,
            }),
          ]);
          if (signal?.aborted) return;
          if (!resolved || resolved.active === false || !resolved.section) {
            applyCategorySnapshot({
              activeCategory: null,
              sectionCategories: [],
              categorySubFilters: [],
              sectionProductTypes: [],
              rawProducts: [],
              trendingProducts: [],
            });
            return;
          }
          if (resolved.id === cachedCat.id && resolved.section === catSection) {
            applyCategorySnapshot({
              activeCategory: resolved,
              sectionCategories: cats.filter((c) => c.section === catSection && c.active !== false),
              categorySubFilters: subFilters.filter((sf) => sf.category_id === resolved.id),
              sectionProductTypes: types,
              rawProducts: guardSectionProducts(prods, catSection, resolved.id),
              trendingProducts: guardSectionProducts(trending, catSection, resolved.id),
            });
            return;
          }
        }

        const resolved = await resolveCategoryBySlug(slug, signal);
        if (signal?.aborted) return;
        if (!resolved || resolved.active === false || !resolved.section) {
          applyCategorySnapshot({
            activeCategory: null,
            sectionCategories: [],
            categorySubFilters: [],
            sectionProductTypes: [],
            rawProducts: [],
            trendingProducts: [],
          });
          return;
        }

        const catSection: SectionKey = resolved.section;
        const [cats, subFilters, types, prods, trending] = await Promise.all([
          fetchSectionCategories(catSection, signal),
          fetchCategorySubFilters(resolved.id, signal),
          fetchSectionProductTypes(catSection, signal),
          fetchSectionProducts({ section: catSection, categoryId: resolved.id, signal }),
          getTrendingProducts({ section: catSection, categoryId: resolved.id, limit: 9, signal }),
        ]);
        if (signal?.aborted) return;

        applyCategorySnapshot({
          activeCategory: resolved,
          sectionCategories: cats.filter((c) => c.section === catSection && c.active !== false),
          categorySubFilters: subFilters.filter((sf) => sf.category_id === resolved.id),
          sectionProductTypes: types,
          rawProducts: guardSectionProducts(prods, catSection, resolved.id),
          trendingProducts: guardSectionProducts(trending, catSection, resolved.id),
        });
      } catch (err) {
        if (isAbortError(err)) return;
        // Keep existing state on transient errors
      } finally {
        if (!signal?.aborted) {
          setPageLoading(false);
        }
      }
    },
    [sectionMode, slug, applyCategorySnapshot]
  );

  useEffect(() => {
    const controller = new AbortController();
    const routeKey = `${sectionMode || ''}:${slug || ''}`;
    if (lastRouteKeyRef.current !== routeKey) {
      lastRouteKeyRef.current = routeKey;
      const snap = readCachedCategoryPageSnapshot(sectionMode, slug);
      applyCategorySnapshot(snap);
      setPageLoading(!snap.hasWarmCache);
    }

    void loadPageData(controller.signal);
    const intervalId = window.setInterval(() => {
      void loadPageData();
    }, 300_000);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [sectionMode, slug, loadPageData, applyCategorySnapshot]);

  const targetSection: SectionKey | null = sectionMode || activeCategory?.section || null;
  const activeCategoryId = !sectionMode ? activeCategory?.id : undefined;

  useEffect(() => {
    if (!targetSection) return;
    return subscribeToSectionChanges({
      section: targetSection,
      categoryId: activeCategoryId,
      onUpdate: () => {
        void loadPageData();
      },
    });
  }, [targetSection, activeCategoryId, loadPageData]);

  // Accept ?sub= only if that sub_filter belongs to this category row
  const urlSubParam = searchParams.get('sub');
  useEffect(() => {
    if (sectionMode || !activeCategory) {
      setSelectedSubFilterId(null);
      return;
    }
    if (urlSubParam && categorySubFilters.some((sf) => sf.id === urlSubParam)) {
      setSelectedSubFilterId(urlSubParam);
    } else if (!urlSubParam) {
      setSelectedSubFilterId(null);
    } else {
      // Invalid ?sub= from another category/section -> ignore
      setSelectedSubFilterId(null);
    }
  }, [sectionMode, activeCategory, categorySubFilters, urlSubParam]);

  const visibleCategories = useMemo(() => {
    if (!targetSection) return [];
    const list = sectionCategories.filter(
      (c) => c.section === targetSection && c.active !== false
    );
    return [...list].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  }, [sectionCategories, targetSection]);

  const showProductSkeleton = useDelayedFlag(!bootSplashActive && pageLoading, 150);

  const visualSelectedCat = useMemo(() => {
    if (pendingSlug) {
      return visibleCategories.find((c) => c.slug === pendingSlug) || null;
    }
    if (sectionMode || !activeCategory) return null;
    return visibleCategories.find((c) => c.id === activeCategory.id) || null;
  }, [visibleCategories, pendingSlug, sectionMode, activeCategory]);

  const orderedCategories = useMemo(() => {
    if (!visualSelectedCat) return visibleCategories;
    return [visualSelectedCat, ...visibleCategories.filter((c) => c.id !== visualSelectedCat.id)];
  }, [visibleCategories, visualSelectedCat]);

  useEffect(() => {
    setSelectedSubFilterId(null);
    setSelectedTypeId(null);
    setVisibleCount(12);
    setPendingSlug(null);
    pendingSlugRef.current = null;
    committedRef.current = false;
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (navType === 'POP') {
      setIsPopSnap(true);
      const raf = window.requestAnimationFrame(() => setIsPopSnap(false));
      return () => window.cancelAnimationFrame(raf);
    }
    setIsPopSnap(false);
  }, [slug, sectionMode, navType]);

  useEffect(() => {
    return () => {
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = catScrollRef.current;
    if (!el) return;
    el.scrollTo({
      left: 0,
      behavior: prefersReducedMotion || navType === 'POP' ? 'auto' : 'smooth',
    });
  }, [activeCategory?.id, pendingSlug, sectionMode, prefersReducedMotion, navType]);

  useEffect(() => {
    const el = catScrollRef.current;
    if (!el) return;
    const checkOverflow = () => {
      setCanScrollCats(el.scrollWidth > el.clientWidth + 2);
    };
    checkOverflow();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(checkOverflow) : null;
    observer?.observe(el);
    window.addEventListener('resize', checkOverflow);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', checkOverflow);
    };
  }, [visibleCategories.length, activeCategory?.id, sectionMode]);

  const sectionTypes = useMemo(() => {
    if (sectionMode !== 'mugs' && sectionMode !== 'poster') return [];
    return getOrderedSectionTypes(sectionProductTypes, sectionMode);
  }, [sectionProductTypes, sectionMode]);

  const hideNoImage = shouldHideProductsWithoutImage(settings);

  const filteredProducts = useMemo(() => {
    if (!targetSection) return [];
    const guarded = guardSectionProducts(
      rawProducts,
      targetSection,
      !sectionMode ? activeCategory?.id : undefined
    );
    return guarded.filter((p) => {
      if (hideNoImage && !productHasImage(p)) return false;
      if (selectedSubFilterId && p.sub_filter_id !== selectedSubFilterId) return false;
      if (selectedTypeId && !productMatchesTypeFilter(p, selectedTypeId)) return false;
      return true;
    });
  }, [rawProducts, targetSection, sectionMode, activeCategory?.id, selectedSubFilterId, selectedTypeId, hideNoImage]);

  const guardedTrendingProducts = useMemo(() => {
    if (!targetSection) return [];
    const list = guardSectionProducts(
      trendingProducts,
      targetSection,
      !sectionMode ? activeCategory?.id : undefined
    );
    return hideNoImage ? list.filter((p) => productHasImage(p)) : list;
  }, [trendingProducts, targetSection, sectionMode, activeCategory?.id, hideNoImage]);

  const sectionHeading = sectionMode
    ? sectionMode === 'poster'
      ? 'POSTER'
      : sectionMode === 'puzzle'
      ? 'INFINITE PUZZEL'
      : 'Categories'
    : settings.interface_texts?.categories_title || 'Categories';

  useCategorySeo({
    category: sectionMode ? null : activeCategory,
    fallbackTitle: sectionHeading,
    products: filteredProducts,
    storeName: settings.store_name,
    fallbackImage: settings.logo_url,
  });

  const commitCategoryNav = (targetSlug: string, lowMotion = false) => {
    if (committedRef.current) return;
    committedRef.current = true;
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    navigate(`/category/${targetSlug}`, {
      state: lowMotion ? { lowMotionFade: true } : { fromCategoryTap: true },
    });
  };

  const handleSelectCategory = (catSlug: string) => {
    if (pendingSlugRef.current) return;
    if (!sectionMode && activeCategory?.slug === catSlug) return;

    pendingSlugRef.current = catSlug;
    committedRef.current = false;

    if (skipSlide) {
      commitCategoryNav(catSlug, true);
      return;
    }

    setPendingSlug(catSlug);
    catScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
    safetyTimerRef.current = window.setTimeout(() => {
      commitCategoryNav(catSlug, false);
    }, 240);
  };

  const handleSelectSubFilter = (subId: string | null) => {
    setSelectedSubFilterId(subId);
    setVisibleCount(12);
    if (subId) {
      setSearchParams({ sub: subId }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const isPopNav = (navType === 'POP' || isPopSnap) && !pendingSlug;

  if (!sectionMode && !pageLoading && !activeCategory) {
    return (
      <PageShell>
        <div dir="rtl" className="mt-4 rounded-[24px] bg-white p-10 text-center shadow-sm">
          <p className="font-arabic text-lg text-slate-700">الصنف غير موجود</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-4 rounded-full bg-[#00AEEF] px-6 py-2 font-arabic text-sm text-white cursor-pointer"
          >
            العودة للمتجر
          </button>
        </div>
        <BottomFooterBar />
        <BottomSectionCards />
      </PageShell>
    );
  }

  return (
    <PageShell>
      {/* Full-Bleed Hero Banner / Slider only on section pages (Poster / Puzzle), not individual category pages */}
      {sectionMode && <HeroBanner section={sectionMode} />}

      {/* Categories Title + Bar (hidden if section has no active categories) */}
      {(sectionMode || visibleCategories.length > 0) && (
        <section aria-label="Category browser" className={sectionMode ? 'mt-4' : 'mt-1'}>
          <h1 className="text-outline-blue text-[26px] sm:text-3xl leading-none mb-1.5">
            {sectionHeading}
          </h1>

          {visibleCategories.length > 0 && (
            <div
              className={`relative w-full rounded-[22px] sm:rounded-[28px] px-2.5 py-2.5 sm:px-5 sm:py-3.5 backdrop-blur-sm min-h-[76px] sm:min-h-[108px] ${
                pendingSlug ? 'pointer-events-none' : ''
              }`}
              style={{ backgroundColor: 'var(--color-pill-dark)' }}
            >
              <div
                ref={catScrollRef}
                className={`flex items-center justify-between lg:justify-around gap-1.5 sm:gap-4 overflow-x-auto no-scrollbar ${
                  canScrollCats ? 'pr-5' : ''
                }`}
              >
                {orderedCategories.map((cat) => {
                  const isActive = visualSelectedCat?.id === cat.id;
                  return (
                    <m.button
                      key={cat.id}
                      type="button"
                      whileHover={
                        prefersReducedMotion || pendingSlug ? undefined : { scale: 1.06 }
                      }
                      whileTap={
                        prefersReducedMotion || pendingSlug ? undefined : { scale: 0.94 }
                      }
                      onMouseEnter={() =>
                        targetSection && prefetchCategorySlug(cat.slug, targetSection, cat.id)
                      }
                      onTouchStart={() =>
                        targetSection && prefetchCategorySlug(cat.slug, targetSection, cat.id)
                      }
                      onClick={() => handleSelectCategory(cat.slug)}
                      className="shrink-0 flex flex-col items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded-2xl"
                    >
                      <div
                        className={`h-[44px] sm:h-[66px] lg:h-[74px] rounded-full border-[2.5px] border-white overflow-hidden flex items-center justify-center shadow-sm transition-[width] duration-200 ${
                          isActive
                            ? 'w-[80px] sm:w-[126px] lg:w-[140px]'
                            : 'w-[44px] sm:w-[66px] lg:w-[74px]'
                        }`}
                        style={{ backgroundColor: 'var(--color-blue-primary)' }}
                      >
                        {cat.image_url ? (
                          <img
                            src={optimizeStorageUrl(cat.image_url, { width: 300, quality: 75 })}
                            alt={cat.name}
                            width={74}
                            height={74}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="font-latin text-xs sm:text-sm text-white/90">
                            {isActive ? cat.name : cat.name.slice(0, 2)}
                          </span>
                        )}
                      </div>
                      <span className="mt-1 font-latin text-[10px] sm:text-xs lg:text-[13px] text-white uppercase tracking-wide whitespace-nowrap">
                        {cat.name}
                      </span>
                    </m.button>
                  );
                })}
              </div>

              {canScrollCats && (
                <button
                  type="button"
                  aria-label="Scroll categories"
                  onClick={() => catScrollRef.current?.scrollBy({ left: 140, behavior: 'smooth' })}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-black/80 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {sectionMode && (sectionMode === 'poster' || sectionMode === 'mugs') && sectionTypes.length > 0 && (
        <ProductTypesRow
          title={settings.interface_texts?.products_title || 'Products'}
          types={sectionTypes}
          selectedTypeId={selectedTypeId}
          onSelectType={(typeId) => {
            setSelectedTypeId(typeId);
            setVisibleCount(12);
          }}
        />
      )}

      {sectionMode && <PromoStrip section={sectionMode} />}

      <m.div
        animate={{ opacity: pendingSlug ? 0.4 : 1 }}
        transition={{ duration: 0.14 }}
      >
        <AnimatePresence mode="popLayout" initial={!isPopNav}>
          <m.div
            key={sectionMode ? `section-${sectionMode}` : `cat-${slug || activeCategory?.id || 'default'}`}
            initial={isPopNav ? false : { opacity: 0 }}
            animate={{
              opacity: 1,
              transition: {
                duration: isPopNav ? 0 : 0.14,
                ease: 'easeOut',
              },
            }}
            exit={
              isPopNav
                ? { opacity: 1, transition: { duration: 0 } }
                : { opacity: 0, transition: { duration: 0.1 } }
            }
          >

        {/* Sub-filters white pills row */}
        {!sectionMode && categorySubFilters.length > 0 && (
          <div className="relative mt-2.5 flex items-center">
            <div
              ref={subFilterScrollRef}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pr-8 py-0.5 w-full"
            >
              <button
                type="button"
                onClick={() => handleSelectSubFilter(null)}
                className={`shrink-0 rounded-full px-4 py-1.5 font-latin text-[11px] sm:text-xs uppercase whitespace-nowrap shadow-xs transition-colors cursor-pointer ${
                  selectedSubFilterId === null
                    ? 'bg-[#00AEEF] text-white border border-white'
                    : 'bg-white text-[#00A3E0] hover:bg-white/90'
                }`}
              >
                ALL
              </button>
              {categorySubFilters.map((sf) => {
                const active = selectedSubFilterId === sf.id;
                return (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => handleSelectSubFilter(active ? null : sf.id)}
                    className={`shrink-0 rounded-full px-4 py-1.5 font-latin text-[11px] sm:text-xs uppercase whitespace-nowrap shadow-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#00AEEF] text-white border border-white'
                        : 'bg-white text-[#00A3E0] hover:bg-white/90'
                    }`}
                  >
                    {sf.name}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-label="Scroll filters"
              onClick={() =>
                subFilterScrollRef.current?.scrollBy({ left: 160, behavior: 'smooth' })
              }
              className="absolute right-0 flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-slate-800 shadow-xs cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Filtered Product Grid (3x4 on mobile, 5 cols on desktop) */}
      <section aria-label="Category products" className="mt-3.5">
        {pageLoading ? (
          showProductSkeleton ? (
            <ProductGridSkeleton count={6} />
          ) : (
            <div className="min-h-[320px]" aria-hidden="true" />
          )
        ) : filteredProducts.length === 0 && targetSection !== 'puzzle' ? (
          <div className="rounded-2xl bg-white/85 p-8 text-center">
            <p className="font-arabic text-base text-slate-600">
              لا توجد منتجات في هذا الصنف حالياً
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
            {targetSection === 'puzzle' && (
              <Suspense fallback={null}>
                <CustomHexAddCard
                  onSelectFiles={(files) => setCropQueue(files)}
                  onValidationError={showHexError}
                  existingCount={customHexItems.length}
                  onOpenExisting={() => setCustomHexModalOpen(true)}
                  index={0}
                />
              </Suspense>
            )}
            {filteredProducts.slice(0, visibleCount).map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                productTypes={sectionProductTypes}
                index={targetSection === 'puzzle' ? index + 1 : index}
              />
            ))}
          </div>
        )}

        {!pageLoading && targetSection === 'puzzle' && filteredProducts.length === 0 && (
          <div className="mt-3 rounded-2xl bg-white/85 p-6 text-center">
            <p className="font-arabic text-sm sm:text-base text-slate-600">
              لا توجد منتجات في هذا الصنف حالياً
            </p>
          </div>
        )}

        <LoadMorePill
          visible={!pageLoading && visibleCount < filteredProducts.length}
          onClick={() => setVisibleCount((c) => c + 12)}
        />
      </section>

      {/* TRENDING section (hidden when RPC returns empty) */}
      {guardedTrendingProducts.length > 0 && (
        <section aria-label="Trending products" className="mt-6">
          <h2
            className="font-latin text-2xl sm:text-3xl uppercase tracking-tight mb-2"
            style={{ color: 'var(--color-red-accent)' }}
          >
            {settings.interface_texts?.trending_title || 'TRENDING'}
          </h2>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
            {guardedTrendingProducts.slice(0, trendingVisible).map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                productTypes={sectionProductTypes}
                index={index}
              />
            ))}
          </div>

          <LoadMorePill
            visible={trendingVisible < guardedTrendingProducts.length}
            onClick={() => setTrendingVisible((c) => c + 10)}
          />
        </section>
      )}

      <BottomFooterBar />
      {targetSection && <BottomSectionCards currentSection={targetSection} />}
          </m.div>
        </AnimatePresence>
      </m.div>

      {targetSection === 'puzzle' && cropQueue.length > 0 && (
        <Suspense fallback={null}>
          <CropModal
            files={cropQueue}
            onCompleteCell={handleCropComplete}
            onCloseAll={() => setCropQueue([])}
          />
        </Suspense>
      )}

      {targetSection === 'puzzle' && customHexModalOpen && cropQueue.length === 0 && (
        <Suspense fallback={null}>
          <CustomHexWhatsAppModal
            open={customHexModalOpen && cropQueue.length === 0}
            items={customHexItems}
            onAddMoreFiles={(files) => setCropQueue(files)}
            onRemoveItem={(itemId) =>
              setCustomHexItems((prev) => prev.filter((item) => item.id !== itemId))
            }
            onValidationError={showHexError}
            onClose={() => setCustomHexModalOpen(false)}
          />
        </Suspense>
      )}

      {customHexError && (
        <div
          dir="rtl"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-red-50 border border-red-300 px-4 py-2 shadow-lg text-xs font-arabic text-red-700"
        >
          <AlertCircle className="h-4 w-4 text-[#E03A3E] shrink-0" />
          <span>{customHexError}</span>
        </div>
      )}
    </PageShell>
  );
}
