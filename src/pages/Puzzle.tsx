import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import PageShell from '../components/PageShell';
import BottomFooterBar from '../components/BottomFooterBar';
import BottomSectionCards from '../components/BottomSectionCards';
import HoneycombCanvas from '../components/puzzle/HoneycombCanvas';
import DesignGallery from '../components/puzzle/DesignGallery';
import CropModal from '../components/puzzle/CropModal';
import PriceBar from '../components/puzzle/PriceBar';
import {
  calculatePuzzlePricing,
  findNextFreeSpiralSlot,
  generateHoneycombLayout,
} from '../components/puzzle/puzzleLayout';
import { usePuzzleDraft } from '../components/puzzle/usePuzzleDraft';
import { useStore } from '../context/StoreContext';
import { useCart } from '../context/CartContext';
import {
  fetchSectionCategories,
  fetchSectionProducts,
  guardSectionProducts,
  subscribeToSectionChanges,
} from '../services/products';
import { DEFAULT_PUZZLE_CONFIG } from '../data/demoData';
import { productHasImage } from '../lib/media';
import { getCanonicalUrl, usePageSeo } from '../lib/seo';
import type { Category, Product, PuzzleCell } from '../types/store';

class PuzzleErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div dir="rtl" className="rounded-[24px] bg-white p-8 text-center shadow">
          <p className="font-arabic text-base text-slate-700">حدث خطأ غير متوقع في المصمم السداسي.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-full bg-[#00AEEF] px-6 py-2 font-arabic text-sm text-white cursor-pointer"
          >
            إعادة التحميل
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Puzzle() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const editCartId = searchParams.get('edit');

  const { settings, openPuzzleOrder } = useStore();
  const { items: cartItems, addPuzzleToCart, updatePuzzleCartItem, setIsCartOpen } = useCart();

  const [puzzleProducts, setPuzzleProducts] = useState<Product[]>([]);
  const [puzzleCategories, setPuzzleCategories] = useState<Category[]>([]);
  const [puzzleLoading, setPuzzleLoading] = useState(true);

  const loadPuzzleData = useCallback(async () => {
    try {
      const [prods, cats] = await Promise.all([
        fetchSectionProducts({ section: 'puzzle' }),
        fetchSectionCategories('puzzle'),
      ]);
      setPuzzleProducts(guardSectionProducts(prods, 'puzzle'));
      setPuzzleCategories(cats.filter((c) => c.section === 'puzzle' && c.active !== false));
    } catch {
      // Keep current state on transient errors
    } finally {
      setPuzzleLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPuzzleData();
    return subscribeToSectionChanges({
      section: 'puzzle',
      onUpdate: () => {
        void loadPuzzleData();
      },
    });
  }, [loadPuzzleData]);

  const config = settings.puzzle_config || DEFAULT_PUZZLE_CONFIG;
  const currency = settings.currency_label || 'DA';
  const storeName = settings.store_name || 'MUGIWARA STORE';

  usePageSeo({
    title: `INFINITE PUZZEL | إطارات سداسية — ${storeName}`,
    description: 'صمم لوحة الإطارات السداسية INFINITE PUZZEL بالتصاميم الجاهزة أو صورك الخاصة مع خصومات الكمية والتوصيل لجميع الولايات.',
    image: settings.logo_url,
    imageAlt: `INFINITE PUZZEL - ${storeName}`,
    type: 'website',
    siteName: storeName,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'INFINITE PUZZEL | إطارات سداسية',
      url: getCanonicalUrl(),
    },
  });

  const {
    cells,
    setCells,
    customUrls,
    setCustomUrls,
    clearDraftStorage,
  } = usePuzzleDraft({
    editCartId,
    cartItems,
  });

  const [selectedEmptySlot, setSelectedEmptySlot] = useState<number | null>(null);
  const [movingFromSlot, setMovingFromSlot] = useState<number | null>(null);
  const [replacingSlot, setReplacingSlot] = useState<number | null>(null);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const layout = useMemo(
    () => generateHoneycombLayout(config.slots, config.rows, 40, 3),
    [config.slots, config.rows]
  );

  const pricing = useMemo(
    () => calculatePuzzlePricing(cells, config),
    [cells, config]
  );

  const placeNewCell = useCallback(
    (payload: { product_id: string } | { custom_path: string }) => {
      let placed = false;
      setCells((prev) => {
        if (replacingSlot !== null) {
          placed = true;
          return [...prev.filter((c) => c.slot !== replacingSlot), { slot: replacingSlot, ...payload }];
        }
        const occupied = new Set(prev.map((c) => c.slot));
        const target =
          selectedEmptySlot !== null && !occupied.has(selectedEmptySlot)
            ? selectedEmptySlot
            : findNextFreeSpiralSlot(layout, occupied);
        if (target === null) return prev;
        placed = true;
        return [...prev, { slot: target, ...payload }];
      });
      if (replacingSlot !== null) setReplacingSlot(null);
      else if (selectedEmptySlot !== null) setSelectedEmptySlot(null);
      if (!placed) showToast('err', 'اللوحة ممتلئة بالكامل! احذف أو استبدل سداسياً أولاً.');
    },
    [layout, replacingSlot, selectedEmptySlot, setCells, showToast]
  );

  const handleAddDesign = useCallback(
    (product: Product) => {
      if (product.in_stock === false || !productHasImage(product)) return;
      placeNewCell({ product_id: product.id });
    },
    [placeNewCell]
  );

  const handleCropCellComplete = useCallback(
    ({ custom_path, previewUrl }: { custom_path: string; previewUrl: string }) => {
      setCustomUrls((prev) => ({ ...prev, [custom_path]: previewUrl }));
      placeNewCell({ custom_path });
    },
    [placeNewCell, setCustomUrls]
  );

  const handleRemoveSlot = useCallback((slotNum: number) => {
    setCells((prev) => prev.filter((c) => c.slot !== slotNum));
    setReplacingSlot((r) => (r === slotNum ? null : r));
    setMovingFromSlot((m) => (m === slotNum ? null : m));
  }, [setCells]);

  const handleMoveOrSwap = useCallback((fromSlot: number, toSlot: number) => {
    if (fromSlot === toSlot) return;
    setCells((prev) => {
      const fromCell = prev.find((c) => c.slot === fromSlot);
      if (!fromCell) return prev;
      const toCell = prev.find((c) => c.slot === toSlot);
      const rest = prev.filter((c) => c.slot !== fromSlot && c.slot !== toSlot);
      const movedFrom: PuzzleCell =
        'product_id' in fromCell
          ? { slot: toSlot, product_id: fromCell.product_id }
          : { slot: toSlot, custom_path: fromCell.custom_path };
      if (!toCell) return [...rest, movedFrom];
      const movedTo: PuzzleCell =
        'product_id' in toCell
          ? { slot: fromSlot, product_id: toCell.product_id }
          : { slot: fromSlot, custom_path: toCell.custom_path };
      return [...rest, movedFrom, movedTo];
    });
    setMovingFromSlot(null);
  }, [setCells]);

  const handleClearAll = useCallback(() => {
    setCells([]);
    setSelectedEmptySlot(null);
    setMovingFromSlot(null);
    setReplacingSlot(null);
    clearDraftStorage();
    showToast('ok', 'تم مسح اللوحة بنجاح');
  }, [clearDraftStorage, setCells, showToast]);

  const buildSummary = () => ({
    cellCount: pricing.totalCount,
    customCount: pricing.customCount,
    baseTotal: pricing.baseTotal,
    discountPercent: pricing.discountPercent,
    finalTotal: pricing.finalTotal,
  });

  const handleOrderNow = () => {
    if (cells.length === 0) return;
    openPuzzleOrder({
      cells,
      price: pricing.finalTotal,
      summary: buildSummary(),
    });
  };

  const handleAddToCart = () => {
    if (cells.length === 0) return;
    const payload = { cells, price: pricing.finalTotal, summary: buildSummary() };
    if (editCartId) {
      updatePuzzleCartItem(editCartId, payload);
      setSearchParams({}, { replace: true });
      showToast('ok', 'تم تحديث التركيبة في السلة');
      setIsCartOpen(true);
      return;
    }
    addPuzzleToCart(payload);
    showToast('ok', 'تمت إضافة التركيبة إلى السلة');
    setIsCartOpen(true);
  };

  return (
    <PageShell>
      <PuzzleErrorBoundary>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div>
              <h1 className="text-outline-blue text-[26px] sm:text-3xl leading-none">INFINITE PUZZEL</h1>
              <p dir="rtl" className="font-arabic text-sm sm:text-base mt-1 text-right" style={{ color: 'var(--color-section-teal)' }}>
                إطارات سداسية — صمم تشكيلتك الخاصة
              </p>
            </div>
            {editCartId && (
              <button
                type="button"
                onClick={() => navigate('/puzzle', { replace: true })}
                className="rounded-full bg-white px-3.5 py-1.5 font-arabic text-xs text-[#1B5870] border border-[#8ED8F8] shadow-xs cursor-pointer"
              >
                إلغاء تعديل السلة
              </button>
            )}
          </div>

          <HoneycombCanvas
            config={config}
            cells={cells}
            products={puzzleProducts}
            customUrls={customUrls}
            selectedSlot={selectedEmptySlot}
            movingFromSlot={movingFromSlot}
            replacingSlot={replacingSlot}
            onSelectEmptySlot={setSelectedEmptySlot}
            onStartReplace={(slot) => { setMovingFromSlot(null); setReplacingSlot(slot); }}
            onStartMove={(slot) => { setReplacingSlot(null); setMovingFromSlot(slot); }}
            onRemoveSlot={handleRemoveSlot}
            onMoveOrSwap={handleMoveOrSwap}
            onCancelModes={() => { setMovingFromSlot(null); setReplacingSlot(null); }}
          />

          <PriceBar
            pricing={pricing}
            currency={currency}
            isEditingCart={Boolean(editCartId)}
            onOrderNow={handleOrderNow}
            onAddToCart={handleAddToCart}
            onClearAll={handleClearAll}
          />

          <DesignGallery
            products={puzzleProducts}
            categories={puzzleCategories}
            cells={cells}
            loading={puzzleLoading}
            replacingSlot={replacingSlot}
            onAddDesign={handleAddDesign}
            onSelectCustomFiles={(files) => setCropQueue(files)}
            onValidationError={(msg) => showToast('err', msg)}
          />
        </div>

        {cropQueue.length > 0 && (
          <CropModal files={cropQueue} onCompleteCell={handleCropCellComplete} onCloseAll={() => setCropQueue([])} />
        )}

        {toast && (
          <div
            dir="rtl"
            className={`fixed top-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full px-4 py-2 shadow-lg border text-xs font-arabic ${
              toast.type === 'ok' ? 'bg-white border-[#2DBE3C] text-[#1B5870]' : 'bg-red-50 border-red-300 text-red-700'
            }`}
          >
            {toast.type === 'ok' ? <CheckCircle2 className="h-4 w-4 text-[#2DBE3C]" /> : <AlertCircle className="h-4 w-4 text-[#E03A3E]" />}
            <span>{toast.text}</span>
          </div>
        )}
      </PuzzleErrorBoundary>

      <BottomFooterBar />
      <BottomSectionCards currentSection="puzzle" />
    </PageShell>
  );
}
