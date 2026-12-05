import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Clock, MapPin, MessageCircle, Phone, Printer, RotateCcw, Trash2, X } from 'lucide-react';
import { DEFAULT_PUZZLE_CONFIG } from '../../data/demoData';
import {
  deleteOrderAdmin,
  getSignedCustomDesignUrlMap,
  updateOrderAdmin,
} from '../../services/adminService';
import { fetchZrOfficeById } from '../../services/zrOffices';
import {
  getOrderAllImageEntries,
  hasNoDeliveryDetails,
} from '../utils/orderCustomImages';
import CustomOrderImagesBlock from './CustomOrderImagesBlock';
import PuzzleOrderDetail from './PuzzleOrderDetail';
import { useAdminToast } from './Toast';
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

interface OrderDetailDrawerProps {
  selectedOrder: Order | null;
  products: Product[];
  productTypes: ProductType[];
  deliveryRates?: DeliveryRate[];
  zrOffices?: ZrOffice[];
  settings: StoreSettings;
  onClose: () => void;
  onUpdateSelected: (order: Order | null) => void;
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

export default function OrderDetailDrawer({
  selectedOrder,
  products,
  productTypes,
  deliveryRates = [],
  zrOffices = [],
  settings,
  onClose,
  onUpdateSelected,
  onRefresh,
}: OrderDetailDrawerProps) {
  const { showToast } = useAdminToast();
  const [tracking, setTracking] = useState('');
  const [notes, setNotes] = useState('');
  const [urlMap, setUrlMap] = useState<Record<string, string>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [batchError, setBatchError] = useState<string | null>(null);
  const [loadingUrls, setLoadingUrls] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fetchedOffice, setFetchedOffice] = useState<ZrOffice | null>(null);

  const currency = settings.currency_label || 'DA';
  const puzzleConfig = settings.puzzle_config || DEFAULT_PUZZLE_CONFIG;

