import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Download,
  Info,
  Search,
  Truck,
  Upload,
} from 'lucide-react';
import NumberInput from '../components/NumberInput';
import { useAdminToast } from '../components/Toast';
import { updateDeliveryRate } from '../../services/adminService';
import type { DeliveryRate, ZrOffice } from '../../types/store';

interface DeliveryPageProps {
  rates: DeliveryRate[];
  offices: ZrOffice[];
  onRefresh: () => Promise<void>;
}

const SOUTH_CODES = new Set([1, 3, 7, 8, 11, 30, 32, 33, 37, 39, 45, 47, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const PLATEAU_CODES = new Set([4, 5, 12, 14, 17, 19, 20, 26, 28, 34, 38, 40, 41, 43, 46]);

export default function DeliveryPage({ rates, offices, onRefresh }: DeliveryPageProps) {
  const { showToast } = useAdminToast();
  const navigate = useNavigate();
  const csvRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled' | 'no_desk'>('all');
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkHome, setBulkHome] = useState(600);
  const [bulkDesk, setBulkDesk] = useState(400);
  const [bulkReturn, setBulkReturn] = useState(150);
  const [busy, setBusy] = useState(false);

  const officeStatsByWilaya = useMemo(() => {
    const map = new Map<number, { total: number; activePickup: number }>();
    for (const o of offices) {
      const code = Number(o.wilaya_code);
      const prev = map.get(code) || { total: 0, activePickup: 0 };
      prev.total += 1;
      if (o.active && o.pickup) prev.activePickup += 1;
      map.set(code, prev);
    }
    return map;
  }, [offices]);

  const filteredRates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rates.filter((r) => {
      if (
        q &&
        !r.wilaya_name.toLowerCase().includes(q) &&
        !String(r.wilaya_code).includes(q)
      ) {
        return false;
      }
      if (statusFilter === 'enabled') return r.enabled;
      if (statusFilter === 'disabled') return !r.enabled;
      if (statusFilter === 'no_desk') return r.enabled && r.desk_price <= 0;
      return true;
    });
  }, [rates, search, statusFilter]);

  const selectRegion = (region: 'north' | 'plateau' | 'south' | 'all' | 'none') => {
    if (region === 'none') return setSelected([]);
    if (region === 'all') return setSelected(rates.map((r) => r.wilaya_code));
    if (region === 'south') {
      return setSelected(
        rates.filter((r) => SOUTH_CODES.has(Number(r.wilaya_code))).map((r) => r.wilaya_code)
      );
    }
    if (region === 'plateau') {
      return setSelected(
        rates.filter((r) => PLATEAU_CODES.has(Number(r.wilaya_code))).map((r) => r.wilaya_code)
      );
    }
    setSelected(
      rates
        .filter(
          (r) =>
            !SOUTH_CODES.has(Number(r.wilaya_code)) &&
            !PLATEAU_CODES.has(Number(r.wilaya_code))
        )
        .map((r) => r.wilaya_code)
    );
  };

  const applyUniform = async () => {
    if (selected.length === 0) return;
    setBusy(true);
    try {
      const targets = rates.filter((r) => selected.includes(r.wilaya_code));
      await Promise.all(
        targets.map((r) =>
          updateDeliveryRate({
            ...r,
            home_price: bulkHome,
            desk_price: bulkDesk,
            return_price: bulkReturn,
          })
        )
      );
      await onRefresh();
      showToast('success', `تم تطبيق الأسعار على ${targets.length} ولاية`);
    } catch {
      showToast('error', 'تعذر تحديث الأسعار');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const lines = [
      'wilaya_code,wilaya_name,home_price,desk_price,return_price,enabled',
    ];
    for (const r of rates) {
      lines.push(
        `${r.wilaya_code},"${r.wilaya_name}",${r.home_price},${r.desk_price},${r.return_price ?? 0},${r.enabled}`
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zr-express-rates.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).slice(1).filter(Boolean);
    setBusy(true);
    try {
      let updated = 0;
      for (const line of lines) {
        const parts = line.split(',');
        if (parts.length < 4) continue;
        const code = Number(parts[0].trim());
        const existing = rates.find((r) => Number(r.wilaya_code) === code);
        if (!existing) continue;

        // Supports either wilaya_code,wilaya_name,home_price,desk_price,return_price,enabled or older 5-col format
        const hasReturnCol = parts.length >= 6;
        const home = Number(parts[2]);
        const desk = Number(parts[3]);
        const ret = hasReturnCol ? Number(parts[4]) : existing.return_price;
        const enRaw = (hasReturnCol ? parts[5] : parts[4] || 'true').trim().toLowerCase();
        const en = enRaw !== 'false' && enRaw !== '0' && enRaw !== 'no';

        if (!Number.isNaN(home) && !Number.isNaN(desk)) {
          await updateDeliveryRate({
            ...existing,
            home_price: home,
            desk_price: desk,
            return_price: Number.isNaN(ret) ? existing.return_price : ret,
            enabled: en,
          });
          updated++;
        }
      }
      await onRefresh();
      showToast('success', `تم استيراد ${updated} ولاية`);
    } catch {
      showToast('error', 'صيغة CSV غير صالحة');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir="rtl" className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-arabic text-xl font-bold text-[#1B5870] flex items-center gap-2">
          <Truck className="h-5 w-5 text-[#00AEEF]" />
          <span>أسعار التوصيل الرسمية ({rates.length} ولاية)</span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/admin/zr-offices')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EBF7FD] border border-[#8ED8F8] px-3.5 py-2 font-arabic text-xs font-bold text-[#1B5870] hover:bg-[#DCF1FC] cursor-pointer"
          >
            <Building2 className="h-4 w-4 text-[#00AEEF]" />
            <span>مكاتب ZR EXPRESS ({offices.length})</span>
          </button>

          <input
            ref={csvRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => {
              void importCsv(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => csvRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-arabic text-xs text-slate-700 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>استيراد CSV</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-arabic text-xs text-slate-700 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير CSV</span>
          </button>
        </div>
      </div>

      {/* Required Hint Banner */}
      <div className="flex items-center gap-2 rounded-2xl border border-[#8ED8F8] bg-[#F0F9FE] px-4 py-2.5 text-[#1B5870]">
        <Info className="h-4 w-4 text-[#00AEEF] shrink-0" />
        <p className="font-arabic text-xs font-semibold">
          ملاحظة: سعر المكتب = 0 يعني إغلاق التوصيل إلى المكتب · سعر الإرجاع مخصص للإدارة فقط ولا يُحتسب على الزبون.
        </p>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'all', label: `الكل (${rates.length})` },
            { id: 'enabled', label: `مفعلة (${rates.filter((r) => r.enabled).length})` },
            { id: 'disabled', label: `معطلة (${rates.filter((r) => !r.enabled).length})` },
            {
              id: 'no_desk',
              label: `منزل فقط / مكتب = 0 (${rates.filter((r) => r.enabled && r.desk_price <= 0).length})`,
            },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setStatusFilter(pill.id)}
            className={`rounded-xl px-3 py-1.5 font-arabic text-xs border transition cursor-pointer ${
              statusFilter === pill.id
                ? 'border-[#00AEEF] bg-[#EBF7FD] text-[#1B5870] font-bold'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Region shortcuts + Uniform price */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-arabic text-xs text-slate-600">تحديد سريع:</span>
          <button type="button" onClick={() => selectRegion('north')} className="rounded-lg bg-slate-100 px-2.5 py-1 font-arabic text-xs cursor-pointer">الشمال</button>
          <button type="button" onClick={() => selectRegion('plateau')} className="rounded-lg bg-slate-100 px-2.5 py-1 font-arabic text-xs cursor-pointer">الهضاب</button>
          <button type="button" onClick={() => selectRegion('south')} className="rounded-lg bg-slate-100 px-2.5 py-1 font-arabic text-xs cursor-pointer">الجنوب</button>
          <button type="button" onClick={() => selectRegion('all')} className="rounded-lg bg-slate-100 px-2.5 py-1 font-arabic text-xs cursor-pointer">الكل</button>
          <button type="button" onClick={() => selectRegion('none')} className="rounded-lg bg-slate-100 px-2.5 py-1 font-arabic text-xs cursor-pointer">إلغاء التحديد</button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <label className="font-arabic text-xs text-slate-600">للمنزل:</label>
          <NumberInput min={0} value={bulkHome} onValueChange={(v) => setBulkHome(v ?? 0)} className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 font-latin text-xs" />
          <label className="font-arabic text-xs text-slate-600">للمكتب:</label>
          <NumberInput min={0} value={bulkDesk} onValueChange={(v) => setBulkDesk(v ?? 0)} className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 font-latin text-xs" />
          <label className="font-arabic text-xs text-slate-600">سعر الإرجاع:</label>
          <NumberInput min={0} value={bulkReturn} onValueChange={(v) => setBulkReturn(v ?? 0)} className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 font-latin text-xs" />
          <button
            type="button"
            disabled={busy || selected.length === 0}
            onClick={() => void applyUniform()}
            className="rounded-xl bg-[#00AEEF] px-4 py-1.5 font-arabic text-xs text-white disabled:opacity-50 cursor-pointer"
          >
            تطبيق سعر موحّد ({selected.length})
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث باسم الولاية أو الرقم (مثال: 16 أو Alger)..."
          className="w-full rounded-xl border border-slate-200 bg-white pr-9 pl-3 py-2 font-arabic text-sm"
        />
      </div>

      {/* Wilayas Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {filteredRates.map((r) => {
          const isSel = selected.includes(r.wilaya_code);
          const officeStats = officeStatsByWilaya.get(Number(r.wilaya_code)) || {
            total: 0,
            activePickup: 0,
          };
          const missingPickupOffice =
            r.enabled && r.desk_price > 0 && officeStats.activePickup === 0;
          const isAlger = Number(r.wilaya_code) === 16;

          return (
            <div
              key={r.wilaya_code}
              className={`rounded-2xl bg-white border p-3 space-y-2.5 ${
                !r.enabled
                  ? 'border-slate-200 opacity-65'
                  : isSel
                    ? 'border-[#00AEEF] ring-1 ring-[#00AEEF]/30'
                    : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-arabic text-xs font-bold text-[#1B5870] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSel}
                    onChange={(e) =>
                      setSelected((prev) =>
                        e.target.checked
                          ? [...prev, r.wilaya_code]
                          : prev.filter((c) => c !== r.wilaya_code)
                      )
                    }
                  />
                  <span>
                    {r.wilaya_code} - {r.wilaya_name}
                  </span>
                </label>

                <label className="inline-flex items-center gap-1.5 font-arabic text-[10px] text-slate-500 cursor-pointer">
                  <span>{r.enabled ? 'مفعلة' : 'معطلة'}</span>
                  <input
                    type="checkbox"
                    checked={r.enabled}
                    onChange={async (e) => {
                      await updateDeliveryRate({ ...r, enabled: e.target.checked });
                      await onRefresh();
                    }}
                    className="h-4 w-4 accent-[#2DBE3C] cursor-pointer"
                    title="تفعيل الولاية"
                  />
                </label>
              </div>

              {/* Warning Chips */}
              {(isAlger || missingPickupOffice || (r.enabled && r.desk_price === 0)) && (
                <div className="flex flex-wrap gap-1.5">
                  {isAlger && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 border border-amber-300 px-2 py-0.5 font-arabic text-[10.5px] font-bold text-amber-900">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>تحقق من سعر الجزائر</span>
                    </span>
                  )}
                  {missingPickupOffice && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-red-100 border border-red-200 px-2 py-0.5 font-arabic text-[10.5px] font-bold text-[#E03A3E]">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>بدون مكتب متاح للزبائن</span>
                    </span>
                  )}
                  {r.enabled && r.desk_price === 0 && (
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-arabic text-[10px] text-slate-600">
                      توصيل المكتب مغلق (0)
                    </span>
                  )}
                </div>
              )}

              {/* Home, Desk, Return Price Inputs */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="block font-arabic text-[10px] text-slate-500 mb-0.5">
                    للمنزل (DA)
                  </span>
                  <NumberInput
                    min={0}
                    value={r.home_price}
                    onCommit={async (v) => {
                      if (v !== r.home_price) {
                        await updateDeliveryRate({ ...r, home_price: v });
                        await onRefresh();
                        showToast('success', `تم حفظ سعر ${r.wilaya_name}`);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 px-2 py-1 font-latin text-xs"
                  />
                </div>
                <div>
                  <span className="block font-arabic text-[10px] text-slate-500 mb-0.5">
                    للمكتب (DA)
                  </span>
                  <NumberInput
                    min={0}
                    value={r.desk_price}
                    onCommit={async (v) => {
                      if (v !== r.desk_price) {
                        await updateDeliveryRate({ ...r, desk_price: v });
                        await onRefresh();
                        showToast('success', `تم حفظ سعر ${r.wilaya_name}`);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 px-2 py-1 font-latin text-xs"
                  />
                </div>
                <div>
                  <span className="block font-arabic text-[10px] text-slate-500 mb-0.5">
                    سعر الإرجاع (DA)
                  </span>
                  <NumberInput
                    min={0}
                    value={r.return_price ?? 0}
                    onCommit={async (v) => {
                      if (v !== (r.return_price ?? 0)) {
                        await updateDeliveryRate({ ...r, return_price: v });
                        await onRefresh();
                        showToast('success', `تم حفظ سعر الإرجاع لـ ${r.wilaya_name}`);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 px-2 py-1 font-latin text-xs bg-slate-50"
                  />
                </div>
              </div>

              {/* Office summary link */}
              <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
                <span className="font-arabic text-[10.5px] text-slate-500">
                  مكاتب متاحة للزبائن:{' '}
                  <strong className="font-latin text-[#1B5870]">{officeStats.activePickup}</strong>
                  {officeStats.total > officeStats.activePickup && (
                    <span className="text-slate-400"> ({officeStats.total} إجمالي)</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => navigate('/admin/zr-offices')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#F0F9FE] px-2 py-1 font-arabic text-[10.5px] text-[#00AEEF] hover:bg-[#E0F2FE] cursor-pointer"
                >
                  <Building2 className="h-3 w-3" />
                  <span>المكاتب</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
