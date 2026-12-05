import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Image as ImageIcon, Search, Sparkles, Trash2 } from 'lucide-react';
import OrderDetailDrawer from '../components/OrderDetailDrawer';
import { useAdminToast } from '../components/Toast';
import {
  deleteOrderAdmin,
  deleteOrdersAdmin,
  getSignedCustomDesignUrlMap,
  normalizeCustomDesignPath,
  updateOrderAdmin,
} from '../../services/adminService';
import {
  getOrderAllImageEntries,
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

const STATUSES: OrderStatus[] = [
  'new',
  'confirmed',
  'shipped',
  'delivered',
  'returned',
  'cancelled',
];

interface CustomOrdersPageProps {
  orders: Order[];
  products: Product[];
  productTypes: ProductType[];
  deliveryRates?: DeliveryRate[];
  zrOffices?: ZrOffice[];
  settings: StoreSettings;
  selectedOrder: Order | null;
  onSelectOrder: (o: Order | null) => void;
  onRefresh: () => Promise<void>;
}

export default function CustomOrdersPage({
  orders,
  products,
  productTypes,
  deliveryRates = [],
  zrOffices = [],
  settings,
  selectedOrder,
  onSelectOrder,
  onRefresh,
}: CustomOrdersPageProps) {
  const { showToast } = useAdminToast();
  const [search, setSearch] = useState('');
  const [thumbMap, setThumbMap] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmRowDeleteId, setConfirmRowDeleteId] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  useEffect(() => {
    const idSet = new Set(orders.map((o) => o.id));
    setSelectedIds((prev) => prev.filter((id) => idSet.has(id)));
  }, [orders]);

  const customOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders
      .filter((o) => isCustomOrHasImagesOrder(o))
      .filter((o) => {
        if (!q) return true;
        return (
          o.customer_name.toLowerCase().includes(q) ||
          o.phone.includes(q) ||
          o.order_number.toLowerCase().includes(q) ||
          o.wilaya_name.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  }, [orders, search]);

  const firstImageEntriesKey = useMemo(() => {
    const entries = customOrders
      .map((o) => getOrderAllImageEntries(o)[0] || '')
      .filter(Boolean);
    return entries.join('|');
  }, [customOrders]);

  useEffect(() => {
    if (!firstImageEntriesKey) {
      setThumbMap({});
      return;
    }
    let active = true;
    const entries = firstImageEntriesKey.split('|').filter(Boolean);
    getSignedCustomDesignUrlMap(entries)
      .then((res) => {
        if (active) setThumbMap(res.urlMap);
      })
      .catch(() => {
        if (active) setThumbMap({});
      });
    return () => {
      active = false;
    };
  }, [firstImageEntriesKey]);

  const allSelected =
    customOrders.length > 0 && customOrders.every((o) => selectedIds.includes(o.id));

  const toggleSelectAll = () => {
    setConfirmBulkDelete(false);
    if (allSelected) {
      const setIds = new Set(customOrders.map((o) => o.id));
      setSelectedIds((prev) => prev.filter((id) => !setIds.has(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...customOrders.map((o) => o.id)])));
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
    if (customOrders.length === 0) return;
    setBulkDeleting(true);
    try {
      const ids = customOrders.map((o) => o.id);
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
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#00AEEF]" />
          <h2 className="font-arabic text-xl font-bold text-[#1B5870]">
            الطلبات المخصصة ({customOrders.length})
          </h2>
        </div>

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

          {customOrders.length > 0 &&
            (confirmDeleteAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5">
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => void handleDeleteAllFiltered()}
                  className="rounded-lg bg-[#E03A3E] px-2.5 py-1 font-arabic text-xs text-white cursor-pointer disabled:opacity-60"
                >
                  {bulkDeleting ? 'جاري الحذف...' : `تأكيد حذف الكل (${customOrders.length})`}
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
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-3">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الطلب، العميل، الهاتف، أو الولاية..."
            className="w-full rounded-xl border border-slate-200 pr-9 pl-3 py-2 font-arabic text-sm"
          />
        </div>
      </div>

      {customOrders.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 py-12 text-center font-arabic text-sm text-slate-400">
          لا توجد طلبات مخصصة حالياً
        </div>
      ) : (
        <>
          {/* Mobile Cards View (actions always visible without horizontal scroll) */}
          <div className="md:hidden space-y-2.5">
            {customOrders.map((o) => {
              const entries = getOrderAllImageEntries(o);
              const firstRaw = entries[0] || '';
              const firstNorm = firstRaw ? normalizeCustomDesignPath(firstRaw) : '';
              const thumbUrl = firstRaw
                ? thumbMap[firstRaw] || (firstNorm ? thumbMap[firstNorm] : '') || ''
                : '';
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
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelectOne(o.id)}
                        aria-label={`تحديد الطلب ${o.order_number}`}
                        className="h-4 w-4 accent-[#00AEEF] rounded cursor-pointer shrink-0"
                      />
                      <div className="h-11 w-11 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={o.order_number}
                            className="h-full w-full object-cover"
                          />
                        ) : imgCount > 0 ? (
                          <ImageIcon className="h-5 w-5 text-[#00AEEF]" />
                        ) : (
                          <AlertTriangle className="h-5 w-5 text-amber-500" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <span dir="ltr" className="block font-latin text-xs text-[#00AEEF] truncate">
                          {o.order_number}
                        </span>
                        <p className="font-arabic text-xs font-bold text-slate-800 truncate">
                          {o.customer_name}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF7FD] px-2 py-0.5 font-arabic text-[11px] font-semibold text-[#1B5870] shrink-0">
                      <ImageIcon className="h-3 w-3 text-[#00AEEF]" />
                      <span>{imgCount} صور</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <p dir="ltr" className="font-latin text-[11px] text-slate-500">
                      {o.phone}
                    </p>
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
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label="تحديد الكل"
                    className="h-4 w-4 accent-[#00AEEF] rounded cursor-pointer"
                  />
                </th>
                <th className="p-3">المعاينة</th>
                <th className="p-3">رقم الطلب</th>
                <th className="p-3">العميل</th>
                <th className="p-3">الهاتف</th>
                <th className="p-3">الولاية</th>
                <th className="p-3">الصور</th>
                <th className="p-3">الحالة</th>
                <th className="p-3">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customOrders.map((o) => {
                const entries = getOrderAllImageEntries(o);
                const firstRaw = entries[0] || '';
                const firstNorm = firstRaw ? normalizeCustomDesignPath(firstRaw) : '';
                const thumbUrl = firstRaw
                  ? thumbMap[firstRaw] || (firstNorm ? thumbMap[firstNorm] : '') || ''
                  : '';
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
                      <div className="h-12 w-12 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={o.order_number}
                            className="h-full w-full object-cover"
                          />
                        ) : imgCount > 0 ? (
                          <ImageIcon className="h-5 w-5 text-[#00AEEF]" />
                        ) : (
                          <AlertTriangle className="h-5 w-5 text-amber-500" />
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <span dir="ltr" className="font-latin text-xs text-[#00AEEF]">
                        {o.order_number}
                      </span>
                    </td>
                    <td className="p-3 font-arabic text-xs font-bold text-slate-800">
                      {o.customer_name}
                    </td>
                    <td dir="ltr" className="p-3 font-latin text-xs text-slate-600 text-right">
                      {o.phone}
                    </td>
                    <td className="p-3 font-arabic text-xs text-slate-600">
                      {hasNoDeliveryDetails(o) ? (
                        <span className="text-slate-400">بدون بيانات توصيل</span>
                      ) : (
                        o.wilaya_name
                      )}
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#EBF7FD] px-2 py-0.5 font-arabic text-[11px] font-semibold text-[#1B5870]">
                        <ImageIcon className="h-3 w-3 text-[#00AEEF]" />
                        <span>{imgCount} صور</span>
                      </span>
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
