import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Clock,
  DollarSign,
  TrendingUp,
  Eye,
  Tag,
  MapPin,
  Sparkles,
  ImageOff,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { productHasImage } from '../../lib/media';
import { deleteOrderAdmin, updateOrderAdmin } from '../../services/adminService';
import { fetchAdminProductStats, type ProductStatRow } from '../../services/products';
import { useAdminToast } from '../components/Toast';
import {
  ORDER_STATUS_AR,
  type Coupon,
  type DeliveryRate,
  type Order,
  type OrderStatus,
  type Product,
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

interface StatsPageProps {
  orders: Order[];
  products: Product[];
  coupons: Coupon[];
  deliveryRates?: DeliveryRate[];
  zrOffices?: ZrOffice[];
  settings: StoreSettings;
  onSelectOrder: (order: Order) => void;
  onOpenNoImageProducts?: () => void;
  onRefresh?: () => Promise<void>;
}

export default function StatsPage({
  orders,
  products,
  coupons,
  deliveryRates = [],
  zrOffices = [],
  settings,
  onSelectOrder,
  onOpenNoImageProducts,
  onRefresh,
}: StatsPageProps) {
  const navigate = useNavigate();
  const { showToast } = useAdminToast();
  const [productStats, setProductStats] = useState<ProductStatRow[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const currency = settings.currency_label || 'DA';

  useEffect(() => {
    fetchAdminProductStats(30)
      .then(setProductStats)
      .catch(() => setProductStats([]));
  }, []);

  const noImageCount = useMemo(
    () => products.filter((p) => !productHasImage(p)).length,
    [products]
  );

  const kpis = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const todayOrders = orders.filter((o) => now - new Date(o.created_at).getTime() <= dayMs);
    const weekOrders = orders.filter((o) => now - new Date(o.created_at).getTime() <= 7 * dayMs);
    const monthOrders = orders.filter((o) => now - new Date(o.created_at).getTime() <= 30 * dayMs);
    const pending = orders.filter((o) => o.status === 'new').length;
    const newCustomCount = orders.filter((o) => o.is_custom && o.status === 'new').length;
    const validOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'returned');
    const revenueMonth = monthOrders
      .filter((o) => o.status !== 'cancelled' && o.status !== 'returned')
      .reduce((s, o) => s + Number(o.total || 0), 0);
    const totalRevenue = validOrders.reduce((s, o) => s + Number(o.total || 0), 0);

    return {
      todayCount: todayOrders.length,
      weekCount: weekOrders.length,
      monthCount: monthOrders.length,
      pending,
      newCustomCount,
      revenueMonth,
      totalRevenue,
    };
  }, [orders]);

  const dailySales = useMemo(() => {
    const days: Array<{ label: string; total: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      const label = `${d.getDate()}/${d.getMonth() + 1}`;
      const total = orders
        .filter(
          (o) =>
            o.created_at.slice(0, 10) === key &&
            o.status !== 'cancelled' &&
            o.status !== 'returned'
        )
        .reduce((s, o) => s + Number(o.total || 0), 0);
      days.push({ label, total });
    }
    return days;
  }, [orders]);

  const maxDaily = Math.max(1, ...dailySales.map((d) => d.total));

  const topWilayas = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orders) {
      const label = o.wilaya_name || String(o.wilaya_code);
      map.set(label, (map.get(label) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [orders]);

  const topViewed = useMemo(() => {
    if (productStats.length > 0) {
      const imgMap = new Map(products.map((p) => [p.id, p.images]));
      return productStats.slice(0, 5).map((row) => ({
        ...row,
        images: row.images && row.images.length > 0 ? row.images : imgMap.get(row.product_id) || [],
      }));
    }
    return products.slice(0, 5).map((p) => ({
      product_id: p.id,
      name: p.name,
      images: p.images,
      views: 0,
      cart_adds: 0,
    }));
  }, [productStats, products]);

  const topCoupons = useMemo(() => {
    const usage = new Map<string, { count: number; discount: number }>();
    for (const o of orders) {
      if (!o.coupon_code) continue;
      const cur = usage.get(o.coupon_code) || { count: 0, discount: 0 };
      usage.set(o.coupon_code, {
        count: cur.count + 1,
        discount: cur.discount + Number(o.discount || 0),
      });
    }
    for (const c of coupons) {
      if (!usage.has(c.code) && c.used_count > 0) {
        usage.set(c.code, { count: c.used_count, discount: 0 });
      }
    }
    return [...usage.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 5);
  }, [orders, coupons]);

  const deliveryConfigProblems = useMemo(() => {
    const pickupCountByWilaya = new Map<number, number>();
    for (const o of zrOffices) {
      if (o.active && o.pickup) {
        const c = Number(o.wilaya_code);
        pickupCountByWilaya.set(c, (pickupCountByWilaya.get(c) || 0) + 1);
      }
    }
    const zeroHome = deliveryRates.filter((r) => r.enabled && Number(r.home_price) === 0);
    const missingDeskOffice = deliveryRates.filter(
      (r) =>
        r.enabled &&
        Number(r.desk_price) > 0 &&
        (pickupCountByWilaya.get(Number(r.wilaya_code)) || 0) === 0
    );
    return {
      zeroHome,
      missingDeskOffice,
      hasAny: zeroHome.length > 0 || missingDeskOffice.length > 0,
    };
  }, [deliveryRates, zrOffices]);

  return (
    <div dir="rtl" className="space-y-6">
      {deliveryConfigProblems.hasAny && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-arabic text-sm font-bold text-amber-900 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>تنبيهات إعدادات التوصيل ومكاتب ZR EXPRESS</span>
            </h3>
            <div className="flex items-center gap-2">
              {deliveryConfigProblems.zeroHome.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/admin/delivery')}
                  className="rounded-lg bg-white border border-amber-300 px-2.5 py-1 font-arabic text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  تعديل أسعار التوصيل
                </button>
              )}
              {deliveryConfigProblems.missingDeskOffice.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/admin/zr-offices')}
                  className="rounded-lg bg-white border border-amber-300 px-2.5 py-1 font-arabic text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  إدارة المكاتب
                </button>
              )}
            </div>
          </div>

          {deliveryConfigProblems.zeroHome.length > 0 && (
            <p className="font-arabic text-xs text-amber-900">
              • ولايات مفعّلة بسعر توصيل للمنزل = 0:{' '}
              <span className="font-bold">
                {deliveryConfigProblems.zeroHome
                  .map((r) => `${r.wilaya_code} (${r.wilaya_name})`)
                  .join('، ')}
              </span>
            </p>
          )}
          {deliveryConfigProblems.missingDeskOffice.length > 0 && (
            <p className="font-arabic text-xs text-amber-900">
              • ولايات مفعّلة بسعر مكتب &gt; 0 بدون أي مكتب نشط متاح للزبائن:{' '}
              <span className="font-bold">
                {deliveryConfigProblems.missingDeskOffice
                  .map((r) => `${r.wilaya_code} (${r.wilaya_name})`)
                  .join('، ')}
              </span>
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[#00AEEF]">
            <span className="font-arabic text-xs text-slate-500">طلبات اليوم / الأسبوع / الشهر</span>
            <ShoppingBag className="h-5 w-5" />
          </div>
          <p className="mt-2 font-latin text-2xl text-slate-900 tabular-nums">
            {kpis.todayCount} <span className="text-slate-300">/</span> {kpis.weekCount}{' '}
            <span className="text-slate-300">/</span> {kpis.monthCount}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[#E03A3E]">
            <span className="font-arabic text-xs text-slate-500">طلبات جديدة بانتظار التأكيد</span>
            <Clock className="h-5 w-5" />
          </div>
          <p className="mt-2 font-latin text-2xl text-[#E03A3E] tabular-nums">{kpis.pending}</p>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-purple-200 shadow-xs">
          <div className="flex items-center justify-between text-purple-600">
            <span className="font-arabic text-xs text-slate-500">طلبات مخصصة جديدة</span>
            <Sparkles className="h-5 w-5" />
          </div>
          <p className="mt-2 font-latin text-2xl text-purple-700 tabular-nums">{kpis.newCustomCount}</p>
        </div>

        <button
          type="button"
          onClick={onOpenNoImageProducts}
          className="text-right rounded-2xl bg-white p-4 border border-red-200 shadow-xs hover:border-[#E03A3E] hover:shadow-sm transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#E03A3E]">
            <span className="font-arabic text-xs text-slate-500">منتجات بلا صورة</span>
            <ImageOff className="h-5 w-5" />
          </div>
          <p className="mt-2 font-latin text-2xl text-[#E03A3E] tabular-nums">{noImageCount}</p>
        </button>

        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[#2DBE3C]">
            <span className="font-arabic text-xs text-slate-500">مبيعات آخر 30 يوم</span>
            <DollarSign className="h-5 w-5" />
          </div>
          <p dir="ltr" className="mt-2 font-latin text-2xl text-slate-900 text-right tabular-nums">
            {kpis.revenueMonth.toLocaleString()} {currency}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[#1B5870]">
            <span className="font-arabic text-xs text-slate-500">إجمالي المبيعات</span>
            <TrendingUp className="h-5 w-5" />
          </div>
          <p dir="ltr" className="mt-2 font-latin text-2xl text-slate-900 text-right tabular-nums">
            {kpis.totalRevenue.toLocaleString()} {currency}
          </p>
        </div>
      </div>

      {/* Charts + Top lists */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
          <h3 className="font-arabic text-sm font-bold text-[#1B5870] mb-4">
            المبيعات اليومية (آخر 7 أيام)
          </h3>
          <div className="flex items-end gap-2 sm:gap-3 h-44">
            {dailySales.map((d) => (
              <div key={d.label} className="flex-1 flex flex-col items-center justify-end h-full">
                <span className="font-latin text-[10px] text-slate-500 mb-1 tabular-nums">
                  {d.total > 0 ? d.total : ''}
                </span>
                <div
                  className="w-full max-w-[36px] rounded-t-lg bg-[#00AEEF] transition-all"
                  style={{ height: `${Math.max(6, Math.round((d.total / maxDaily) * 100))}%` }}
                />
                <span className="mt-1.5 font-latin text-[10px] text-slate-500">{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-3">
          <h3 className="font-arabic text-sm font-bold text-[#1B5870] flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-[#00AEEF]" />
            <span>أكثر الولايات طلباً</span>
          </h3>
          {topWilayas.length === 0 ? (
            <p className="font-arabic text-xs text-slate-400">لا توجد طلبات بعد</p>
          ) : (
            <div className="space-y-2.5">
              {topWilayas.map(([name, count]) => (
                <div key={name} className="flex items-center justify-between text-xs">
                  <span className="font-arabic text-slate-700">{name}</span>
                  <span className="rounded-full bg-[#EBF7FD] px-2.5 py-0.5 font-latin text-[#1B5870] tabular-nums">
                    {count} طلب
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top 5 Viewed + Top Coupons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-3">
          <h3 className="font-arabic text-sm font-bold text-[#1B5870] flex items-center gap-1.5">
            <Eye className="h-4 w-4 text-[#00AEEF]" />
            <span>أكثر 5 منتجات مشاهدة</span>
          </h3>
          <div className="space-y-2">
            {topViewed.map((p, idx) => (
              <div
                key={p.product_id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-latin text-xs text-slate-400 w-4">{idx + 1}.</span>
                  <div className="h-9 w-9 rounded-lg bg-slate-200 overflow-hidden shrink-0">
                    {p.images?.[0] && (
                      <img src={p.images[0]} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <span dir="ltr" className="font-latin text-xs text-[#00A3E0] truncate">
                    {p.name}
                  </span>
                </div>
                <span className="font-latin text-xs text-slate-700 tabular-nums shrink-0">
                  {p.views} مشاهدة
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs space-y-3">
          <h3 className="font-arabic text-sm font-bold text-[#1B5870] flex items-center gap-1.5">
            <Tag className="h-4 w-4 text-[#2DBE3C]" />
            <span>أكثر أكواد الخصم استخداماً</span>
          </h3>
          {topCoupons.length === 0 ? (
            <p className="font-arabic text-xs text-slate-400 py-4 text-center">
              لم يتم استخدام أي كوبون في الطلبات بعد
            </p>
          ) : (
            <div className="space-y-2">
              {topCoupons.map(([code, stat]) => (
                <div
                  key={code}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"
                >
                  <span dir="ltr" className="font-latin text-xs text-[#1B5870] font-bold">
                    {code}
                  </span>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-arabic text-slate-600">{stat.count} استخدام</span>
                    {stat.discount > 0 && (
                      <span dir="ltr" className="font-latin text-[#E03A3E] tabular-nums">
                        -{stat.discount} {currency}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Latest 10 Orders */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-xs">
        <h3 className="font-arabic text-sm font-bold text-[#1B5870] mb-3">آخر 10 طلبات</h3>
        {orders.length === 0 ? (
          <p className="font-arabic text-xs text-slate-400 py-4 text-center">لا توجد طلبات حالياً</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-slate-600 font-arabic text-xs">
                <tr>
                  <th className="p-2.5">الرقم</th>
                  <th className="p-2.5">العميل</th>
                  <th className="p-2.5">الولاية</th>
                  <th className="p-2.5">المجموع</th>
                  <th className="p-2.5">الحالة</th>
                  <th className="p-2.5">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.slice(0, 10).map((o) => {
                  const isBusy = busyId === o.id;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => onSelectOrder(o)}
                      className="hover:bg-[#F7FBFE] cursor-pointer"
                    >
                      <td dir="ltr" className="p-2.5 font-latin text-xs text-[#00AEEF] text-right">
                        {o.order_number}
                      </td>
                      <td className="p-2.5 font-arabic text-xs text-slate-800">{o.customer_name}</td>
                      <td className="p-2.5 font-arabic text-xs text-slate-600">{o.wilaya_name}</td>
                      <td dir="ltr" className="p-2.5 font-latin text-xs text-slate-900 text-right tabular-nums">
                        {o.total} {currency}
                      </td>
                      <td className="p-2.5" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={o.status}
                          disabled={isBusy}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as OrderStatus;
                            setBusyId(o.id);
                            try {
                              if (nextStatus === 'confirmed') {
                                await deleteOrderAdmin(o.id);
                                await onRefresh?.();
                                showToast('success', 'تم تأكيد الطلب وحذفه تلقائياً');
                              } else {
                                await updateOrderAdmin(o.id, { status: nextStatus });
                                await onRefresh?.();
                                showToast('success', 'تم تحديث حالة الطلب');
                              }
                            } catch (err) {
                              showToast('error', err instanceof Error ? err.message : 'تعذر تحديث الطلب');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="rounded-full border border-[#8ED8F8] bg-[#EBF7FD] px-2.5 py-0.5 font-arabic text-[11px] text-[#1B5870] cursor-pointer disabled:opacity-50"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s === 'confirmed' ? `${ORDER_STATUS_AR[s]} (حذف)` : ORDER_STATUS_AR[s]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2.5" onClick={(e) => e.stopPropagation()}>
                        {confirmDeleteId === o.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyId(o.id);
                                try {
                                  await deleteOrderAdmin(o.id);
                                  setConfirmDeleteId(null);
                                  await onRefresh?.();
                                  showToast('success', 'تم حذف الطلب بنجاح');
                                } catch (err) {
                                  showToast('error', err instanceof Error ? err.message : 'تعذر حذف الطلب');
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="rounded-lg bg-[#E03A3E] px-2 py-1 font-arabic text-[11px] text-white cursor-pointer disabled:opacity-50"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-arabic text-[11px] text-slate-600 cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(o.id)}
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
        )}
      </div>
    </div>
  );
}
