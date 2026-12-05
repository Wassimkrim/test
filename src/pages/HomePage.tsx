import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useNavigationType } from 'react-router-dom';
import { m } from 'motion/react';
import PageShell from '../components/PageShell';
import ProductCard from '../components/ProductCard';
import BottomSectionCards from '../components/BottomSectionCards';
import BottomFooterBar from '../components/BottomFooterBar';
import LoadMorePill from '../components/LoadMorePill';
import ProductGridSkeleton from '../components/ProductSkeleton';
import HeroBanner from '../components/HeroBanner';
import PromoStrip from '../components/PromoStrip';
import { useStore } from '../context/StoreContext';
import {
  fetchSectionCategories,
  fetchSectionProducts,
  fetchSectionProductTypes,
  getCachedSectionCategories,
  getCachedSectionProductTypes,
  getCachedTrendingProducts,
  getTrendingProducts,
  guardSectionProducts,
  subscribeToSectionChanges,
} from '../services/products';
import { hasCachedData, isAbortError, stableHash } from '../lib/cache';
import { getCanonicalUrl, resolveAbsoluteUrl, usePageSeo } from '../lib/seo';
import { productMatchesTypeFilter } from '../lib/variants';
import { useAppReducedMotion, useSkipCategorySlide } from '../lib/motion';
import { optimizeStorageUrl, productHasImage, shouldHideProductsWithoutImage } from '../lib/media';
import { prefetchCategorySlug } from '../lib/prefetch';
import { useDelayedFlag } from '../lib/useDelayedFlag';
import type { Category, Product, ProductType } from '../types/store';

const PAGE_SECTION = 'mugs' as const;

