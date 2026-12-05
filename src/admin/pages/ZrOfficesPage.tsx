import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import NumberInput from '../components/NumberInput';
import { useAdminToast } from '../components/Toast';
import { fetchCommunesByWilaya, type CommuneItem } from '../../services/communes';
import {
  bulkInsertZrOffices,
  deleteZrOffice,
  normalizeLocationText,
  upsertZrOffice,
  type UpsertZrOfficeInput,
} from '../../services/zrOffices';
import type { DeliveryRate, ZrOffice } from '../../types/store';

interface ZrOfficesPageProps {
  offices: ZrOffice[];
  rates: DeliveryRate[];
  onRefresh: () => Promise<void>;
}

const DEFAULT_OFFICE_TYPES = ['Hub', 'Centre de tri', 'Stopdesk'];

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

interface CsvPreviewRow {
  lineNumber: number;
  raw: string[];
  valid: boolean;
  errors: string[];
  parsed?: Omit<UpsertZrOfficeInput, 'id'>;
}

export default function ZrOfficesPage({
  offices,
  rates,
  onRefresh,
}: ZrOfficesPageProps) {
  const { showToast } = useAdminToast();
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [wilayaFilter, setWilayaFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [pickupFilter, setPickupFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [busy, setBusy] = useState(false);

  // Add/Edit Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingOffice, setEditingOffice] = useState<ZrOffice | null>(null);
  const [formWilaya, setFormWilaya] = useState<number>(16);
  const [formName, setFormName] = useState('');
  const [formNameAr, setFormNameAr] = useState('');
  const [formType, setFormType] = useState('Hub');
  const [formPickup, setFormPickup] = useState(true);
  const [formCommune, setFormCommune] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formPostalCode, setFormPostalCode] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formHours, setFormHours] = useState('08:00-18:00');
  const [formActive, setFormActive] = useState(true);
  const [formSortOrder, setFormSortOrder] = useState<number>(0);
  const [formCommunes, setFormCommunes] = useState<CommuneItem[]>([]);
  const [formCommunesLoading, setFormCommunesLoading] = useState(false);
  const [savingForm, setSavingForm] = useState(false);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<ZrOffice | null>(null);

  // CSV Import Preview Modal
  const [csvPreviewRows, setCsvPreviewRows] = useState<CsvPreviewRow[] | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  useEffect(() => {
    if (!formOpen) return;
    let active = true;
    setFormCommunesLoading(true);
    fetchCommunesByWilaya(formWilaya)
      .then((res) => {
        if (active) setFormCommunes(res.communes);
      })
      .finally(() => {
        if (active) setFormCommunesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [formOpen, formWilaya]);

  const wilayaNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of rates) {
      map.set(Number(r.wilaya_code), r.wilaya_name);
    }
    return map;
  }, [rates]);

  const officeTypes = useMemo(() => {
    const set = new Set<string>(DEFAULT_OFFICE_TYPES);
    for (const o of offices) {
      if (o.office_type?.trim()) set.add(o.office_type.trim());
    }
    return Array.from(set);
  }, [offices]);

  const wilayaCounts = useMemo(() => {
    const map = new Map<number, { total: number; activePickup: number }>();
    for (const o of offices) {
      const code = Number(o.wilaya_code);
      const cur = map.get(code) || { total: 0, activePickup: 0 };
      cur.total += 1;
      if (o.active && o.pickup) cur.activePickup += 1;
      map.set(code, cur);
    }
    return map;
  }, [offices]);

  const wilayasMissingOffices = useMemo(() => {
    return rates.filter((r) => {
      if (!r.enabled || r.desk_price <= 0) return false;
      const cnt = wilayaCounts.get(Number(r.wilaya_code))?.activePickup || 0;
      return cnt === 0;
    });
  }, [rates, wilayaCounts]);

  const filteredOffices = useMemo(() => {
    const q = normalizeLocationText(search);
    return offices
      .filter((o) => {
        if (wilayaFilter !== 'all' && Number(o.wilaya_code) !== Number(wilayaFilter)) {
          return false;
        }
        if (typeFilter !== 'all' && (o.office_type || '') !== typeFilter) {
          return false;
        }
        if (pickupFilter === 'yes' && !o.pickup) return false;
        if (pickupFilter === 'no' && o.pickup) return false;
        if (activeFilter === 'active' && !o.active) return false;
        if (activeFilter === 'inactive' && o.active) return false;
        if (q) {
          const wName = normalizeLocationText(wilayaNameMap.get(Number(o.wilaya_code)) || '');
          const hit =
            normalizeLocationText(o.name).includes(q) ||
            normalizeLocationText(o.name_ar || '').includes(q) ||
            normalizeLocationText(o.commune).includes(q) ||
            normalizeLocationText(o.address || '').includes(q) ||
            normalizeLocationText(o.postal_code || '').includes(q) ||
            normalizeLocationText(o.phone || '').includes(q) ||
            wName.includes(q) ||
            String(o.wilaya_code).includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          a.wilaya_code - b.wilaya_code ||
          (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
          a.name.localeCompare(b.name, 'fr')
      );
  }, [offices, wilayaFilter, typeFilter, pickupFilter, activeFilter, search, wilayaNameMap]);

  const openAdd = () => {
    setEditingOffice(null);
    setFormWilaya(
      wilayaFilter !== 'all'
        ? Number(wilayaFilter)
        : Number(rates.find((r) => r.enabled)?.wilaya_code || 16)
    );
    setFormName('');
    setFormNameAr('');
    setFormType('Hub');
    setFormPickup(true);
    setFormCommune('');
    setFormAddress('');
    setFormPostalCode('');
    setFormPhone('');
    setFormHours('08:00-18:00');
    setFormActive(true);
    setFormSortOrder(offices.length + 1);
    setFormOpen(true);
  };

  const openEdit = (office: ZrOffice) => {
    setEditingOffice(office);
    setFormWilaya(Number(office.wilaya_code));
    setFormName(office.name || '');
    setFormNameAr(office.name_ar || '');
    setFormType(office.office_type || 'Hub');
    setFormPickup(Boolean(office.pickup));
    setFormCommune(office.commune || '');
    setFormAddress(office.address || '');
    setFormPostalCode(office.postal_code || '');
    setFormPhone(office.phone || '');
    setFormHours(office.hours || '08:00-18:00');
    setFormActive(office.active !== false);
    setFormSortOrder(Number(office.sort_order ?? 0));
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCommune.trim()) {
      showToast('error', 'يرجى إدخال اسم المكتب والبلدية');
      return;
    }
    setSavingForm(true);
    try {
      await upsertZrOffice({
        id: editingOffice?.id,
        wilaya_code: formWilaya,
        name: formName,
        name_ar: formNameAr || null,
        office_type: formType || 'Hub',
        pickup: formPickup,
        commune: formCommune,
        address: formAddress || null,
        postal_code: formPostalCode || null,
        phone: formPhone || null,
        hours: formHours || '08:00-18:00',
        active: formActive,
        sort_order: formSortOrder,
      });
      await onRefresh();
      setFormOpen(false);
      showToast('success', editingOffice ? 'تم تحديث المكتب بنجاح' : 'تمت إضافة المكتب بنجاح');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حفظ المكتب');
    } finally {
      setSavingForm(false);
    }
  };

  const handleQuickToggle = async (
    office: ZrOffice,
    field: 'active' | 'pickup'
  ) => {
    setBusy(true);
    try {
      await upsertZrOffice({
        id: office.id,
        wilaya_code: office.wilaya_code,
        name: office.name,
        name_ar: office.name_ar,
        office_type: office.office_type,
        pickup: field === 'pickup' ? !office.pickup : office.pickup,
        commune: office.commune,
        address: office.address,
        postal_code: office.postal_code,
        phone: office.phone,
        hours: office.hours,
        active: field === 'active' ? !office.active : office.active,
        sort_order: office.sort_order,
      });
      await onRefresh();
      showToast('success', 'تم تحديث حالة المكتب');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث المكتب');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteZrOffice(deleteTarget.id, deleteTarget.wilaya_code);
      await onRefresh();
      setDeleteTarget(null);
      showToast('success', 'تم حذف المكتب بنجاح');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حذف المكتب');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const esc = (v: string | null | undefined) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      'wilaya_code,name,office_type,pickup,commune,address,postal_code,phone,hours',
    ];
    for (const o of filteredOffices) {
      lines.push(
        [
          o.wilaya_code,
          esc(o.name),
          esc(o.office_type || 'Hub'),
          o.pickup ? 'yes' : 'no',
          esc(o.commune),
          esc(o.address || ''),
          esc(o.postal_code || ''),
          esc(o.phone || ''),
          esc(o.hours || ''),
        ].join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zr-express-offices.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseCsvLines(text);
      if (rows.length < 2) {
        showToast('error', 'الملف لا يحتوي على صفوف بيانات');
        return;
      }

      const headers = rows[0].map((h) => h.toLowerCase().trim());
      const colIndex = (key: string, fallbackIdx: number) => {
        const found = headers.indexOf(key);
        return found !== -1 ? found : fallbackIdx;
      };

      const iWilaya = colIndex('wilaya_code', 0);
      const iName = colIndex('name', 1);
      const iType = colIndex('office_type', 2);
      const iPickup = colIndex('pickup', 3);
      const iCommune = colIndex('commune', 4);
      const iAddress = colIndex('address', 5);
      const iPostal = colIndex('postal_code', 6);
      const iPhone = colIndex('phone', 7);
      const iHours = colIndex('hours', 8);

      const preview: CsvPreviewRow[] = rows.slice(1).map((cols, idx) => {
        const lineNumber = idx + 2;
        const errors: string[] = [];
        const rawWilaya = (cols[iWilaya] || '').trim();
        const wilayaNum = Number(rawWilaya);
        if (!rawWilaya || Number.isNaN(wilayaNum) || wilayaNum < 1 || wilayaNum > 58) {
          errors.push('رمز الولاية غير صالح');
        }

        const name = (cols[iName] || '').trim();
        if (!name) errors.push('اسم المكتب مطلوب');

        const officeType = (cols[iType] || '').trim() || 'Hub';
        const rawPickup = (cols[iPickup] || '').trim().toLowerCase();
        let pickupVal = true;
        if (rawPickup === 'yes' || rawPickup === 'true' || rawPickup === '1') {
          pickupVal = true;
        } else if (rawPickup === 'no' || rawPickup === 'false' || rawPickup === '0') {
          pickupVal = false;
        } else {
          errors.push('قيمة pickup يجب أن تكون yes أو no');
        }

        const commune = (cols[iCommune] || '').trim();
        if (!commune) errors.push('البلدية مطلوبة');

        const address = (cols[iAddress] || '').trim();
        const postalCode = (cols[iPostal] || '').trim();
        const phone = (cols[iPhone] || '').trim();
        const hours = (cols[iHours] || '').trim() || '08:00-18:00';

        const valid = errors.length === 0;
        return {
          lineNumber,
          raw: cols,
          valid,
          errors,
          parsed: valid
            ? {
                wilaya_code: wilayaNum,
                name,
                office_type: officeType,
                pickup: pickupVal,
                commune,
                address: address || null,
                postal_code: postalCode || null,
                phone: phone || null,
                hours,
                active: true,
                sort_order: idx + 1,
              }
            : undefined,
        };
      });

      setCsvPreviewRows(preview);
    } catch {
      showToast('error', 'تعذر قراءة ملف CSV');
    }
  };

  const handleConfirmCsvImport = async () => {
    if (!csvPreviewRows) return;
    const validRows = csvPreviewRows
      .filter((r) => r.valid && r.parsed)
      .map((r) => r.parsed!);
    if (validRows.length === 0) {
      showToast('error', 'لا توجد صفوف صالحة للاستيراد');
      return;
    }
    setImportingCsv(true);
    try {
      const insertedCount = await bulkInsertZrOffices(validRows);
      await onRefresh();
      setCsvPreviewRows(null);
      showToast('success', `تم استيراد ${insertedCount} مكتب بنجاح`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حفظ المكاتب المستوردة');
    } finally {
      setImportingCsv(false);
    }
  };

  return (
    <div dir="rtl" className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[#00AEEF]" />
          <h2 className="font-arabic text-xl font-bold text-[#1B5870]">
            مكاتب ZR EXPRESS ({offices.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00AEEF] px-4 py-2 font-arabic text-xs text-white shadow-xs hover:brightness-105 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة مكتب</span>
          </button>

          <input
            ref={csvInputRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => {
              void handleCsvFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-arabic text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>استيراد CSV</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-arabic text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير CSV</span>
          </button>
        </div>
      </div>

      {/* Warning banner for wilayas that have desk_price > 0 but no active pickup office */}
      {wilayasMissingOffices.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-arabic text-xs font-bold">
              ولايات لها سعر مكتب (&gt; 0) ولكن بدون مكتب نشط متاح للزبائن ({wilayasMissingOffices.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {wilayasMissingOffices.map((r) => (
              <button
                key={r.wilaya_code}
                type="button"
                onClick={() => setWilayaFilter(String(r.wilaya_code))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-arabic text-[11px] text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <span>
                  {r.wilaya_code} - {r.wilaya_name}
                </span>
                <span className="rounded bg-red-100 px-1.5 py-0.5 font-arabic text-[10px] font-bold text-[#E03A3E]">
                  بدون مكتب
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2.5">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم المكتب، البلدية، العنوان، الرمز البريدي، أو الهاتف..."
            className="w-full min-h-[40px] rounded-xl border border-slate-200 pr-9 pl-3 py-1.5 font-arabic text-sm"
          />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <select
            value={wilayaFilter}
            onChange={(e) => setWilayaFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-2.5 py-2 font-arabic text-xs bg-white"
          >
            <option value="all">كل الولايات ({offices.length})</option>
            {rates.map((r) => {
              const cnt = wilayaCounts.get(Number(r.wilaya_code)) || {
                total: 0,
                activePickup: 0,
              };
              const missingDeskOffice = r.enabled && r.desk_price > 0 && cnt.activePickup === 0;
              return (
                <option key={r.wilaya_code} value={String(r.wilaya_code)}>
                  {r.wilaya_code} - {r.wilaya_name} ({cnt.total}
                  {missingDeskOffice ? ' · بدون مكتب' : ''})
                </option>
              );
            })}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-2.5 py-2 font-latin text-xs bg-white"
          >
            <option value="all">كل الأنواع (Office Type)</option>
            {officeTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={pickupFilter}
            onChange={(e) => setPickupFilter(e.target.value as 'all' | 'yes' | 'no')}
            className="rounded-xl border border-slate-200 px-2.5 py-2 font-arabic text-xs bg-white"
          >
            <option value="all">متاح للزبائن: الكل</option>
            <option value="yes">متاح للزبائن (Pickup = نعم)</option>
            <option value="no">غير متاح للزبائن (Pickup = لا)</option>
          </select>

          <select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="rounded-xl border border-slate-200 px-2.5 py-2 font-arabic text-xs bg-white"
          >
            <option value="all">الحالة: الكل</option>
            <option value="active">نشط فقط</option>
            <option value="inactive">معطل فقط</option>
          </select>
        </div>

        {/* Per-wilaya counts & "بدون مكتب" quick pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 border-t border-slate-100">
          {rates
            .filter((r) => r.enabled)
            .map((r) => {
              const cnt = wilayaCounts.get(Number(r.wilaya_code)) || {
                total: 0,
                activePickup: 0,
              };
              const missingOffice = r.desk_price > 0 && cnt.activePickup === 0;
              const isSelected = wilayaFilter === String(r.wilaya_code);
              return (
                <button
                  key={r.wilaya_code}
                  type="button"
                  onClick={() =>
                    setWilayaFilter(isSelected ? 'all' : String(r.wilaya_code))
                  }
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition cursor-pointer ${
                    isSelected
                      ? 'border-[#00AEEF] bg-[#EBF7FD] text-[#1B5870] font-bold'
                      : missingOffice
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-arabic">
                    {r.wilaya_code} {r.wilaya_name}
                  </span>
                  <span className="font-latin font-bold text-[#00AEEF]">{cnt.total}</span>
                  {missingOffice && (
                    <span className="rounded bg-red-100 px-1 py-0.5 font-arabic text-[9.5px] font-bold text-[#E03A3E]">
                      بدون مكتب
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* Results List */}
      {filteredOffices.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 py-12 text-center space-y-2">
          <p className="font-arabic text-sm text-slate-400">
            لا توجد مكاتب مطابقة للبحث الحالي
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1 rounded-xl bg-[#00AEEF] px-4 py-2 font-arabic text-xs text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>إضافة مكتب جديد</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredOffices.map((o) => (
              <div
                key={o.id}
                className={`rounded-2xl border bg-white p-3.5 space-y-2 shadow-xs ${
                  !o.active ? 'opacity-65 border-slate-200' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-latin text-sm font-bold text-slate-900">{o.name}</p>
                    {o.name_ar && (
                      <p className="font-arabic text-xs text-[#1B5870]">{o.name_ar}</p>
                    )}
                    <p className="font-arabic text-[11px] text-slate-500 mt-0.5">
                      {o.wilaya_code} - {wilayaNameMap.get(Number(o.wilaya_code)) || ''} · {o.commune}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-latin text-[10.5px] text-slate-700">
                    {o.office_type || 'Hub'}
                  </span>
                </div>

                {(o.address || o.postal_code) && (
                  <p className="font-arabic text-xs text-slate-600">
                    {o.address}
                    {o.postal_code && (
                      <span dir="ltr" className="mr-1 font-latin text-[11px] text-slate-400">
                        ({o.postal_code})
                      </span>
                    )}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {o.phone && (
                    <a
                      href={`tel:${o.phone}`}
                      dir="ltr"
                      className="inline-flex items-center gap-1 font-latin text-[#00AEEF]"
                    >
                      <Phone className="h-3 w-3" />
                      <span>{o.phone}</span>
                    </a>
                  )}
                  {o.hours && (
                    <span dir="ltr" className="inline-flex items-center gap-1 font-latin text-slate-500">
                      <Clock className="h-3 w-3" />
                      <span>{o.hours}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 font-arabic text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={o.pickup}
                        disabled={busy}
                        onChange={() => void handleQuickToggle(o, 'pickup')}
                        className="h-4 w-4 accent-[#00AEEF] cursor-pointer"
                      />
                      <span>متاح للزبائن</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-arabic text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={o.active}
                        disabled={busy}
                        onChange={() => void handleQuickToggle(o, 'active')}
                        className="h-4 w-4 accent-[#2DBE3C] cursor-pointer"
                      />
                      <span>نشط</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(o)}
                      aria-label="تعديل"
                      className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-[#EBF7FD] hover:text-[#00AEEF] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(o)}
                      aria-label="حذف"
                      className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-slate-600 font-arabic text-xs">
                <tr>
                  <th className="p-3">الولاية</th>
                  <th className="p-3">المكتب</th>
                  <th className="p-3">النوع</th>
                  <th className="p-3">البلدية والعنوان</th>
                  <th className="p-3">الهاتف والساعات</th>
                  <th className="p-3 text-center">متاح للزبائن</th>
                  <th className="p-3 text-center">نشط</th>
                  <th className="p-3 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOffices.map((o) => (
                  <tr
                    key={o.id}
                    className={`hover:bg-[#F7FBFE] ${!o.active ? 'opacity-55' : ''}`}
                  >
                    <td className="p-3 font-arabic text-xs text-slate-600 whitespace-nowrap">
                      {o.wilaya_code} - {wilayaNameMap.get(Number(o.wilaya_code)) || ''}
                    </td>
                    <td className="p-3">
                      <p className="font-latin text-xs font-bold text-slate-900">{o.name}</p>
                      {o.name_ar && (
                        <p className="font-arabic text-[11px] text-[#1B5870]">{o.name_ar}</p>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-latin text-[11px] text-slate-700">
                        {o.office_type || 'Hub'}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-slate-600">
                      <p className="font-arabic font-semibold text-[#1B5870] inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-[#00AEEF]" />
                        <span>{o.commune}</span>
                        {o.postal_code && (
                          <span dir="ltr" className="font-latin text-[10.5px] text-slate-400">
                            ({o.postal_code})
                          </span>
                        )}
                      </p>
                      {o.address && <p className="font-arabic text-[11px] text-slate-500">{o.address}</p>}
                    </td>
                    <td className="p-3 text-xs text-slate-600 whitespace-nowrap">
                      {o.phone && (
                        <a
                          href={`tel:${o.phone}`}
                          dir="ltr"
                          className="block font-latin text-[11px] text-[#00AEEF] text-right hover:underline"
                        >
                          {o.phone}
                        </a>
                      )}
                      {o.hours && (
                        <p dir="ltr" className="font-latin text-[10.5px] text-slate-400 text-right">
                          {o.hours}
                        </p>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={o.pickup}
                        disabled={busy}
                        onChange={() => void handleQuickToggle(o, 'pickup')}
                        aria-label="متاح للزبائن"
                        className="h-4 w-4 accent-[#00AEEF] cursor-pointer"
                      />
                    </td>
                    <td className="p-3 text-center">
                      <input
                        type="checkbox"
                        checked={o.active}
                        disabled={busy}
                        onChange={() => void handleQuickToggle(o, 'active')}
                        aria-label="نشط"
                        className="h-4 w-4 accent-[#2DBE3C] cursor-pointer"
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(o)}
                          aria-label="تعديل"
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-[#EBF7FD] hover:text-[#00AEEF] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(o)}
                          aria-label="حذف"
                          className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Add / Edit Office Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setFormOpen(false)}
        >
          <form
            dir="rtl"
            onSubmit={handleSaveForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-arabic text-base font-bold text-[#1B5870] flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-[#00AEEF]" />
                <span>{editingOffice ? 'تعديل مكتب ZR EXPRESS' : 'إضافة مكتب ZR EXPRESS جديد'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  الولاية <span className="text-red-500">*</span>
                </label>
                <select
                  value={formWilaya}
                  onChange={(e) => {
                    setFormWilaya(Number(e.target.value));
                    setFormCommune('');
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-arabic text-xs"
                >
                  {rates.map((r) => (
                    <option key={r.wilaya_code} value={r.wilaya_code}>
                      {r.wilaya_code} - {r.wilaya_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  نوع المكتب
                </label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-latin text-xs"
                >
                  {officeTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  اسم المكتب (لاتيني) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Hub Kouba 16"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 font-latin text-sm text-left"
                />
              </div>
              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  الاسم بالعربية (اختياري)
                </label>
                <input
                  type="text"
                  value={formNameAr}
                  onChange={(e) => setFormNameAr(e.target.value)}
                  placeholder="مكتب القبة"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 font-arabic text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-arabic text-xs text-slate-600 mb-1">
                البلدية <span className="text-red-500">*</span>
              </label>
              {formCommunes.length > 0 && (
                <select
                  value={formCommunes.some((c) => c.name === formCommune) ? formCommune : ''}
                  onChange={(e) => {
                    if (e.target.value) setFormCommune(e.target.value);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-arabic text-xs mb-1.5"
                >
                  <option value="">
                    {formCommunesLoading ? 'جاري تحميل البلديات...' : 'اختر البلدية من القائمة...'}
                  </option>
                  {formCommunes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} {c.name_ar ? `(${c.name_ar})` : ''}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                value={formCommune}
                onChange={(e) => setFormCommune(e.target.value)}
                placeholder="اسم البلدية..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 font-arabic text-sm"
              />
            </div>

            <div>
              <label className="block font-arabic text-xs text-slate-600 mb-1">
                العنوان
              </label>
              <input
                type="text"
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                placeholder="الشارع، الحي..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 font-arabic text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  الرمز البريدي
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={formPostalCode}
                  onChange={(e) => setFormPostalCode(e.target.value)}
                  placeholder="16000"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 font-latin text-xs text-left"
                />
              </div>
              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  رقم الهاتف
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="+213..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 font-latin text-xs text-left"
                />
              </div>
              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  أوقات العمل
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={formHours}
                  onChange={(e) => setFormHours(e.target.value)}
                  placeholder="08:00-18:00"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 font-latin text-xs text-left"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center pt-1">
              <div>
                <label className="block font-arabic text-xs text-slate-600 mb-1">
                  الترتيب
                </label>
                <NumberInput
                  min={0}
                  value={formSortOrder}
                  onValueChange={(v) => setFormSortOrder(v ?? 0)}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 px-3 py-1 font-latin text-xs"
                />
              </div>

              <label className="flex items-center gap-2 font-arabic text-xs text-slate-700 cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={formPickup}
                  onChange={(e) => setFormPickup(e.target.checked)}
                  className="h-4 w-4 accent-[#00AEEF]"
                />
                <span>متاح للزبائن (Pickup)</span>
              </label>

              <label className="flex items-center gap-2 font-arabic text-xs text-slate-700 cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="h-4 w-4 accent-[#2DBE3C]"
                />
                <span>نشط</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 font-arabic text-xs text-slate-600 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="rounded-xl bg-[#00AEEF] px-5 py-2 font-arabic text-xs text-white disabled:opacity-50 cursor-pointer"
              >
                {savingForm ? 'جاري الحفظ...' : 'حفظ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Import Preview & Validation Modal */}
      {csvPreviewRows && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
          onClick={() => !importingCsv && setCsvPreviewRows(null)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
              <div>
                <h3 className="font-arabic text-sm sm:text-base font-bold text-[#1B5870]">
                  معاينة والتحقق من استيراد CSV
                </h3>
                <p className="font-arabic text-xs text-slate-500">
                  صالحة:{' '}
                  <strong className="font-latin text-[#2DBE3C]">
                    {csvPreviewRows.filter((r) => r.valid).length}
                  </strong>{' '}
                  · أخطاء:{' '}
                  <strong className="font-latin text-[#E03A3E]">
                    {csvPreviewRows.filter((r) => !r.valid).length}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                disabled={importingCsv}
                onClick={() => setCsvPreviewRows(null)}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-3">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-arabic">
                  <tr>
                    <th className="p-2">السطر</th>
                    <th className="p-2">الحالة</th>
                    <th className="p-2">الولاية</th>
                    <th className="p-2">الاسم</th>
                    <th className="p-2">النوع</th>
                    <th className="p-2">Pickup</th>
                    <th className="p-2">البلدية</th>
                    <th className="p-2">العنوان</th>
                    <th className="p-2">ملاحظة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {csvPreviewRows.map((row) => (
                    <tr
                      key={row.lineNumber}
                      className={row.valid ? 'bg-white' : 'bg-red-50/70'}
                    >
                      <td className="p-2 font-latin">{row.lineNumber}</td>
                      <td className="p-2">
                        {row.valid ? (
                          <span className="inline-flex items-center gap-1 text-[#2DBE3C] font-arabic font-bold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>صالح</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#E03A3E] font-arabic font-bold">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>خطأ</span>
                          </span>
                        )}
                      </td>
                      <td className="p-2 font-latin">{row.raw[0] || '—'}</td>
                      <td className="p-2 font-latin">{row.raw[1] || '—'}</td>
                      <td className="p-2 font-latin">{row.raw[2] || 'Hub'}</td>
                      <td className="p-2 font-latin">{row.raw[3] || '—'}</td>
                      <td className="p-2 font-arabic">{row.raw[4] || '—'}</td>
                      <td className="p-2 font-arabic">{row.raw[5] || '—'}</td>
                      <td className="p-2 font-arabic text-[#E03A3E]">
                        {row.errors.join(' · ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50">
              <button
                type="button"
                disabled={importingCsv}
                onClick={() => setCsvPreviewRows(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-arabic text-xs text-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={
                  importingCsv || csvPreviewRows.filter((r) => r.valid).length === 0
                }
                onClick={() => void handleConfirmCsvImport()}
                className="rounded-xl bg-[#00AEEF] px-5 py-2 font-arabic text-xs text-white disabled:opacity-50 cursor-pointer"
              >
                {importingCsv
                  ? 'جاري الحفظ...'
                  : `حفظ المكاتب الصالحة (${csvPreviewRows.filter((r) => r.valid).length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف مكتب ZR EXPRESS"
        message={`هل أنت متأكد؟ (${deleteTarget?.name || ''})`}
        confirmLabel="حذف"
        cancelLabel="إلغاء"
        danger
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
