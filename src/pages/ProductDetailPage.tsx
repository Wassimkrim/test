import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { X, ZoomIn } from 'lucide-react';
import PageShell from '../components/PageShell';
import ProductCard, { computeDiscountPercent } from '../components/ProductCard';
import ProductVariantSelectors from '../components/ProductVariantSelectors';
import HexImage from '../components/puzzle/HexImage';
import BottomSectionCards from '../components/BottomSectionCards';
import BottomFooterBar from '../components/BottomFooterBar';
import LoadMorePill from '../components/LoadMorePill';
import ProductGridSkeleton from '../components/ProductSkeleton';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import {
  fetchMayYouLikeProducts,
  fetchSectionProductTypes,
  getCachedProductById,
  getCachedSectionProducts,
  getCachedSectionProductTypes,
  getProductById,
  guardSectionProducts,
  subscribeToSectionChanges,
  trackProductEvent,
} from '../services/products';
import { isAbortError, stableHash } from '../lib/cache';
import { optimizeStorageUrl, productHasImage, shouldHideProductsWithoutImage } from '../lib/media';
import { SafeRichText } from '../utils/safeRichText';
import { useProductSeo } from '../lib/seo';
import { useAppReducedMotion } from '../lib/motion';
import { useDelayedFlag } from '../lib/useDelayedFlag';
import {
  getAvailableProductSizes,
  getOptionImages,
  getOptionPrimaryImage,
  getProductSizeOptions,
  getProductTypeOptions,
} from '../lib/variants';
import type { Product, ProductType } from '../types/store';

type GallerySource = 'type' | 'size' | 'product';

const HEXAGON_CLIP_PATH =
  'polygon(50% 2%, 93.3% 26%, 93.3% 74%, 50% 98%, 6.7% 74%, 6.7% 26%)';