export default function HomePage() {
  const { settings, bootSplashActive } = useStore();
  const navigate = useNavigate();
  const navType = useNavigationType();
  const prefersReducedMotion = useAppReducedMotion();
  const skipSlide = useSkipCategorySlide();

  const trendingLimit = settings.trending_config?.limit || 15;

  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(15);

  const [mugsCategories, setMugsCategories] = useState<Category[]>(
    () => getCachedSectionCategories(PAGE_SECTION) || []
  );
  const [mugsProductTypes, setMugsProductTypes] = useState<ProductType[]>(
    () => getCachedSectionProductTypes(PAGE_SECTION)
  );
  const [trendingProducts, setTrendingProducts] = useState<Product[]>(
    () =>
      guardSectionProducts(
        getCachedTrendingProducts({ section: PAGE_SECTION, limit: trendingLimit }) || [],
        PAGE_SECTION
      )
  );
  const [typeProducts, setTypeProducts] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(
    () => !hasCachedData(`categories:${PAGE_SECTION}`)
  );
  const [trendingLoading, setTrendingLoading] = useState(
    () => getCachedTrendingProducts({ section: PAGE_SECTION, limit: trendingLimit }) === null
  );

  const catsHashRef = useRef(stableHash(mugsCategories));
  const typesHashRef = useRef(stableHash(mugsProductTypes));
  const trendingHashRef = useRef(stableHash(trendingProducts));
  const typeProductsHashRef = useRef('');

  const [pendingCategory, setPendingCategory] = useState<Category | null>(null);
  const productsSectionRef = useRef<HTMLElement | null>(null);
  const catBarScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingTargetRef = useRef<string | null>(null);
  const committedRef = useRef(false);
  const safetyTimerRef = useRef<number | null>(null);

  const loadSectionData = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [cats, types, trending] = await Promise.all([
          fetchSectionCategories(PAGE_SECTION, signal),
          fetchSectionProductTypes(PAGE_SECTION, signal),
          getTrendingProducts({ section: PAGE_SECTION, limit: trendingLimit, signal }),
        ]);
        if (signal?.aborted) return;

        const nextCatsHash = stableHash(cats);
        if (nextCatsHash !== catsHashRef.current) {
          catsHashRef.current = nextCatsHash;
          setMugsCategories(cats);
        }

        const nextTypesHash = stableHash(types);
        if (nextTypesHash !== typesHashRef.current) {
          typesHashRef.current = nextTypesHash;
          setMugsProductTypes(types);
        }

        const guardedTrending = guardSectionProducts(trending, PAGE_SECTION);
        const nextTrendingHash = stableHash(guardedTrending);
        if (nextTrendingHash !== trendingHashRef.current) {
          trendingHashRef.current = nextTrendingHash;
          setTrendingProducts(guardedTrending);
        }
      } catch (err) {
        if (isAbortError(err)) return;
        // Keep existing state on transient error
      } finally {
        if (!signal?.aborted) {
          setCatalogLoading(false);
          setTrendingLoading(false);
        }
      }
    },
    [trendingLimit]
  );

  const showTrendingSkeleton = useDelayedFlag(
    !bootSplashActive && (catalogLoading || trendingLoading),
    150
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSectionData(controller.signal);
    const intervalId = window.setInterval(() => {
      void loadSectionData();
    }, 300_000);
    const unsubscribe = subscribeToSectionChanges({
      section: PAGE_SECTION,
      onUpdate: () => {
        void loadSectionData();
      },
    });
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
      unsubscribe();
    };
  }, [loadSectionData]);

  useEffect(() => {
    if (!selectedTypeId) {
      typeProductsHashRef.current = '';
      setTypeProducts([]);
      return;
    }
    const controller = new AbortController();
    fetchSectionProducts({
      section: PAGE_SECTION,
      productTypeId: selectedTypeId,
      signal: controller.signal,
    })
      .then((rows) => {
        if (controller.signal.aborted) return;
        const guarded = guardSectionProducts(rows, PAGE_SECTION);
        const nextHash = stableHash(guarded);
        if (nextHash !== typeProductsHashRef.current) {
          typeProductsHashRef.current = nextHash;
          setTypeProducts(guarded);
        }
      })
      .catch((err) => {
        if (!isAbortError(err)) {
          // Ignore transient error
        }
      });
    return () => {
      controller.abort();
    };
  }, [selectedTypeId]);

  useEffect(() => {
    if (navType === 'POP') {
      setPendingCategory(null);
      pendingTargetRef.current = null;
      committedRef.current = false;
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    }
  }, [navType]);

  useEffect(() => {
    return () => {
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
      }
    };
  }, []);

  const commitCategoryNav = (cat: Category, lowMotion = false) => {
    if (committedRef.current) return;
    committedRef.current = true;
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    navigate(`/category/${cat.slug}`, {
      state: lowMotion ? { lowMotionFade: true } : { fromCategoryTap: true },
    });
  };

  const handleTapCategory = (cat: Category) => {
    if (pendingTargetRef.current) return;
    pendingTargetRef.current = cat.id;
    committedRef.current = false;

    if (skipSlide) {
      commitCategoryNav(cat, true);
      return;
    }

    setPendingCategory(cat);
    catBarScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
    safetyTimerRef.current = window.setTimeout(() => {
      commitCategoryNav(cat, false);
    }, 260);
  };

  const handleSelectProductType = (typeId: string) => {
    setSelectedTypeId(typeId);
    setVisibleCount(15);
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        productsSectionRef.current?.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }, 60);
    });
  };

  const orderedMugsCategories = useMemo(() => {
    if (!pendingCategory) return mugsCategories;
    const match = mugsCategories.find((c) => c.id === pendingCategory.id);
    if (!match) return mugsCategories;
    return [match, ...mugsCategories.filter((c) => c.id !== match.id)];
  }, [mugsCategories, pendingCategory]);

  const hideNoImage = shouldHideProductsWithoutImage(settings);

  const trendingOrFilteredProducts = useMemo(() => {
    const baseList = selectedTypeId
      ? typeProducts.length > 0
        ? typeProducts
        : trendingProducts.filter(
            (p) => p.section === PAGE_SECTION && productMatchesTypeFilter(p, selectedTypeId)
          )
      : trendingProducts;

    return hideNoImage ? baseList.filter((p) => productHasImage(p)) : baseList;
  }, [trendingProducts, typeProducts, selectedTypeId, hideNoImage]);

  const visibleProducts = trendingOrFilteredProducts.slice(0, visibleCount);
  const hasMore = visibleCount < trendingOrFilteredProducts.length;

  const storeName = settings.store_name || 'MUGIWARA STORE';
  const mugsSeoDescription = `Explore printed mugs, magic mugs, and 2-phase magic mugs across multiple collections at ${storeName}. Delivery to 58 Algerian wilayas.`;
  usePageSeo({
    title: `Mugs & Magic Mugs | ${storeName}`,
    description: mugsSeoDescription,
    image: visibleProducts[0]?.images?.[0] || settings.logo_url,
    imageAlt: `Mugs Collection - ${storeName}`,
    type: 'website',
    siteName: storeName,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `Mugs Collection | ${storeName}`,
      description: mugsSeoDescription,
      url: getCanonicalUrl(),
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: visibleProducts.slice(0, 10).map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: resolveAbsoluteUrl(`/product/${item.id}`),
          name: item.name,
        })),
      },
    },
  });

  return (
    <PageShell>
      {/* Full-Bleed Hero Banner / Slider + Green "للطلبات الخاصة" Button */}
      <HeroBanner section="mugs" />

      {/* Categories Title + Translucent Bar (hidden if mugs has no active categories) */}
      {mugsCategories.length > 0 && (
        <section aria-label="Categories" className="mt-4">
          <h2 className="text-outline-blue text-[26px] sm:text-3xl leading-none mb-1.5">
            {settings.interface_texts?.categories_title || 'Categories'}
          </h2>

          <div
            className={`w-full rounded-[22px] sm:rounded-[28px] px-2.5 py-2.5 sm:px-5 sm:py-3.5 backdrop-blur-sm min-h-[82px] sm:min-h-[108px] ${
              pendingCategory ? 'pointer-events-none' : ''
            }`}
            style={{ backgroundColor: 'var(--color-pill-dark)' }}
          >
            <div
              ref={catBarScrollRef}
              className="flex items-center justify-between lg:justify-around gap-2.5 sm:gap-4 overflow-x-auto no-scrollbar"
            >
              {orderedMugsCategories.map((cat) => {
                const isPending = pendingCategory?.id === cat.id;
                return (
                  <m.button
                    key={cat.id}
                    type="button"
                    whileHover={
                      prefersReducedMotion || pendingCategory ? undefined : { scale: 1.07 }
                    }
                    whileTap={
                      prefersReducedMotion || pendingCategory ? undefined : { scale: 0.94 }
                    }
                    onMouseEnter={() => prefetchCategorySlug(cat.slug, PAGE_SECTION, cat.id)}
                    onTouchStart={() => prefetchCategorySlug(cat.slug, PAGE_SECTION, cat.id)}
                    onClick={() => handleTapCategory(cat)}
                    className="shrink-0 flex flex-col items-center group focus-visible:outline-2 focus-visible:outline-white rounded-xl p-0.5 cursor-pointer"
                  >
                    <div
                      className={`h-[50px] sm:h-[66px] lg:h-[74px] rounded-full border-[2.5px] border-white overflow-hidden flex items-center justify-center shadow-sm transition-[width] duration-200 ${
                        isPending
                          ? 'w-[80px] sm:w-[126px] lg:w-[140px]'
                          : 'w-[50px] sm:w-[66px] lg:w-[74px]'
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
                        <span className="font-latin text-xs sm:text-sm text-white/85">
                          {isPending ? cat.name : cat.name.slice(0, 2)}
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
          </div>
        </section>
      )}

      <div
        className={`transition-opacity duration-150 ${
          pendingCategory ? 'opacity-40' : 'opacity-100'
        }`}
      >
        {/* Products Title + Mugs Product Type Cards */}
        {mugsProductTypes.length > 0 && (
          <section aria-label="Product types" className="mt-4">
            <div className="flex items-center justify-between mb-1.5">
              <h2 className="text-outline-blue text-[26px] sm:text-3xl leading-none">
                {settings.interface_texts?.products_title || 'Products'}
              </h2>
              {selectedTypeId && (
                <button
                  type="button"
                  onClick={() => setSelectedTypeId(null)}
                  className="font-arabic text-xs text-white bg-[#006EA0]/60 px-3 py-1 rounded-full hover:bg-[#006EA0] cursor-pointer"
                >
                  عرض الكل
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:gap-6">
              {mugsProductTypes.map((pt) => {
                const isSelected = selectedTypeId === pt.id;
                return (
                  <m.button
                    key={pt.id}
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    onClick={() => handleSelectProductType(pt.id)}
                    className={`text-left rounded-[16px] sm:rounded-[20px] bg-white p-1.5 sm:p-2.5 lg:p-3.5 border-2 transition-all shadow-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00AEEF] ${
                      isSelected
                        ? 'border-[#00AEEF] ring-2 ring-[#00AEEF]/30'
                        : 'border-white hover:border-[#8ED8F8]'
                    }`}
                  >
                    <div className="aspect-square lg:aspect-[5/4] w-full overflow-hidden rounded-[11px] sm:rounded-[14px] bg-black">
                      {pt.image_url ? (
                        <img
                          src={optimizeStorageUrl(pt.image_url, { width: 400, quality: 78 })}
                          alt={pt.name}
                          width={400}
                          height={400}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full bg-black" aria-hidden="true" />
                      )}
                    </div>
                    <p className="mt-1.5 lg:mt-2 px-0.5 font-latin text-[9.5px] sm:text-xs lg:text-sm text-black uppercase leading-tight truncate">
                      {pt.name}
                    </p>
                  </m.button>
                );
              })}
            </div>
          </section>
        )}

        {/* Promo Strip (hidden if no active mugs promo) */}
        <PromoStrip section="mugs" />

        {/* TRENDING Title + 2-col (mobile) / 5-col (desktop) Product Grid */}
        {((!bootSplashActive && (catalogLoading || trendingLoading)) || Boolean(selectedTypeId) || trendingProducts.length > 0 || trendingOrFilteredProducts.length > 0) && (
          <section
            ref={productsSectionRef}
            aria-label="Trending products"
            className="mt-4 scroll-mt-20"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2
                className="font-latin text-2xl sm:text-3xl uppercase tracking-tight"
                style={{ color: 'var(--color-red-accent)' }}
              >
                {selectedTypeId
                  ? mugsProductTypes.find((p) => p.id === selectedTypeId)?.name || 'PRODUCTS'
                  : settings.interface_texts?.trending_title || 'TRENDING'}
              </h2>
              {selectedTypeId && (
                <button
                  type="button"
                  onClick={() => setSelectedTypeId(null)}
                  className="font-arabic text-xs text-white bg-[#006EA0]/70 px-3 py-1 rounded-full hover:bg-[#006EA0] cursor-pointer"
                >
                  عرض الكل
                </button>
              )}
            </div>

            {catalogLoading || trendingLoading ? (
              showTrendingSkeleton ? <ProductGridSkeleton count={6} /> : <div className="min-h-[320px]" />
            ) : visibleProducts.length === 0 ? (
              <div dir="rtl" className="rounded-2xl bg-white/90 p-6 text-center shadow-xs">
                <p className="font-arabic text-sm sm:text-base text-slate-600">
                  {selectedTypeId
                    ? 'لا توجد منتجات في هذا النوع حالياً'
                    : 'لا توجد منتجات متوفرة حالياً'}
                </p>
                {selectedTypeId && (
                  <button
                    type="button"
                    onClick={() => setSelectedTypeId(null)}
                    className="mt-3 rounded-full bg-[#00AEEF] px-5 py-1.5 font-arabic text-xs sm:text-sm text-white hover:brightness-105 cursor-pointer"
                  >
                    عرض جميع المنتجات
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5 lg:gap-4">
                {visibleProducts.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    productTypes={mugsProductTypes}
                    index={index}
                  />
                ))}
              </div>
            )}

            <LoadMorePill
              visible={hasMore}
              onClick={() => setVisibleCount((c) => c + 15)}
            />
          </section>
        )}

        {/* Bottom Translucent Bar */}
        <BottomFooterBar />

        {/* 3 Bottom Section Cards (excludes mugs) */}
        <BottomSectionCards currentSection="mugs" />
      </div>
    </PageShell>
  );
}
