import React, { useEffect, useMemo, useState } from 'react';
import { Download, Image as ImageIcon, Search, Trash2 } from 'lucide-react';
import {
  deleteOrderAdmin,
  deleteOrdersAdmin,
  updateOrderAdmin,
} from '../../services/adminService';
import { useAdminToast } from '../components/Toast';
import OrderDetailDrawer from '../components/OrderDetailDrawer';
import {
  getOrderCustomImageCount,
  hasNoDeliveryDetails,
  isCustomOrHasImagesOrder,
} from '../utils/orderCustomImages';
import {
  ORDER_STATUS_AR,
  type DeliveryRate,
  type Order,
  type OrderStatus,
  type Product,
  type ProductType,
  type StoreSettings,
  type ZrOffice,
} from '../../types/store';

interface OrdersPageProps {
  orders: Order[];
  products: Product[];
  productTypes: ProductType[];
  deliveryRates: DeliveryRate[];
  zrOffices: ZrOffice[];
  settings: StoreSettings;
  selectedOrder: Order | null;
  onSelectOrder: (o: Order | null) => void;
  onRefresh: () => Promise<void>;
}

const STATUSES: OrderStatus[] = [
  'new',
  'confirmed',
  'shipped',
  'delivered',
  'returned',
  'cancelled',
];