function readCachedProductSnapshot(id?: string): {
  product: Product | null;
  sectionProductTypes: ProductType[];
  relatedProducts: Product[];
  hasWarmCache: boolean;
} {
  if (!id) {
    return { product: null, sectionProductTypes: [], relatedProducts: [], hasWarmCache: false };
  }
  const found = getCachedProductById(id);
  if (!found || found.active === false) {
    return { product: null, sectionProductTypes: [], relatedProducts: [], hasWarmCache: false };
  }
  const types = getCachedSectionProductTypes(found.section);
  const secProds = getCachedSectionProducts(found.section) || [];
  const eligible = guardSectionProducts(secProds, found.section).filter((p) => p.id !== found.id);
  const sameCategory = eligible.filter((p) => p.category_id === found.category_id);
  const related =
    sameCategory.length >= 9
      ? sameCategory
      : [...sameCategory, ...eligible.filter((p) => p.category_id !== found.category_id).slice(0, Math.max(0, 9 - sameCategory.length))];
  return {
    product: found,
    sectionProductTypes: types,
    relatedProducts: related,
    hasWarmCache: true,
  };
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { settings, bootSplashActive, openSingleProductOrder, cartIconRef } = useStore();
  const { addToCart } = useCart();
  const prefersReducedMotion = useAppReducedMotion();

  const initialSnapRef = React.useRef<ReturnType<typeof readCachedProductSnapshot> | null>(null);
  if (initialSnapRef.current === null) {
    initialSnapRef.current = readCachedProductSnapshot(id);
  }

  const [product, setProduct] = useState<Product | null>(initialSnapRef.current.product);
  const [loadingProduct, setLoadingProduct] = useState(!initialSnapRef.current.hasWarmCache);
  const [sectionProductTypes, setSectionProductTypes] = useState<ProductType[]>(
    initialSnapRef.current.sectionProductTypes
  );
  const [relatedProducts, setRelatedProducts] = useState<Product[]>(
    initialSnapRef.current.relatedProducts
  );

  const hashesRef = React.useRef({
    product: stableHash(initialSnapRef.current.product),
    types: stableHash(initialSnapRef.current.sectionProductTypes),
    related: stableHash(initialSnapRef.current.relatedProducts),
  });
  const lastRouteIdRef = React.useRef<string | undefined>(id);

  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [activeGallerySource, setActiveGallerySource] = useState<GallerySource>('product');
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
  const [selectedSizeName, setSelectedSizeName] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [relatedLimit, setRelatedLimit] = useState(10);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const lastInitProductIdRef = React.useRef<string | null>(null);
  const showProductSkeleton = useDelayedFlag(!bootSplashActive && loadingProduct, 150);

  const applyProductSnapshot = useCallback(
    (next: { product: Product | null; types: ProductType[]; related: Product[] }) => {
      const hProd = stableHash(next.product);
      if (hProd !== hashesRef.current.product) {
        hashesRef.current.product = hProd;
        setProduct(next.product);
      }
      const hTypes = stableHash(next.types);
      if (hTypes !== hashesRef.current.types) {
        hashesRef.current.types = hTypes;
        setSectionProductTypes(next.types);
      }
      const hRel = stableHash(next.related);
      if (hRel !== hashesRef.current.related) {
        hashesRef.current.related = hRel;
        setRelatedProducts(next.related);
      }
    },
    []
  );

  const loadProductData = useCallback(
    async (signal?: AbortSignal) => {
      if (!id) {
        if (!signal?.aborted) {
          applyProductSnapshot({ product: null, types: [], related: [] });
          setLoadingProduct(false);
        }
        return;
      }

      try {
        const cached = getCachedProductById(id);
        if (cached && cached.active !== false) {
          const [found, types, related] = await Promise.all([
            getProductById(id, signal),
            fetchSectionProductTypes(cached.section, signal),
            fetchMayYouLikeProducts({
              section: cached.section,
              categoryId: cached.category_id,
              excludeProductId: cached.id,
              limit: 9,
              signal,
            }),
          ]);
          if (signal?.aborted) return;
          if (!found || found.active === false) {
            applyProductSnapshot({ product: null, types: [], related: [] });
            return;
          }
          if (found.section === cached.section && found.category_id === cached.category_id) {
            applyProductSnapshot({
              product: found,
              types,
              related: guardSectionProducts(related, found.section),
            });
            return;
          }
          const [nextTypes, nextRelated] = await Promise.all([
            fetchSectionProductTypes(found.section, signal),
            fetchMayYouLikeProducts({
              section: found.section,
              categoryId: found.category_id,
              excludeProductId: found.id,
              limit: 9,
              signal,
            }),
          ]);
          if (signal?.aborted) return;
          applyProductSnapshot({
            product: found,
            types: nextTypes,
            related: guardSectionProducts(nextRelated, found.section),
          });
          return;
        }

        const found = await getProductById(id, signal);
        if (signal?.aborted) return;
        if (!found || found.active === false) {
          applyProductSnapshot({ product: null, types: [], related: [] });
          return;
        }

        const [types, related] = await Promise.all([
          fetchSectionProductTypes(found.section, signal),
          fetchMayYouLikeProducts({
            section: found.section,
            categoryId: found.category_id,
            excludeProductId: found.id,
            limit: 9,
            signal,
          }),
        ]);
        if (signal?.aborted) return;

        applyProductSnapshot({
          product: found,
          types,
          related: guardSectionProducts(related, found.section),
        });
      } catch (err) {
        if (isAbortError(err)) return;
        // Keep current state on transient errors
      } finally {
        if (!signal?.aborted) {
          setLoadingProduct(false);
        }
      }
    },
    [id, applyProductSnapshot]
  );

  useEffect(() => {
    const controller = new AbortController();
    if (lastRouteIdRef.current !== id) {
      lastRouteIdRef.current = id;
      lastInitProductIdRef.current = null;
      const snap = readCachedProductSnapshot(id);
      applyProductSnapshot({
        product: snap.product,
        types: snap.sectionProductTypes,
        related: snap.relatedProducts,
      });
      setLoadingProduct(!snap.hasWarmCache);
      setRelatedLimit(10);
    }
    void loadProductData(controller.signal);
    return () => {
      controller.abort();
    };
  }, [id, loadProductData, applyProductSnapshot]);

  useEffect(() => {
    if (!product?.section) return;
    return subscribeToSectionChanges({
      section: product.section,
      categoryId: product.category_id,
      onUpdate: () => {
        void loadProductData();
      },
    });
  }, [product?.section, product?.category_id, loadProductData]);

  const typeOptions = useMemo(
    () => getProductTypeOptions(product, sectionProductTypes),
    [product, sectionProductTypes]
  );

  const availableTypeOptions = useMemo(
    () => typeOptions.filter((o) => o.available),
    [typeOptions]
  );

  const sizeOptions = useMemo(() => getProductSizeOptions(product), [product]);
  const availableSizeOptions = useMemo(() => getAvailableProductSizes(product), [product]);

  const productImages = useMemo(() => {
    const raw = Array.isArray(product?.images) ? product.images : [];
    return Array.from(
      new Set(raw.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean))
    ).slice(0, 6);
  }, [product]);

  useEffect(() => {
    const pid = product?.id || null;
    if (!pid) return;
    if (lastInitProductIdRef.current === pid) return;
    lastInitProductIdRef.current = pid;

    setActiveImgIdx(0);

    const firstAvailableType =
      availableTypeOptions.length > 0 ? availableTypeOptions[0] : null;
    setSelectedTypeId(firstAvailableType ? firstAvailableType.productType.id : null);

    const firstAvailableSize =
      availableSizeOptions.length > 0 ? availableSizeOptions[0] : null;
    setSelectedSizeName(firstAvailableSize ? firstAvailableSize.name : null);

    const typeImgs = getOptionImages(firstAvailableType?.variant);
    const sizeImgs = getOptionImages(firstAvailableSize);

    if (typeImgs.length > 0) {
      setActiveGallerySource('type');
    } else if (sizeImgs.length > 0) {
      setActiveGallerySource('size');
    } else {
      setActiveGallerySource('product');
    }

    trackProductEvent(pid, 'view');
  }, [product?.id, availableTypeOptions, availableSizeOptions]);

  // If productTypes load after product on initial mount, select first available type cleanly
  useEffect(() => {
    if (availableTypeOptions.length === 0) return;
    if (selectedTypeId && availableTypeOptions.some((o) => o.productType.id === selectedTypeId)) {
      return;
    }
    const firstType = availableTypeOptions[0];
    setSelectedTypeId(firstType.productType.id);
    if (getOptionImages(firstType.variant).length > 0 && activeGallerySource === 'product') {
      setActiveGallerySource('type');
      setActiveImgIdx(0);
    }
  }, [product?.id, availableTypeOptions, selectedTypeId, activeGallerySource]);

  useEffect(() => {
    const urls = new Set<string>();
    for (const u of productImages) {
      if (u) urls.add(u);
    }
    for (const opt of typeOptions) {
      for (const u of getOptionImages(opt.variant)) {
        urls.add(u);
      }
    }
    for (const sz of sizeOptions) {
      for (const u of getOptionImages(sz)) {
        urls.add(u);
      }
    }

    urls.forEach((url) => {
      const markReady = () => {
        setLoadedImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
      };
      const img = new window.Image();
      img.onload = markReady;
      img.onerror = markReady;
      img.src = url;
      if (img.complete) markReady();
    });
  }, [product?.id, productImages, typeOptions, sizeOptions]);

  useProductSeo({
    product,
    storeName: settings.store_name,
    currencyLabel: settings.currency_label,
    fallbackImage: settings.logo_url,
  });

  const showTypesRow = availableTypeOptions.length > 0;
  const selectedTypeOption = useMemo(
    () =>
      showTypesRow
        ? availableTypeOptions.find((o) => o.productType.id === selectedTypeId) ||
          availableTypeOptions[0]
        : null,
    [showTypesRow, availableTypeOptions, selectedTypeId]
  );

  const showSizesRow = sizeOptions.length > 0;
  const selectedSizeOption = useMemo(
    () =>
      showSizesRow
        ? availableSizeOptions.find((s) => s.name === selectedSizeName) ||
          availableSizeOptions[0] ||
          null
        : null,
    [showSizesRow, availableSizeOptions, selectedSizeName]
  );

  const selectedTypeImages = useMemo(
    () => getOptionImages(selectedTypeOption?.variant),
    [selectedTypeOption]
  );

  const selectedSizeImages = useMemo(
    () => getOptionImages(selectedSizeOption),
    [selectedSizeOption]
  );

  const galleryImages = useMemo(() => {
    if (activeGallerySource === 'type' && selectedTypeImages.length > 0) {
      return selectedTypeImages;
    }
    if (activeGallerySource === 'size' && selectedSizeImages.length > 0) {
      return selectedSizeImages;
    }
    if (activeGallerySource === 'product') {
      return productImages;
    }
    if (selectedTypeImages.length > 0) return selectedTypeImages;
    if (selectedSizeImages.length > 0) return selectedSizeImages;
    return productImages;
  }, [activeGallerySource, selectedTypeImages, selectedSizeImages, productImages]);

  // Show ALL unique gallery images up to 6; hide row completely if only 1 image (or 0)
  const thumbSlots = useMemo(() => {
    const unique = Array.from(
      new Set(galleryImages.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean))
    );
    return unique.slice(0, 6);
  }, [galleryImages]);

  const hideNoImage = shouldHideProductsWithoutImage(settings);
  const visibleRelatedProducts = useMemo(
    () => (hideNoImage ? relatedProducts.filter((p) => productHasImage(p)) : relatedProducts),
    [relatedProducts, hideNoImage]
  );

  if (loadingProduct) {
    return (
      <PageShell mirrorBg>
        {showProductSkeleton ? (
          <div className="mt-2">
            <ProductGridSkeleton count={5} />
          </div>
        ) : (
          <div className="min-h-[420px]" aria-hidden="true" />
        )}
      </PageShell>
    );
  }

  if (!product) {
    return (
      <PageShell mirrorBg>
        <div className="rounded-[24px] bg-white p-10 text-center">
          <p className="font-arabic text-lg text-slate-700">المنتج غير موجود</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-4 rounded-full bg-[#00AEEF] px-6 py-2 font-arabic text-white cursor-pointer"
          >
            العودة للمتجر
          </button>
        </div>
      </PageShell>
    );
  }

  const typeExtra = selectedTypeOption ? selectedTypeOption.extra : 0;
  const sizeExtra = selectedSizeOption ? selectedSizeOption.extra : 0;
  const totalExtra = typeExtra + sizeExtra;
  const displayedPrice = product.price + totalExtra;
  const displayedOldPrice =
    product.old_price && product.old_price > product.price ? product.old_price + totalExtra : null;
  const discount = computeDiscountPercent(product.price, product.old_price);
  const currency = settings.currency_label || 'DA';
  const safeImgIdx = activeImgIdx < galleryImages.length ? activeImgIdx : 0;
  const activeImage = galleryImages[safeImgIdx] || galleryImages[0] || productImages[0] || '';
  const optimizedActiveImage = optimizeStorageUrl(activeImage, { width: 900, quality: 80 });
  const hasAvailableSizeIfNeeded = !showSizesRow || Boolean(selectedSizeOption);
  const canOrder = product.in_stock && hasAvailableSizeIfNeeded;

  const selectedTypePayload = selectedTypeOption
    ? {
        type_id: selectedTypeOption.productType.id,
        name: selectedTypeOption.productType.name,
        extra: selectedTypeOption.extra,
        image: getOptionPrimaryImage(selectedTypeOption.variant),
      }
    : undefined;

  const selectedSizePayload = selectedSizeOption
    ? {
        name: selectedSizeOption.name,
        extra: selectedSizeOption.extra,
        image: getOptionPrimaryImage(selectedSizeOption),
      }
    : undefined;

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || galleryImages.length <= 1) return;
    const diff = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(diff) > 40) {
      if (diff < 0) {
        setActiveImgIdx((i) => (i + 1) % galleryImages.length);
      } else {
        setActiveImgIdx((i) => (i - 1 + galleryImages.length) % galleryImages.length);
      }
    }
    setTouchStartX(null);
  };

  return (
    <PageShell mirrorBg>
      {/* Desktop 2-column layout (>=1024px), stacked single-column on mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        {/* Big White Rounded Product Card */}
        <div className="lg:col-span-7 rounded-[24px] bg-white p-3 sm:p-4 shadow-[0_4px_18px_rgba(0,110,160,0.12)]">
          {/* Large Main Image */}
          <div
            onClick={() => activeImage && setZoomOpen(true)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className={`relative w-full rounded-[16px] ${
              activeImage ? 'cursor-zoom-in' : 'cursor-default'
            } group ${
              product.section === 'puzzle'
                ? 'flex items-center justify-center overflow-visible py-5 sm:py-7'
                : 'aspect-square overflow-hidden bg-[#E5E7EB]'
            }`}
          >
            {product.section === 'puzzle' ? (
              <HexImage
                src={optimizedActiveImage}
                alt={product.name}
                hoverScale={false}
                className="w-[82%] max-w-[420px] mx-auto"
              />
            ) : (
              <div className="relative h-full w-full overflow-hidden bg-[#E5E7EB]">
                <AnimatePresence mode="sync" initial={false}>
                  {optimizedActiveImage ? (
                    <m.img
                      key={optimizedActiveImage}
                      src={optimizedActiveImage}
                      alt={product.name}
                      width={800}
                      height={800}
                      loading="eager"
                      decoding="async"
                      fetchPriority="high"
                      onLoad={() =>
                        setLoadedImages((prev) =>
                          prev[optimizedActiveImage] ? prev : { ...prev, [optimizedActiveImage]: true }
                        )
                      }
                      onError={() =>
                        setLoadedImages((prev) =>
                          prev[optimizedActiveImage] ? prev : { ...prev, [optimizedActiveImage]: true }
                        )
                      }
                      initial={prefersReducedMotion ? false : { opacity: 0 }}
                      animate={{ opacity: loadedImages[optimizedActiveImage] ? 1 : 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.2, ease: 'easeInOut' }
                      }
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="h-full w-full bg-[#E5E7EB]" aria-hidden="true" />
                  )}
                </AnimatePresence>
              </div>
            )}

            {optimizedActiveImage && (
              <span className="absolute bottom-3 left-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs">
                <ZoomIn className="h-4 w-4" />
              </span>
            )}
          </div>

          {/* Thumbnails Row (shown only when >1 unique image exists, up to 6) */}
          {thumbSlots.length > 1 && (
            <div className="mt-2.5 grid grid-cols-3 gap-2 max-w-[270px] sm:max-w-[320px]">
              {thumbSlots.map((thumb, idx) => {
                const optThumb = optimizeStorageUrl(thumb, { width: 220, quality: 75 });
                const isThumbSelected = safeImgIdx === idx;
                const isPuzzleProd = product.section === 'puzzle';
                return (
                  <button
                    key={`${thumb}-${idx}`}
                    type="button"
                    onClick={() => setActiveImgIdx(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={`aspect-square overflow-hidden rounded-[8px] border-2 transition-all cursor-pointer ${
                      isPuzzleProd ? 'bg-[#EBF7FD] p-1' : 'bg-[#E5E7EB]'
                    } ${
                      isThumbSelected
                        ? 'border-[#00AEEF] ring-2 ring-[#00AEEF]/30'
                        : 'border-transparent opacity-85 hover:opacity-100'
                    }`}
                  >
                    <div
                      className={`h-full w-full overflow-hidden ${isPuzzleProd ? 'bg-[#DDF1FB]' : 'bg-[#E5E7EB]'}`}
                      style={isPuzzleProd ? { clipPath: HEXAGON_CLIP_PATH } : undefined}
                    >
                      <img
                        src={optThumb}
                        alt={`${product.name} ${idx + 1}`}
                        width={180}
                        height={180}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Product Name + Price + Old Price + Red Discount Badge */}
          <div className="mt-3 px-0.5">
            <h1
              className="font-latin text-lg sm:text-2xl uppercase leading-tight"
              style={{ color: 'var(--color-product-title)' }}
            >
              {product.name}
            </h1>

            <div className="mt-1 flex items-center justify-between gap-2">
              <AnimatePresence mode="popLayout" initial={false}>
                <m.div
                  key={displayedPrice}
                  initial={prefersReducedMotion ? false : { opacity: 0.45, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0.45, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                >
                  <p className="font-latin text-[28px] sm:text-4xl font-extrabold text-black leading-none tabular-nums">
                    {displayedPrice} {currency}
                  </p>
                  {displayedOldPrice && (
                    <p className="font-latin text-sm sm:text-base font-bold text-slate-500 line-through mt-1 tabular-nums">
                      {displayedOldPrice} {currency}
                    </p>
                  )}
                </m.div>
              </AnimatePresence>

              {discount > 0 && (
                <span
                  className="rounded-lg px-3 py-1 font-latin text-xs sm:text-sm text-white shadow-sm"
                  style={{ backgroundColor: 'var(--color-red-accent)' }}
                >
                  {discount}% OFF
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Column on Desktop / Directly Below Card on Mobile: Types + Variables/Sizes + CTA Buttons + Description */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <ProductVariantSelectors
            showTypesRow={showTypesRow}
            typeOptions={typeOptions}
            availableTypeCount={availableTypeOptions.length}
            selectedTypeId={selectedTypeOption?.productType.id || null}
            onSelectType={(opt) => {
              setSelectedTypeId(opt.productType.id);
              setActiveImgIdx(0);
              const imgs = getOptionImages(opt.variant);
              if (imgs.length > 0) {
                setActiveGallerySource('type');
              } else if (selectedSizeImages.length > 0) {
                setActiveGallerySource('size');
              } else {
                setActiveGallerySource('product');
              }
            }}
            showSizesRow={showSizesRow}
            sizeOptions={sizeOptions}
            availableSizeCount={availableSizeOptions.length}
            selectedSizeName={selectedSizeOption?.name || null}
            onSelectSize={(sz) => {
              setSelectedSizeName(sz.name);
              setActiveImgIdx(0);
              const imgs = getOptionImages(sz);
              if (imgs.length > 0) {
                setActiveGallerySource('size');
              } else if (selectedTypeImages.length > 0) {
                setActiveGallerySource('type');
              } else {
                setActiveGallerySource('product');
              }
            }}
          />

          {/* Big RED full-width button: اطلب من هنا */}
          <button
            type="button"
            disabled={!canOrder}
            onClick={() =>
              openSingleProductOrder(
                product,
                1,
                undefined,
                selectedTypePayload,
                selectedSizePayload,
                activeImage || undefined
              )
            }
            className="w-full min-h-[54px] rounded-[16px] py-3 font-arabic text-2xl text-white shadow-md hover:brightness-105 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer btn-order-glow"
            style={{ backgroundColor: 'var(--color-red-accent)' }}
          >
            {canOrder
              ? settings.interface_texts?.order_now_btn || 'اطلب من هنا'
              : 'نفذت الكمية'}
          </button>

          {/* Two side-by-side buttons: GRAY "اضف الى السلة" & GREEN "للطلبات الخاصة" */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!canOrder}
              onClick={(e) =>
                addToCart(
                  product,
                  1,
                  e.currentTarget,
                  cartIconRef.current,
                  undefined,
                  selectedTypePayload,
                  selectedSizePayload,
                  activeImage || undefined
                )
              }
              className="min-h-[46px] rounded-[14px] px-3 py-2.5 font-arabic text-sm sm:text-base text-white shadow-sm hover:brightness-95 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
              style={{ backgroundColor: 'var(--color-gray-btn)' }}
            >
              {settings.interface_texts?.add_to_cart_btn || 'اضف الى السلة'}
            </button>

            <Link
              to={settings.green_button?.link || '/custom-order'}
              className="min-h-[46px] flex items-center justify-center rounded-[14px] px-3 py-2.5 font-arabic text-sm sm:text-base text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
              style={{ backgroundColor: 'var(--color-green-soft)' }}
            >
              {settings.green_button?.text || 'للطلبات الخاصة'}
            </Link>
          </div>

          {/* Product Description / Details */}
          <div
            dir="rtl"
            className="rounded-[24px] bg-white p-5 shadow-[0_4px_16px_rgba(0,110,160,0.08)] min-h-[190px]"
          >
            <h2 className="font-arabic text-base sm:text-lg text-[#1B5870] mb-2">
              تفاصيل المنتج
            </h2>
            <SafeRichText
              html={
                product.description ||
                'جودة طباعة عالية ومقاومة للغسل والحرارة. شحن سريع عبر ZR EXPRESS لجميع ولايات الجزائر مع الدفع عند الاستلام.'
              }
              className="font-arabic text-sm sm:text-base text-slate-700 leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* MAY YOU LIKE */}
      {visibleRelatedProducts.length > 0 && (
        <section aria-label="May you like" className="mt-6">
          <h2
            className="font-latin text-2xl sm:text-3xl uppercase tracking-tight mb-2"
            style={{ color: 'var(--color-red-accent)' }}
          >
            {settings.interface_texts?.may_you_like_title || 'MAY YOU LIKE'}
          </h2>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
            {visibleRelatedProducts.slice(0, relatedLimit).map((item, idx) => (
              <ProductCard
                key={item.id}
                product={item}
                productTypes={sectionProductTypes}
                index={idx}
              />
            ))}
          </div>

          <LoadMorePill
            visible={relatedLimit < visibleRelatedProducts.length}
            onClick={() => setRelatedLimit((n) => n + 10)}
          />
        </section>
      )}

      <BottomFooterBar />
      <BottomSectionCards currentSection={product.section} />

      {/* Fullscreen Image Zoom Lightbox */}
      <AnimatePresence>
        {zoomOpen && activeImage && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setZoomOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Close zoom"
              className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white cursor-pointer"
            >
              <X className="h-6 w-6" />
            </button>
            {product.section === 'puzzle' ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-center w-[min(82vw,68vh)]"
              >
                <HexImage
                  src={activeImage}
                  alt={product.name}
                  hoverScale={false}
                  className="w-full"
                />
              </div>
            ) : (
              <img
                src={activeImage}
                alt={product.name}
                width={900}
                height={900}
                className="max-h-[88vh] max-w-full rounded-2xl object-contain"
              />
            )}
          </m.div>
        )}
      </AnimatePresence>
    </PageShell>
  );
}
