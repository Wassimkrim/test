import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  UploadCloud,
  X,
} from 'lucide-react';
import PageShell from '../components/PageShell';
import BottomSectionCards from '../components/BottomSectionCards';
import BottomFooterBar from '../components/BottomFooterBar';
import { useStore } from '../context/StoreContext';
import { validateDesignImageFile } from '../services/designUpload';
import { getCanonicalUrl, usePageSeo } from '../lib/seo';

const CUSTOM_TYPES = [
  { id: 'mug', labelAr: 'كوب مطبوع (MUG)', labelEn: 'MUG' },
  { id: 'magic-mug', labelAr: 'كوب سحري (MUG MAGIC)', labelEn: 'MUG MAGIC' },
  { id: 'poster', labelAr: 'إطار / بوستر (POSTER)', labelEn: 'POSTER' },
  { id: 'puzzle', labelAr: 'إطارات سداسية (INFINITE PUZZEL)', labelEn: 'INFINITE PUZZEL' },
];

interface SelectedDesignImage {
  id: string;
  fileName: string;
  previewUrl: string;
}

function normalizeWhatsappNumber(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    return `213${digits.slice(1)}`;
  }
  return digits;
}

export default function CustomOrderPage() {
  const { settings } = useStore();
  const [itemType, setItemType] = useState('mug');
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [selectedImages, setSelectedImages] = useState<SelectedDesignImage[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const previewUrlsRef = useRef<Set<string>>(new Set());

  const storeName = settings.store_name || 'MUGIWARA STORE';
  const waClean = normalizeWhatsappNumber(settings.whatsapp || '');
  const frameSizes = useMemo(
    () => (settings.frame_sizes || []).map((s) => s.trim()).filter(Boolean),
    [settings.frame_sizes]
  );
  const effectiveSize =
    selectedSize && frameSizes.includes(selectedSize) ? selectedSize : frameSizes[0] || '';
  const selectedType =
    CUSTOM_TYPES.find((t) => t.id === itemType) || CUSTOM_TYPES[0];

  usePageSeo({
    title: `Custom Orders | ${storeName}`,
    description: `Choose your artwork to print custom mugs, magic mugs, posters, and hexagonal frames with ${storeName} via WhatsApp.`,
    image: settings.logo_url,
    imageAlt: `Custom Orders - ${storeName}`,
    type: 'website',
    siteName: storeName,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `Custom Orders | ${storeName}`,
      url: getCanonicalUrl(),
    },
  });

  useEffect(() => {
    const urlsSet = previewUrlsRef.current;
    return () => {
      for (const u of urlsSet) {
        URL.revokeObjectURL(u);
      }
      urlsSet.clear();
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (rawFiles.length === 0) return;

    setValidationError(null);
    const rejectedErrors: string[] = [];
    const accepted: SelectedDesignImage[] = [];

    for (const file of rawFiles) {
      const err = validateDesignImageFile(file);
      if (err) {
        rejectedErrors.push(`${file.name}: ${err}`);
        continue;
      }

      const id = `cu-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const localUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(localUrl);

      accepted.push({
        id,
        fileName: file.name,
        previewUrl: localUrl,
      });
    }

    if (accepted.length > 0) {
      setSelectedImages((prev) => [...prev, ...accepted]);
    }
    if (rejectedErrors.length > 0) {
      setValidationError(rejectedErrors[0]);
    }
  };

  const handleRemoveImage = (itemId: string) => {
    setSelectedImages((prev) => {
      const target = prev.find((it) => it.id === itemId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((it) => it.id !== itemId);
    });
  };

  const waFallbackUrl = useMemo(() => {
    if (!waClean) return '';
    const lines = [
      `مرحباً ${storeName}، أريد طلباً مخصصاً عبر واتساب:`,
      `• نوع المنتج: ${selectedType.labelAr}`,
      ...(itemType === 'poster' && effectiveSize ? [`• المقاس: ${effectiveSize}`] : []),
      `• الكمية: ${quantity}`,
      `• عدد الصور المختارة: ${selectedImages.length} (سأرسلها لكم هنا مباشرة في المحادثة).`,
    ];
    return `https://wa.me/${waClean}?text=${encodeURIComponent(lines.join('\n'))}`;
  }, [waClean, storeName, selectedType.labelAr, itemType, effectiveSize, quantity, selectedImages.length]);

  return (
    <PageShell mirrorBg>
      <div className="mx-auto max-w-2xl">
        <div
          dir="rtl"
          className="rounded-[24px] bg-white p-4 sm:p-6 shadow-[0_6px_22px_rgba(0,110,160,0.12)] space-y-6"
        >
          <div className="border-b border-slate-100 pb-4">
            <h1
              className="font-arabic text-2xl sm:text-3xl"
              style={{ color: 'var(--color-section-teal)' }}
            >
              طلبات خاصة وتصاميم مخصصة
            </h1>
            <p className="font-arabic text-xs sm:text-sm text-slate-500 mt-1">
              اختر نوع المنتج واختر صورك، ثم أرسلها مباشرة عبر واتساب
            </p>
          </div>

          {/* Step 1: Choose Item Type + Size + Quantity */}
          <div className="space-y-4">
            <div>
              <label className="block font-arabic text-sm font-semibold text-slate-800 mb-2">
                1. اختر نوع المنتج المطلوب
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {CUSTOM_TYPES.map((t) => {
                  const active = itemType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setItemType(t.id)}
                      className={`min-h-[52px] rounded-2xl border p-3 text-right transition-all cursor-pointer flex items-center justify-between ${
                        active
                          ? 'border-[#00AEEF] bg-[#EBF7FD] text-[#1B5870] shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span className="font-arabic text-xs sm:text-sm">{t.labelAr}</span>
                      {active && <Check className="h-4 w-4 text-[#00AEEF] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {itemType === 'poster' && frameSizes.length > 0 && (
                <div>
                  <label className="block font-arabic text-xs font-semibold text-slate-700 mb-1.5">
                    المقاس المطلوب
                  </label>
                  <select
                    value={effectiveSize}
                    onChange={(e) => setSelectedSize(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 font-latin text-sm text-slate-800 focus:border-[#00AEEF] focus:outline-none"
                  >
                    {frameSizes.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-arabic text-xs font-semibold text-slate-700 mb-1.5">
                  الكمية
                </label>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 min-h-[44px]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="إنقاص الكمية"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-latin text-base font-bold text-slate-900 tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    aria-label="زيادة الكمية"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Step 2: Select Design Images */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block font-arabic text-sm font-semibold text-slate-800">
                2. اختر صور التصميم
              </label>
              {selectedImages.length > 0 && (
                <span className="rounded-full bg-[#EBF7FD] px-2.5 py-0.5 font-arabic text-[11px] font-bold text-[#00AEEF]">
                  {selectedImages.length} مختارة
                </span>
              )}
            </div>

            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#8ED8F8] bg-[#F4FAFD] p-5 text-center cursor-pointer hover:bg-[#EBF7FD] transition">
              <UploadCloud className="h-8 w-8 text-[#00AEEF] mb-2" />
              <span className="font-arabic text-sm text-[#1B5870]">
                اضغط هنا لاختيار صورة أو أكثر من جهازك
              </span>
              <span className="font-arabic text-[11px] text-slate-500 mt-1">
                JPG, PNG, WebP, HEIC, AVIF, GIF, BMP
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/heic,image/heif,.heic,.heif,.bmp,.avif,.gif,.webp,.png,.jpg,.jpeg"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {validationError && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 p-2.5 text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="font-arabic text-xs">{validationError}</span>
              </div>
            )}

            {selectedImages.length > 0 && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {selectedImages.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/30 p-2.5 transition"
                  >
                    <div className="relative h-16 w-16 shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-white">
                      <img
                        src={item.previewUrl}
                        alt={`تصميم ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#2DBE3C] text-white shadow">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p dir="ltr" className="font-latin text-xs text-slate-700 truncate text-right">
                        {item.fileName}
                      </p>
                      <p className="font-arabic text-[11px] font-semibold text-[#2DBE3C]">
                        جاهزة للإرسال عبر واتساب
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveImage(item.id)}
                      aria-label="حذف الصورة"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {selectedImages.length === 0 && (
              <p className="mt-2 font-arabic text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                اختر صورة واحدة على الأقل لتفعيل زر الإرسال عبر واتساب
              </p>
            )}
          </div>

          {/* WhatsApp Send Action */}
          <div className="border-t border-slate-100 pt-5 space-y-2.5">
            {!waFallbackUrl ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-center font-arabic text-xs text-amber-800">
                رقم واتساب المتجر غير مضبوط حالياً في الإعدادات.
              </div>
            ) : selectedImages.length > 0 ? (
              <a
                href={waFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-arabic text-base sm:text-lg text-white shadow-md hover:brightness-105 active:scale-[0.98] transition-all"
                style={{ backgroundColor: 'var(--color-green-accent)' }}
              >
                <MessageCircle className="h-5 w-5 shrink-0" />
                <span>إرسال الصورة عبر واتساب</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setValidationError('اختر صورة واحدة على الأقل')}
                className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-arabic text-base sm:text-lg text-white opacity-60 cursor-not-allowed transition-all"
                style={{ backgroundColor: 'var(--color-green-accent)' }}
              >
                <MessageCircle className="h-5 w-5 shrink-0" />
                <span>إرسال الصورة عبر واتساب</span>
              </button>
            )}

            {waFallbackUrl && (
              <p className="font-arabic text-[11px] text-slate-500 text-center">
                عند فتح واتساب، قم بإرفاق الصور التي اخترتها وإرسالها مباشرة في المحادثة
              </p>
            )}
          </div>
        </div>
      </div>

      <BottomFooterBar />
      <BottomSectionCards currentSection="custom" />
    </PageShell>
  );
}