export default function OrdersPage({
  orders,
  products,
  productTypes,
  deliveryRates,
  zrOffices,
  settings,
  selectedOrder,
  onSelectOrder,
  onRefresh,
}: OrdersPageProps) {
  const { showToast } = useAdminToast();
  const [search, setSearch] = useState('');
  const [statusF, setStatusF] = useState<'all' | OrderStatus>('all');
  const [wilayaF, setWilayaF] = useState('all');
  const [deliveryF, setDeliveryF] = useState<'all' | 'home' | 'desk'>('all');
  const [couponF, setCouponF] = useState<'all' | 'yes' | 'no'>('all');
  const [customOnly, setCustomOnly] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmRowDeleteId, setConfirmRowDeleteId] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const currency = settings.currency_label || 'DA';

  useEffect(() => {
    const idSet = new Set(orders.map((o) => o.id));
    setSelectedIds((prev) => prev.filter((id) => idSet.has(id)));
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (
        q &&
        !o.customer_name.toLowerCase().includes(q) &&
        !o.phone.includes(q) &&
        !o.order_number.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (customOnly && !isCustomOrHasImagesOrder(o)) return false;
      if (statusF !== 'all' && o.status !== statusF) return false;
      if (wilayaF !== 'all' && String(o.wilaya_code) !== wilayaF) return false;
      if (deliveryF !== 'all' && o.delivery_type !== deliveryF) return false;
      if (couponF === 'yes' && !o.coupon_code) return false;
      if (couponF === 'no' && o.coupon_code) return false;
      const d = o.created_at.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [orders, search, customOnly, statusF, wilayaF, deliveryF, couponF, dateFrom, dateTo]);

  const officeById = useMemo(() => {
    const map = new Map<string, ZrOffice>();
    for (const o of zrOffices) {
      map.set(o.id, o);
    }
    return map;
  }, [zrOffices]);

  const exportCsv = () => {
    const esc = (v: string | null | undefined) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      'order_number,is_custom,customer_name,phone,wilaya,commune,delivery_type,office_name,office_phone,subtotal,discount,coupon,delivery_fee,total,status,date',
    ];
    for (const o of filtered) {
      const office =
        o.delivery_type === 'desk' && o.desk_office_id
          ? officeById.get(o.desk_office_id)
          : undefined;
      const officeName =
        o.delivery_type === 'desk' ? office?.name || o.desk_name || '' : '';
      const officePhone = o.delivery_type === 'desk' ? office?.phone || '' : '';
      rows.push(
        `${o.order_number},${o.is_custom ? 'yes' : 'no'},${esc(o.customer_name)},${o.phone},${esc(o.wilaya_name)},${esc(o.commune)},${o.delivery_type},${esc(officeName)},${esc(officePhone)},${o.subtotal},${o.discount || 0},${o.coupon_code || ''},${o.delivery_fee},${o.total},${o.status},${o.created_at.slice(0, 10)}`
      );
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mugiwara-orders.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((o) => selectedIds.includes(o.id));

  const toggleSelectAllFiltered = () => {
    setConfirmBulkDelete(false);
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((o) => o.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...filtered.map((o) => o.id)])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRowStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    setBusyOrderId(order.id);
    try {
      if (nextStatus === 'confirmed') {
        await deleteOrderAdmin(order.id);
        if (selectedOrder?.id === order.id) onSelectOrder(null);
        await onRefresh();
        showToast('success', 'تم تأكيد الطلب وحذفه تلقائياً');
        return;
      }
      await updateOrderAdmin(order.id, { status: nextStatus });
      if (selectedOrder?.id === order.id) {
        onSelectOrder({ ...order, status: nextStatus });
      }
      await onRefresh();
      showToast('success', 'تم تحديث حالة الطلب');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث الطلب');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRowDelete = async (orderId: string) => {
    setBusyOrderId(orderId);
    try {
      await deleteOrderAdmin(orderId);
      if (selectedOrder?.id === orderId) onSelectOrder(null);
      setConfirmRowDeleteId(null);
      await onRefresh();
      showToast('success', 'تم حذف الطلب بنجاح');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حذف الطلب');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkDeleting(true);
    try {
      await deleteOrdersAdmin(selectedIds);
      if (selectedOrder && selectedIds.includes(selectedOrder.id)) {
        onSelectOrder(null);
      }
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      await onRefresh();
      showToast('success', 'تم حذف الطلبات المحددة بنجاح');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حذف الطلبات');
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleDeleteAllFiltered = async () => {
    if (filtered.length === 0) return;
    setBulkDeleting(true);
    try {
      const ids = filtered.map((o) => o.id);
      await deleteOrdersAdmin(ids);
      if (selectedOrder && ids.includes(selectedOrder.id)) {
        onSelectOrder(null);
      }
      setSelectedIds([]);
      setConfirmDeleteAll(false);
      await onRefresh();
      showToast('success', 'تم حذف جميع الطلبات المعروضة بنجاح');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حذف الطلبات');
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-arabic text-xl font-bold text-[#1B5870]">
          إدارة الطلبات ({filtered.length})
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 &&
            (confirmBulkDelete ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5">
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => void handleBulkDelete()}
                  className="rounded-lg bg-[#E03A3E] px-2.5 py-1 font-arabic text-xs text-white cursor-pointer disabled:opacity-60"
                >
                  {bulkDeleting ? 'جاري الحذف...' : `تأكيد حذف (${selectedIds.length})`}
                </button>
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => setConfirmBulkDelete(false)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-arabic text-xs text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAll(false);
                  setConfirmBulkDelete(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E03A3E] px-3.5 py-2 font-arabic text-xs text-white cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>حذف المحدد ({selectedIds.length})</span>
              </button>
            ))}

          {filtered.length > 0 &&
            (confirmDeleteAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5">
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => void handleDeleteAllFiltered()}
                  className="rounded-lg bg-[#E03A3E] px-2.5 py-1 font-arabic text-xs text-white cursor-pointer disabled:opacity-60"
                >
                  {bulkDeleting ? 'جاري الحذف...' : `تأكيد حذف الكل (${filtered.length})`}
                </button>
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => setConfirmDeleteAll(false)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-arabic text-xs text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmBulkDelete(false);
                  setConfirmDeleteAll(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-arabic text-xs text-[#E03A3E] hover:bg-red-100 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>حذف الكل</span>
              </button>
            ))}

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-arabic text-xs text-slate-700 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>تصدير CSV</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم الطلب، اسم العميل، أو رقم الهاتف..."
              className="w-full rounded-xl border border-slate-200 pr-9 pl-3 py-2 font-arabic text-sm"
            />
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={customOnly}
              onChange={(e) => setCustomOnly(e.target.checked)}
              className="h-4 w-4 accent-[#00AEEF] rounded cursor-pointer"
            />
            <span className="font-arabic text-xs font-semibold text-[#1B5870]">
              الطلبات المخصصة فقط
            </span>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <select
            value={statusF}
            onChange={(e) => setStatusF(e.target.value as 'all' | OrderStatus)}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 font-arabic text-xs"
          >
            <option value="all">كل الحالات</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS_AR[s]}
              </option>
            ))}
          </select>
          <select
            value={wilayaF}
            onChange={(e) => setWilayaF(e.target.value)}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 font-arabic text-xs"
          >
            <option value="all">كل الولايات</option>
            {deliveryRates.map((r) => (
              <option key={r.wilaya_code} value={String(r.wilaya_code)}>
                {r.wilaya_code} - {r.wilaya_name}
              </option>
            ))}
          </select>
          <select
            value={deliveryF}
            onChange={(e) => setDeliveryF(e.target.value as 'all' | 'home' | 'desk')}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 font-arabic text-xs"
          >
            <option value="all">كل التوصيل</option>
            <option value="home">للمنزل</option>
            <option value="desk">مكتب ZR</option>
          </select>
          <select
            value={couponF}
            onChange={(e) => setCouponF(e.target.value as 'all' | 'yes' | 'no')}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 font-arabic text-xs"
          >
            <option value="all">الكوبونات: الكل</option>
            <option value="yes">استخدم كوبون</option>
            <option value="no">بدون كوبون</option>
          </select>
          <input
            type="date"
            dir="ltr"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 font-latin text-xs"
          />
          <input
            type="date"
            dir="ltr"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 font-latin text-xs"
          />
        </div>
      </div>

      {/* Orders list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 py-12 text-center font-arabic text-sm text-slate-400">
          لا توجد طلبات حالياً
        </div>
      ) : (
        <>
          {/* Mobile Cards View (actions always visible without horizontal scroll) */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((o) => {
              const imgCount = getOrderCustomImageCount(o);
              const isChecked = selectedIds.includes(o.id);
              const isBusy = busyOrderId === o.id;
              return (
                <div
                  key={o.id}
                  onClick={() => onSelectOrder(o)}
                  className={`rounded-2xl border bg-white p-3.5 shadow-xs space-y-2.5 cursor-pointer ${
                    isChecked ? 'border-[#00AEEF] bg-[#F0F9FE]' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelectOne(o.id)}
                        aria-label={`تحديد الطلب ${o.order_number}`}
                        className="h-4 w-4 accent-[#00AEEF] rounded cursor-pointer shrink-0"
                      />
                      <span dir="ltr" className="font-latin text-xs text-[#00AEEF] truncate">
                        {o.order_number}
                      </span>
                      {o.is_custom && (
                        <span className="rounded-md bg-purple-100 px-1.5 py-0.5 font-arabic text-[10px] font-bold text-purple-800 shrink-0">
                          طلب مخصص
                        </span>
                      )}
                      {imgCount > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[#EBF7FD] px-1.5 py-0.5 font-arabic text-[10px] font-semibold text-[#1B5870] shrink-0">
                          <ImageIcon className="h-2.5 w-2.5 text-[#00AEEF]" />
                          <span>{imgCount}</span>
                        </span>
                      )}
                    </div>
                    <span dir="ltr" className="font-latin text-xs font-bold text-slate-900 tabular-nums shrink-0">
                      {o.total} {currency}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-arabic font-bold text-slate-800 truncate">{o.customer_name}</p>
                      <p dir="ltr" className="font-latin text-[11px] text-slate-500 text-right">
                        {o.phone}
                      </p>
                    </div>
                    <span className="font-arabic text-[11px] text-slate-500 shrink-0">
                      {hasNoDeliveryDetails(o) ? 'بدون بيانات توصيل' : o.wilaya_name}
                    </span>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={o.status}
                      disabled={isBusy}
                      onChange={(e) => void handleRowStatusChange(o, e.target.value as OrderStatus)}
                      className="rounded-full border border-[#8ED8F8] bg-[#EBF7FD] px-2.5 py-1 font-arabic text-[11px] text-[#1B5870] cursor-pointer disabled:opacity-50"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s === 'confirmed' ? `${ORDER_STATUS_AR[s]} (حذف)` : ORDER_STATUS_AR[s]}
                        </option>
                      ))}
                    </select>

                    {confirmRowDeleteId === o.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRowDelete(o.id)}
                          className="rounded-lg bg-[#E03A3E] px-2.5 py-1 font-arabic text-[11px] text-white cursor-pointer disabled:opacity-50"
                        >
                          تأكيد الحذف
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmRowDeleteId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-arabic text-[11px] text-slate-600 cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmRowDeleteId(o.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-arabic text-[11px] text-[#E03A3E] hover:bg-red-100 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block rounded-2xl bg-white border border-slate-200 overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-slate-600 font-arabic text-xs">
                <tr>
                  <th className="p-3 w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      aria-label="تحديد الكل"
                      className="h-4 w-4 accent-[#00AEEF] rounded cursor-pointer"
                    />
                  </th>
                  <th className="p-3">الطلب</th>
                  <th className="p-3">العميل</th>
                  <th className="p-3">الولاية</th>
                  <th className="p-3">الكوبون</th>
                  <th className="p-3">المجموع</th>
                  <th className="p-3">الحالة</th>
                  <th className="p-3">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((o) => {
                  const imgCount = getOrderCustomImageCount(o);
                  const isChecked = selectedIds.includes(o.id);
                  const isBusy = busyOrderId === o.id;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => onSelectOrder(o)}
                      className={`hover:bg-[#F7FBFE] cursor-pointer ${isChecked ? 'bg-[#F0F9FE]' : ''}`}
                    >
                      <td className="p-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(o.id)}
                          aria-label={`تحديد الطلب ${o.order_number}`}
                          className="h-4 w-4 accent-[#00AEEF] rounded cursor-pointer"
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span dir="ltr" className="font-latin text-xs text-[#00AEEF]">
                            {o.order_number}
                          </span>
                          {o.is_custom && (
                            <span className="rounded-md bg-purple-100 px-1.5 py-0.5 font-arabic text-[10px] font-bold text-purple-800">
                              طلب مخصص
                            </span>
                          )}
                          {imgCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-[#EBF7FD] px-1.5 py-0.5 font-arabic text-[10px] font-semibold text-[#1B5870]">
                              <ImageIcon className="h-2.5 w-2.5 text-[#00AEEF]" />
                              <span>{imgCount} صور</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <p className="font-arabic text-xs text-slate-800 font-bold">
                          {o.customer_name}
                        </p>
                        <p dir="ltr" className="font-latin text-[11px] text-slate-500 text-right">
                          {o.phone}
                        </p>
                      </td>
                      <td className="p-3 font-arabic text-xs text-slate-600">
                        {hasNoDeliveryDetails(o) ? (
                          <span className="text-slate-400">بدون بيانات توصيل</span>
                        ) : (
                          o.wilaya_name
                        )}
                      </td>
                      <td dir="ltr" className="p-3 font-latin text-xs text-[#2DBE3C] text-right">
                        {o.coupon_code || '—'}
                      </td>
                      <td dir="ltr" className="p-3 font-latin text-xs text-slate-900 text-right tabular-nums">
                        {o.total} {currency}
                      </td>
                      <td className="p-3" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={o.status}
                          disabled={isBusy}
                          onChange={(e) => void handleRowStatusChange(o, e.target.value as OrderStatus)}
                          className="rounded-full border border-[#8ED8F8] bg-[#EBF7FD] px-2.5 py-1 font-arabic text-[11px] text-[#1B5870] cursor-pointer disabled:opacity-50"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s === 'confirmed' ? `${ORDER_STATUS_AR[s]} (حذف)` : ORDER_STATUS_AR[s]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3" onClick={(e) => e.stopPropagation()}>
                        {confirmRowDeleteId === o.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRowDelete(o.id)}
                              className="rounded-lg bg-[#E03A3E] px-2 py-1 font-arabic text-[11px] text-white cursor-pointer disabled:opacity-50"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRowDeleteId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-arabic text-[11px] text-slate-600 cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRowDeleteId(o.id)}
                            aria-label={`حذف الطلب ${o.order_number}`}
                            className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-[#E03A3E] hover:bg-red-100 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Shared Detail Drawer */}
      <OrderDetailDrawer
        selectedOrder={selectedOrder}
        products={products}
        productTypes={productTypes}
        deliveryRates={deliveryRates}
        zrOffices={zrOffices}
        settings={settings}
        onClose={() => onSelectOrder(null)}
        onUpdateSelected={onSelectOrder}
        onRefresh={onRefresh}
      />
    </div>
  );
}