  const loadSignedUrlsForOrder = useCallback(
    async (order: Order, forceRefresh = true) => {
      const entries = getOrderAllImageEntries(order);
      if (entries.length === 0) {
        setUrlMap({});
        setErrorMap({});
        setBatchError(null);
        setLoadingUrls(false);
        return;
      }

      setLoadingUrls(true);
      setBatchError(null);
      try {
        const res = await getSignedCustomDesignUrlMap(entries, {
          forceRefresh,
        });
        setUrlMap(res.urlMap);
        setErrorMap(res.errors);
        setBatchError(res.batchError || null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذر عرض الصورة';
        setBatchError(msg);
      } finally {
        setLoadingUrls(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!selectedOrder) return;
    setTracking(selectedOrder.tracking_number || '');
    setNotes(selectedOrder.notes || '');
    setConfirmDelete(false);
    void loadSignedUrlsForOrder(selectedOrder, true);
  }, [selectedOrder, loadSignedUrlsForOrder]);

  const officeFromList = useMemo(() => {
    if (!selectedOrder || !selectedOrder.desk_office_id) return null;
    return zrOffices.find((o) => o.id === selectedOrder.desk_office_id) || null;
  }, [selectedOrder, zrOffices]);

  useEffect(() => {
    let active = true;
    if (
      !selectedOrder ||
      selectedOrder.delivery_type !== 'desk' ||
      !selectedOrder.desk_office_id ||
      officeFromList
    ) {
      setFetchedOffice(null);
      return;
    }
    fetchZrOfficeById(selectedOrder.desk_office_id).then((res) => {
      if (active) setFetchedOffice(res);
    });
    return () => {
      active = false;
    };
  }, [selectedOrder, officeFromList]);

  const resolvedOffice = officeFromList || fetchedOffice;
  const wilayaRate = useMemo(() => {
    if (!selectedOrder) return undefined;
    return deliveryRates.find(
      (r) => Number(r.wilaya_code) === Number(selectedOrder.wilaya_code)
    );
  }, [selectedOrder, deliveryRates]);

  if (!selectedOrder) return null;

  const resolveColorMeta = (productId: string, colorName?: string) => {
    if (!colorName) return null;
    const prod = products.find((p) => p.id === productId);
    const match = prod?.colors?.find(
      (c) =>
        c.name.toLowerCase() === colorName.toLowerCase() || c.name_ar === colorName
    );
    return {
      label: match?.name_ar || colorName,
      hex: match?.hex || '#94a3b8',
    };
  };

  const saveDetail = async (nextStatus?: OrderStatus) => {
    try {
      if (nextStatus === 'confirmed') {
        setDeleting(true);
        await deleteOrderAdmin(selectedOrder.id);
        onUpdateSelected(null);
        await onRefresh();
        showToast('success', 'تم تأكيد الطلب وحذفه تلقائياً');
        return;
      }
      await updateOrderAdmin(selectedOrder.id, {
        status: nextStatus || selectedOrder.status,
        tracking_number: tracking,
        notes,
      });
      await onRefresh();
      onUpdateSelected({
        ...selectedOrder,
        status: nextStatus || selectedOrder.status,
        tracking_number: tracking,
        notes,
      });
      showToast('success', 'تم تحديث بيانات الطلب');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث الطلب');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteOrder = async () => {
    setDeleting(true);
    try {
      await deleteOrderAdmin(selectedOrder.id);
      onUpdateSelected(null);
      await onRefresh();
      showToast('success', 'تم حذف الطلب بنجاح');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر حذف الطلب');
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-white shadow-2xl flex flex-col overflow-y-auto p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 dir="ltr" className="font-latin text-lg text-[#00AEEF]">
                {selectedOrder.order_number}
              </h3>
              {selectedOrder.is_custom && (
                <span className="rounded-md bg-purple-100 px-2 py-0.5 font-arabic text-[10.5px] font-bold text-purple-800">
                  طلب مخصص
                </span>
              )}
            </div>
            <p className="font-arabic text-xs text-slate-400">
              {selectedOrder.created_at.slice(0, 16).replace('T', ' ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Customer + actions */}
        <div className="rounded-xl bg-slate-50 p-3 space-y-2">
          <p className="font-arabic text-sm font-bold text-slate-800">
            {selectedOrder.customer_name}
          </p>
          {hasNoDeliveryDetails(selectedOrder) ? (
            <p className="font-arabic text-xs text-slate-500">
              بدون بيانات توصيل (يتم تحديدها عند التواصل مع العميل)
            </p>
          ) : (
            <>
              <p className="font-arabic text-xs text-slate-600">
                {selectedOrder.wilaya_name} - {selectedOrder.commune} (
                {selectedOrder.delivery_type === 'home' ? 'منزل' : 'مكتب ZR'})
              </p>
              {selectedOrder.delivery_type === 'home' && selectedOrder.address && (
                <p className="font-arabic text-xs text-slate-600">
                  {selectedOrder.address}
                </p>
              )}
              {selectedOrder.delivery_type === 'desk' &&
                (resolvedOffice || selectedOrder.desk_name) && (
                  <div className="rounded-xl border border-[#8ED8F8] bg-[#F0F9FE] p-2.5 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-latin text-xs font-bold text-[#1B5870] inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5 text-[#00AEEF] shrink-0" />
                        <span>{resolvedOffice?.name || selectedOrder.desk_name}</span>
                      </p>
                      {resolvedOffice?.postal_code && (
                        <span
                          dir="ltr"
                          className="rounded bg-white border border-[#8ED8F8] px-1.5 py-0.5 font-latin text-[10.5px] text-[#1B5870]"
                        >
                          {resolvedOffice.postal_code}
                        </span>
                      )}
                    </div>
                    {(resolvedOffice?.address || resolvedOffice?.commune) && (
                      <p className="font-arabic text-[11px] text-slate-600 flex items-start gap-1">
                        <MapPin className="h-3 w-3 text-[#00AEEF] shrink-0 mt-0.5" />
                        <span>
                          {resolvedOffice.address
                            ? `${resolvedOffice.commune} — ${resolvedOffice.address}`
                            : resolvedOffice.commune}
                        </span>
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {resolvedOffice?.hours && (
                        <span
                          dir="ltr"
                          className="inline-flex items-center gap-1 font-latin text-[11px] text-slate-600"
                        >
                          <Clock className="h-3 w-3 text-[#00AEEF]" />
                          <span>{resolvedOffice.hours}</span>
                        </span>
                      )}
                      {resolvedOffice?.phone && (
                        <a
                          href={`tel:${resolvedOffice.phone}`}
                          dir="ltr"
                          className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#8ED8F8] px-2 py-0.5 font-latin text-[11px] font-semibold text-[#00AEEF] hover:bg-[#EBF7FD]"
                        >
                          <Phone className="h-3 w-3" />
                          <span>{resolvedOffice.phone}</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}
            </>
          )}
          {selectedOrder.notes && (
            <p className="font-arabic text-xs text-[#1B5870] bg-white rounded-lg border border-slate-200 px-2.5 py-1.5">
              {selectedOrder.notes}
            </p>
          )}
          <div className="flex gap-2 pt-1 no-print">
            <a
              href={`tel:${selectedOrder.phone}`}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#00AEEF] py-1.5 font-arabic text-xs text-white"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>اتصال</span>
            </a>
            <a
              href={`https://wa.me/213${selectedOrder.phone.replace(/^0/, '')}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#2DBE3C] py-1.5 font-arabic text-xs text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>واتساب</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-arabic text-xs text-slate-700 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Custom customer images block (including lightbox, blob downloads, copy link, error & missing warning) */}
        <CustomOrderImagesBlock
          order={selectedOrder}
          urlMap={urlMap}
          errorMap={errorMap}
          batchError={batchError}
          loading={loadingUrls}
          onRefreshUrls={() => void loadSignedUrlsForOrder(selectedOrder, true)}
        />

        {/* Items with color circle + name */}
        {selectedOrder.items && selectedOrder.items.length > 0 && (
          <div className="space-y-2">
            <h4 className="font-arabic text-xs font-bold text-[#1B5870]">
              المنتجات المطلوبة
            </h4>
            {selectedOrder.items.map((it, idx) => {
              if (it.kind === 'puzzle') {
                return (
                  <PuzzleOrderDetail
                    key={idx}
                    orderNumber={selectedOrder.order_number}
                    item={it}
                    config={puzzleConfig}
                    products={products}
                    customUrlMap={urlMap}
                    customErrorMap={errorMap}
                    currency={currency}
                  />
                );
              }
              const col = resolveColorMeta(it.product_id || '', it.color);
              const typeLabel =
                it.type_name ||
                (it.type_id
                  ? productTypes.find((pt) => pt.id === it.type_id)?.name
                  : undefined);
              return (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-2.5 text-xs"
                >
                  <div>
                    <p dir="ltr" className="font-latin text-slate-800">
                      {it.name || it.product_id}
                    </p>
                    {(typeLabel || it.size) && (
                      <p
                        dir="ltr"
                        className="font-latin text-[10.5px] uppercase text-[#00AEEF] mt-0.5 text-right"
                      >
                        {[typeLabel, it.size].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {col && (
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className="h-3 w-3 rounded-full border border-slate-300"
                          style={{ backgroundColor: col.hex }}
                        />
                        <span className="font-arabic text-[11px] text-slate-600">
                          {col.label}
                        </span>
                      </div>
                    )}
                  </div>
                  <span dir="ltr" className="font-latin text-slate-900 tabular-nums">
                    ×{it.qty}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Financials */}
        <div className="rounded-xl bg-[#F7FBFE] border border-[#8ED8F8] p-3 space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="font-arabic text-slate-600">المنتجات:</span>
            <span dir="ltr" className="font-latin">
              {selectedOrder.subtotal} {currency}
            </span>
          </div>
          {Number(selectedOrder.discount || 0) > 0 && (
            <div className="flex justify-between text-[#2DBE3C]">
              <span className="font-arabic">
                الخصم ({selectedOrder.coupon_code || 'كوبون'}):
              </span>
              <span dir="ltr" className="font-latin">
                -{selectedOrder.discount} {currency}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="font-arabic text-slate-600">التوصيل:</span>
            {hasNoDeliveryDetails(selectedOrder) ? (
              <span className="font-arabic text-slate-500">يُحدد لاحقاً</span>
            ) : (
              <span dir="ltr" className="font-latin">
                {selectedOrder.delivery_fee} {currency}
              </span>
            )}
          </div>
          <div className="flex justify-between font-bold text-sm border-t pt-1">
            <span className="font-arabic">الإجمالي:</span>
            {hasNoDeliveryDetails(selectedOrder) && Number(selectedOrder.subtotal || 0) === 0 ? (
              <span className="font-arabic text-[#E03A3E]">يُحدد عند التواصل</span>
            ) : (
              <span dir="ltr" className="font-latin text-[#E03A3E]">
                {selectedOrder.total} {currency}
              </span>
            )}
          </div>
          {selectedOrder.status === 'returned' && wilayaRate && (
            <div className="flex items-center justify-between pt-1.5 border-t border-amber-200/80 text-amber-800">
              <span className="inline-flex items-center gap-1 font-arabic text-xs font-bold">
                <RotateCcw className="h-3.5 w-3.5" />
                <span>تكلفة الإرجاع: {wilayaRate.return_price ?? 0} {currency}</span>
              </span>
              <span className="font-arabic text-[10.5px] text-amber-700">للمتابعة الداخلية</span>
            </div>
          )}
        </div>

        {/* Status, Tracking, Notes & Delete */}
        <div className="space-y-2.5 no-print">
          <div className="space-y-1">
            <select
              value={selectedOrder.status}
              disabled={deleting}
              onChange={(e) => void saveDetail(e.target.value as OrderStatus)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-arabic text-sm disabled:opacity-60"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s === 'confirmed' ? `${ORDER_STATUS_AR[s]} (حذف تلقائي)` : ORDER_STATUS_AR[s]}
                </option>
              ))}
            </select>
            <p className="font-arabic text-[11px] text-slate-400">
              عند اختيار «مؤكد» يتم تأكيد الطلب وحذفه تلقائياً.
            </p>
          </div>
          <input
            type="text"
            dir="ltr"
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
            placeholder="رقم التتبع ZR EXPRESS"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 font-latin text-xs"
          />
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظات داخلية..."
            className="w-full rounded-xl border border-slate-200 p-2.5 font-arabic text-xs"
          />
          <button
            type="button"
            disabled={deleting}
            onClick={() => void saveDetail()}
            className="w-full rounded-xl bg-[#00AEEF] py-2 font-arabic text-xs text-white cursor-pointer disabled:opacity-60"
          >
            حفظ التتبع والملاحظات
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteOrder()}
                className="flex-1 rounded-lg bg-[#E03A3E] py-1.5 font-arabic text-xs text-white cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'جاري الحذف...' : 'تأكيد حذف الطلب'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-arabic text-xs text-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDelete(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 font-arabic text-xs text-[#E03A3E] hover:bg-red-100 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>حذف الطلب</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
