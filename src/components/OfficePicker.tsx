import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Building2, Check, ChevronDown, MapPin, Search, X } from 'lucide-react';
import type { CommuneItem } from '../services/communes';
import {
  doesOfficeMatchCommune,
  normalizeLocationText,
  sortOfficesForCommune,
} from '../services/zrOffices';
import type { ZrOffice } from '../types/store';

interface OfficePickerProps {
  wilayaCode: number | null;
  offices: ZrOffice[];
  loading: boolean;
  error: string | null;
  selectedOfficeId: string | null;
  selectedCommune: string;
  communesList?: CommuneItem[];
  onSelect: (office: ZrOffice) => void;
}

export default function OfficePicker({
  wilayaCode,
  offices,
  loading,
  error,
  selectedOfficeId,
  selectedCommune,
  communesList = [],
  onSelect,
}: OfficePickerProps) {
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

  const sortedOffices = useMemo(
    () => sortOfficesForCommune(offices, selectedCommune, communesList),
    [offices, selectedCommune, communesList]
  );

  const filteredOffices = useMemo(() => {
    const q = normalizeLocationText(query);
    if (!q) return sortedOffices;
    return sortedOffices.filter((office) => {
      return (
        normalizeLocationText(office.name).includes(q) ||
        normalizeLocationText(office.name_ar || '').includes(q) ||
        normalizeLocationText(office.commune).includes(q) ||
        normalizeLocationText(office.address || '').includes(q) ||
        normalizeLocationText(office.postal_code || '').includes(q)
      );
    });
  }, [sortedOffices, query]);

  const selectedOffice = useMemo(
    () => offices.find((o) => o.id === selectedOfficeId) || null,
    [offices, selectedOfficeId]
  );

  const renderOfficeItems = () => {
    if (filteredOffices.length === 0) {
      return (
        <p className="py-6 text-center font-arabic text-xs text-slate-400">
          لا توجد مكاتب مطابقة لـ &quot;{query}&quot;
        </p>
      );
    }

    return filteredOffices.map((office) => {
      const isSelected = office.id === selectedOfficeId;
      const isCommuneMatch = Boolean(
        selectedCommune && doesOfficeMatchCommune(office, selectedCommune, communesList)
      );
      return (
        <button
          key={office.id}
          type="button"
          onClick={() => {
            onSelect(office);
            setOpen(false);
            setQuery('');
          }}
          className={`w-full min-h-[44px] px-3 py-2.5 flex items-center justify-between gap-2 text-right transition-colors cursor-pointer ${
            isSelected ? 'bg-[#EBF7FD] text-[#1B5870]' : 'hover:bg-slate-50 text-slate-800'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-latin text-xs sm:text-sm font-bold text-slate-900">
                {office.name}
              </span>
              {office.name_ar && (
                <span className="font-arabic text-xs text-[#1B5870]">
                  ({office.name_ar})
                </span>
              )}
              <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 font-arabic text-[10.5px] text-slate-700">
                <MapPin className="h-2.5 w-2.5 text-[#00AEEF]" />
                <span>{office.commune}</span>
              </span>
              {isCommuneMatch && (
                <span className="rounded-md bg-[#2DBE3C]/15 px-1.5 py-0.5 font-arabic text-[10px] font-bold text-[#2DBE3C]">
                  في بلديتك
                </span>
              )}
            </div>
            {office.address && (
              <p className="font-arabic text-[11px] text-slate-500 leading-snug">
                {office.address}
              </p>
            )}
          </div>
          {isSelected && <Check className="h-4 w-4 text-[#00AEEF] shrink-0" />}
        </button>
      );
    });
  };

  if (!wilayaCode) {
    return (
      <div className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 flex items-center justify-between font-arabic text-sm text-slate-400">
        <span>اختر الولاية أولاً</span>
        <ChevronDown className="h-4 w-4 text-slate-300 shrink-0" />
      </div>
    );
  }

  if (loading) {
    return (
      <div
        aria-label="جاري تحميل مكاتب ZR EXPRESS"
        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 flex items-center justify-between animate-pulse"
      >
        <div className="h-3.5 w-44 rounded bg-slate-200" />
        <div className="h-4 w-4 rounded bg-slate-200" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-red-700">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span className="font-arabic text-xs">{error}</span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-right focus:border-[#00AEEF] focus:outline-none cursor-pointer"
      >
        {selectedOffice ? (
          <span className="flex items-center gap-2 min-w-0 truncate">
            <Building2 className="h-4 w-4 text-[#00AEEF] shrink-0" />
            <span className="font-latin text-xs sm:text-sm font-bold text-slate-900 truncate">
              {selectedOffice.name}
            </span>
            <span className="font-arabic text-xs text-slate-500 shrink-0">
              — {selectedOffice.commune}
            </span>
          </span>
        ) : (
          <span className="font-arabic text-sm text-slate-400">
            اختر مكتب ZR EXPRESS ({offices.length})...
          </span>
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
                placeholder="ابحث باسم المكتب، البلدية أو العنوان..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white pr-8 pl-3 py-1.5 font-arabic text-xs text-slate-900 focus:border-[#00AEEF] focus:outline-none"
              />
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {renderOfficeItems()}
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
            className="fixed inset-0 z-[105] flex flex-col justify-end bg-black/50"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-h-[82vh] flex flex-col rounded-t-[24px] bg-white shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <span className="font-arabic text-sm font-bold text-[#1B5870]">
                  اختر مكتب ZR EXPRESS ({offices.length})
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
                    placeholder="ابحث باسم المكتب، البلدية أو العنوان..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pr-9 pl-3 py-2 font-arabic text-sm text-slate-900 focus:border-[#00AEEF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pb-6">
                {renderOfficeItems()}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
