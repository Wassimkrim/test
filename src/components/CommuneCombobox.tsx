import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building2, AlertCircle, Check, ChevronDown, Search, X } from 'lucide-react';
import type { CommuneItem } from '../services/communes';
import { normalizeLocationText } from '../services/zrOffices';

interface CommuneComboboxProps {
  wilayaCode: number | null;
  communes: CommuneItem[];
  loading: boolean;
  error: { message: string; code?: string } | null;
  value: string;
  onChange: (value: string) => void;
  officeCommunes?: string[];
}

function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .toLowerCase()
    .trim();
}

export default function CommuneCombobox({
  wilayaCode,
  communes,
  loading,
  error,
  value,
  onChange,
  officeCommunes = [],
}: CommuneComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setOpen(false);
    setQuery('');
  }, [wilayaCode]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open || isMobile) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open, isMobile]);

  const filteredCommunes = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return communes;
    return communes.filter((c) => {
      const ar = normalizeSearchText(c.name_ar || '');
      const lat = normalizeSearchText(c.name || '');
      return ar.includes(q) || lat.includes(q);
    });
  }, [communes, query]);

  const selectedObj = useMemo(() => {
    if (!value) return null;
    return communes.find((c) => (c.name_ar || c.name) === value || c.name === value) || null;
  }, [communes, value]);

  const isFallbackMode = Boolean(wilayaCode) && !loading && (Boolean(error) || communes.length === 0);

  const renderListItems = () => {
    if (filteredCommunes.length === 0) {
      return (
        <p className="py-6 text-center font-arabic text-xs text-slate-400">
          لا توجد بلدية مطابقة لـ &quot;{query}&quot;
        </p>
      );
    }

    const normOffices = officeCommunes.map(normalizeLocationText).filter(Boolean);

    return filteredCommunes.map((c) => {
      const itemText = c.name_ar || c.name;
      const isSelected = value === itemText || value === c.name;
      const normAr = normalizeLocationText(c.name_ar || '');
      const normLat = normalizeLocationText(c.name || '');
      const hasOffice =
        normOffices.length > 0 &&
        normOffices.some(
          (o) =>
            (normAr && (o === normAr || o.includes(normAr) || normAr.includes(o))) ||
            (normLat && (o === normLat || o.includes(normLat) || normLat.includes(o)))
        );

      return (
        <button
          key={c.id}
          type="button"
          onClick={() => {
            onChange(itemText);
            setOpen(false);
            setQuery('');
          }}
          className={`w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer ${
            isSelected ? 'bg-[#EBF7FD] text-[#1B5870]' : 'hover:bg-slate-50 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="font-arabic text-sm text-slate-900">
              {c.name_ar || c.name}
            </span>
            {c.name && c.name_ar && (
              <span dir="ltr" className="font-latin text-xs text-slate-400">
                {c.name}
              </span>
            )}
            {hasOffice && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-[#EBF7FD] border border-[#8ED8F8]/70 px-1.5 py-0.5 font-arabic text-[10px] text-[#1B5870]">
                <Building2 className="h-2.5 w-2.5 text-[#00AEEF]" />
                <span>مكتب ZR</span>
              </span>
            )}
          </div>
          {isSelected && <Check className="h-4 w-4 text-[#00AEEF] shrink-0" />}
        </button>
      );
    });
  };

  return (
    <div ref={containerRef} className="relative">
      {!wilayaCode ? (
        <button
          type="button"
          disabled
          className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 flex items-center justify-between font-arabic text-sm text-slate-400 cursor-not-allowed"
        >
          <span>اختر الولاية أولاً</span>
          <ChevronDown className="h-4 w-4 text-slate-300 shrink-0" />
        </button>
      ) : loading ? (
        <div
          aria-label="جاري تحميل البلديات"
          className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 flex items-center gap-2 animate-pulse"
        >
          <div className="h-3.5 w-32 rounded bg-slate-200" />
        </div>
      ) : isFallbackMode ? (
        <div className="space-y-1.5">
          {error ? (
            <div className="flex items-start gap-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-red-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span dir="ltr" className="font-latin text-[11px] text-left">
                {error.code ? `${error.code}: ` : ''}
                {error.message}
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-amber-800">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span className="font-arabic text-[11px]">
                لم يتم العثور على بلديات لهذه الولاية (0 صف)
              </span>
            </div>
          )}
          <input
            type="text"
            required
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="اكتب اسم البلدية"
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 font-arabic text-sm text-slate-900 focus:border-[#00AEEF] focus:outline-none"
          />
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-right focus:border-[#00AEEF] focus:outline-none cursor-pointer"
          >
            {selectedObj ? (
              <span className="flex items-center gap-2 min-w-0 truncate">
                <span className="font-arabic text-sm text-slate-900 truncate">
                  {selectedObj.name_ar || selectedObj.name}
                </span>
                {selectedObj.name && selectedObj.name_ar && (
                  <span dir="ltr" className="font-latin text-xs text-slate-400 truncate">
                    {selectedObj.name}
                  </span>
                )}
              </span>
            ) : value ? (
              <span className="font-arabic text-sm text-slate-900 truncate">{value}</span>
            ) : (
              <span className="font-arabic text-sm text-slate-400">اختر البلدية...</span>
            )}
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
          </button>

          {/* Desktop Popover */}
          {open && !isMobile && (
            <div
              dir="rtl"
              className="absolute z-50 mt-1 w-full rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
            >
              <div className="p-2 border-b border-slate-100 bg-slate-50">
                <div className="relative">
                  <Search className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="ابحث بالعربية أو اللاتينية..."
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white pr-8 pl-3 py-1.5 font-arabic text-xs text-slate-900 focus:border-[#00AEEF] focus:outline-none"
                  />
                </div>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {renderListItems()}
              </div>
            </div>
          )}

          {/* Mobile Bottom Sheet via Portal */}
          {open &&
            isMobile &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                dir="rtl"
                className="fixed inset-0 z-[100] flex flex-col justify-end bg-black/50"
                onClick={() => setOpen(false)}
              >
                <div
                  className="w-full max-h-[82vh] flex flex-col rounded-t-[24px] bg-white shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                    <span className="font-arabic text-sm font-bold text-[#1B5870]">
                      اختر البلدية ({communes.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="إغلاق"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="p-3 border-b border-slate-100 bg-slate-50">
                    <div className="relative">
                      <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="ابحث بالعربية أو اللاتينية..."
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pr-9 pl-3 py-2 font-arabic text-sm text-slate-900 focus:border-[#00AEEF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pb-6">
                    {renderListItems()}
                  </div>
                </div>
              </div>,
              document.body
            )}
        </>
      )}

      <p className="mt-1 font-arabic text-[11px] text-slate-400">
        عدد البلديات: {loading ? '...' : communes.length}
      </p>
    </div>
  );
}
