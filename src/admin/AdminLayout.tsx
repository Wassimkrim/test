import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  Coffee,
  ExternalLink,
  Flame,
  FolderOpen,
  FolderTree,
  Image as ImageIcon,
  Layers,
  Loader2,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Package,
  Palette,
  Percent,
  Phone,
  Ruler,
  Settings,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { AdminToastProvider, useAdminToast } from './components/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import { useStore } from '../context/StoreContext';
import {
  adminSignIn,
  adminSignOut,
  checkCurrentAdminSession,
  fetchAllAdminData,
} from '../services/adminService';
import { invalidateStorefrontCache } from '../services/storeService';
import { invalidateSectionCache } from '../services/products';
import { clearZrOfficesCache } from '../services/zrOffices';
import type {
  Category,
  Coupon,
  DeliveryRate,
  HeroSlide,
  Order,
  Product,
  ProductType,
  SectionItem,
  SubFilter,
  ZrOffice,
} from '../types/store';

import StatsPage from './pages/StatsPage';
import ProductsPage from './pages/ProductsPage';
import CategoriesPage from './pages/CategoriesPage';
import ProductTypesPage from './pages/ProductTypesPage';
import FrameSizesPage from './pages/FrameSizesPage';
import PuzzleAdminPage from './pages/PuzzleAdminPage';
import SectionsPage from './pages/SectionsPage';
import HeroPage from './pages/HeroPage';
import PromoPage from './pages/PromoPage';
import TrendingPage from './pages/TrendingPage';
import DiscountsPage from './pages/DiscountsPage';
import CouponsPage from './pages/CouponsPage';
import OrdersPage from './pages/OrdersPage';
import CustomOrdersPage from './pages/CustomOrdersPage';
import DeliveryPage from './pages/DeliveryPage';
import ZrOfficesPage from './pages/ZrOfficesPage';
import CommunesPage from './pages/CommunesPage';
import AppearancePage from './pages/AppearancePage';
import AboutContactPage from './pages/AboutContactPage';
import MediaLibraryPage from './pages/MediaLibraryPage';
import SettingsPage from './pages/SettingsPage';

interface NavGroup {
  title: string;
  items: Array<{ path: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'الرئيسية',
    items: [{ path: '/admin', label: 'الإحصائيات', icon: BarChart3 }],
  },
  {
    title: 'المتجر',
    items: [
      { path: '/admin/products', label: 'المنتجات', icon: Package },
      { path: '/admin/categories', label: 'الأصناف والتصنيفات', icon: FolderTree },
      { path: '/admin/product-types', label: 'أنواع المنتجات', icon: Coffee },
      { path: '/admin/frame-sizes', label: 'المقاسات والمتغيرات', icon: Ruler },
    ],
  },
  {
    title: 'الواجهة',
    items: [
      { path: '/admin/sections', label: 'بطاقات الأقسام', icon: Layers },
      { path: '/admin/hero', label: 'سلايدر الهيرو', icon: ImageIcon },
      { path: '/admin/promo', label: 'الشريط الترويجي', icon: Megaphone },
      { path: '/admin/trending', label: 'الأكثر رواجاً', icon: Flame },
    ],
  },
  {
    title: 'التسويق',
    items: [
      { path: '/admin/discounts', label: 'التخفيضات', icon: Percent },
      { path: '/admin/coupons', label: 'الكوبونات', icon: Tag },
    ],
  },
  {
    title: 'التوصيل والطلبات',
    items: [
      { path: '/admin/orders', label: 'الطلبات', icon: ShoppingBag },
      { path: '/admin/custom-orders', label: 'الطلبات المخصصة', icon: Sparkles },
      { path: '/admin/delivery', label: 'أسعار التوصيل', icon: Truck },
      { path: '/admin/zr-offices', label: 'مكاتب ZR EXPRESS', icon: Building2 },
      { path: '/admin/communes', label: 'البلديات', icon: MapPin },
    ],
  },
  {
    title: 'الموقع',
    items: [
      { path: '/admin/appearance', label: 'الخطوط والألوان', icon: Palette },
      { path: '/admin/about-contact', label: 'من نحن واتصل بنا', icon: Phone },
      { path: '/admin/media', label: 'مكتبة الصور', icon: FolderOpen },
      { path: '/admin/settings', label: 'الإعدادات', icon: Settings },
    ],
  },
];

function AdminShellInner() {
  const { settings, refreshStorefront } = useStore();
  const { showToast } = useAdminToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authed, setAuthed] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const [data, setData] = useState<{
    products: Product[];
    categories: Category[];
    subFilters: SubFilter[];
    productTypes: ProductType[];
    sections: SectionItem[];
    heroSlides: HeroSlide[];
    deliveryRates: DeliveryRate[];
    zrOffices: ZrOffice[];
    orders: Order[];
    coupons: Coupon[];
  }>({
    products: [],
    categories: [],
    subFilters: [],
    productTypes: [],
    sections: [],
    heroSlides: [],
    deliveryRates: [],
    zrOffices: [],
    orders: [],
    coupons: [],
  });

  const refreshAll = useCallback(async () => {
    setLoadingData(true);
    try {
      invalidateStorefrontCache();
      clearZrOfficesCache();
      invalidateSectionCache('mugs');
      invalidateSectionCache('poster');
      invalidateSectionCache('puzzle');
      const [adminRes] = await Promise.all([fetchAllAdminData(), refreshStorefront()]);
      setData(adminRes);
    } catch (e) {
      showToast('error', e instanceof Error ? e.message : 'تعذر تحميل البيانات');
    } finally {
      setLoadingData(false);
    }
  }, [refreshStorefront, showToast]);

  useEffect(() => {
    checkCurrentAdminSession()
      .then((user) => {
        if (user) {
          setAuthed(true);
          refreshAll();
        }
      })
      .finally(() => setCheckingAuth(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      await adminSignIn(email.trim(), password);
      setAuthed(true);
      await refreshAll();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'فشل تسجيل الدخول');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await adminSignOut();
    setAuthed(false);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-[#00AEEF]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div dir="rtl" className="min-h-screen flex items-center justify-center bg-[#F4F8FB] p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
          <div className="flex flex-col items-center text-center">
            <img
              src={settings.logo_url || '/assets/aistudio/LOGO_4_7ac904b3.webp'}
              alt={settings.store_name}
              className="h-16 w-16 object-contain mb-2"
            />
            <h1 className="font-arabic text-xl font-bold text-[#1B5870]">لوحة تحكم {settings.store_name}</h1>
            <p className="font-arabic text-xs text-slate-500 mt-1">تسجيل دخول المشرف</p>
          </div>

          <input
            type="email"
            dir="ltr"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@mugiwarastore.dz"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-latin text-sm"
          />
          <input
            type="password"
            dir="ltr"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-latin text-sm"
          />

          {loginError && (
            <p className="rounded-xl bg-red-50 px-3 py-2 font-arabic text-xs text-red-600">{loginError}</p>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full rounded-xl bg-[#00AEEF] py-2.5 font-arabic text-sm text-white shadow cursor-pointer disabled:opacity-60"
          >
            {loggingIn ? 'جاري التحقق...' : 'دخول'}
          </button>
        </form>
      </div>
    );
  }

  const newOrdersCount = data.orders.filter((o) => o.status === 'new').length;
  const newCustomOrdersCount = data.orders.filter(
    (o) => o.status === 'new' && o.is_custom
  ).length;

  const renderSidebarContent = () => (
    <div className="space-y-4 p-3">
      {NAV_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          <p className="px-2.5 font-arabic text-[11px] font-bold text-slate-400">{group.title}</p>
          {group.items.map((item) => {
            const active =
              item.path === '/admin'
                ? location.pathname === '/admin' || location.pathname === '/admin/'
                : location.pathname.startsWith(item.path);
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  navigate(item.path);
                  setDrawerOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 font-arabic text-xs transition cursor-pointer ${
                  active
                    ? 'bg-[#00AEEF] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.path === '/admin/orders' && newOrdersCount > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 font-latin text-[10px] ${active ? 'bg-white text-[#00AEEF]' : 'bg-[#E03A3E] text-white'}`}>
                    {newOrdersCount}
                  </span>
                )}
                {item.path === '/admin/custom-orders' && newCustomOrdersCount > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 font-latin text-[10px] ${active ? 'bg-white text-[#00AEEF]' : 'bg-purple-600 text-white'}`}>
                    {newCustomOrdersCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-[#F4F8FB] text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 no-print">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden rounded-xl p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="القائمة"
          >
            <Menu className="h-5 w-5" />
          </button>
          <img
            src={settings.logo_url || '/assets/aistudio/LOGO_1_22a15a12.webp'}
            alt=""
            className="h-9 w-9 object-contain"
          />
          <div>
            <p className="font-latin text-xs font-bold text-[#00AEEF]">{settings.store_name}</p>
            <p className="font-arabic text-[11px] text-slate-400">لوحة التحكم</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {loadingData && <Loader2 className="h-4 w-4 animate-spin text-[#00AEEF]" />}
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-arabic text-xs text-[#1B5870] hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#00AEEF]" />
            <span className="hidden sm:inline">مشاهدة الموقع</span>
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-3 py-1.5 font-arabic text-xs text-red-600 hover:bg-red-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-60 shrink-0 border-l border-slate-200 bg-white no-print">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden bg-black/50" onClick={() => setDrawerOpen(false)}>
            <aside className="w-64 h-full bg-white overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b p-3">
                <span className="font-arabic text-sm font-bold text-[#1B5870]">القائمة</span>
                <button type="button" onClick={() => setDrawerOpen(false)} className="p-1 text-slate-500 cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-3 sm:p-6 pb-20 lg:pb-8">
          <ErrorBoundary>
            <Routes>
              <Route
                index
                element={
                  <StatsPage
                    orders={data.orders}
                    products={data.products}
                    coupons={data.coupons}
                    deliveryRates={data.deliveryRates}
                    zrOffices={data.zrOffices}
                    settings={settings}
                    onSelectOrder={(o) => {
                      setSelectedOrder(o);
                      navigate('/admin/orders');
                    }}
                    onOpenNoImageProducts={() => navigate('/admin/products?filter=no-image')}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="products"
                element={
                  <ProductsPage
                    products={data.products}
                    categories={data.categories}
                    subFilters={data.subFilters}
                    productTypes={data.productTypes}
                    settings={settings}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="categories"
                element={
                  <CategoriesPage
                    categories={data.categories}
                    subFilters={data.subFilters}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="product-types"
                element={
                  <ProductTypesPage
                    productTypes={data.productTypes}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="frame-sizes"
                element={
                  <FrameSizesPage
                    products={data.products}
                    settings={settings}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="puzzle"
                element={<PuzzleAdminPage settings={settings} onRefresh={refreshAll} />}
              />
              <Route
                path="sections"
                element={<SectionsPage sections={data.sections} onRefresh={refreshAll} />}
              />
              <Route
                path="hero"
                element={
                  <HeroPage
                    slides={data.heroSlides}
                    products={data.products}
                    categories={data.categories}
                    settings={settings}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="puzzle-hero"
                element={
                  <HeroPage
                    slides={data.heroSlides}
                    products={data.products}
                    categories={data.categories}
                    settings={settings}
                    onRefresh={refreshAll}
                    fixedSection="puzzle"
                  />
                }
              />
              <Route
                path="promo"
                element={<PromoPage settings={settings} onRefresh={refreshAll} />}
              />
              <Route
                path="trending"
                element={
                  <TrendingPage
                    products={data.products}
                    categories={data.categories}
                    settings={settings}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="discounts"
                element={
                  <DiscountsPage
                    products={data.products}
                    categories={data.categories}
                    settings={settings}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="coupons"
                element={
                  <CouponsPage
                    coupons={data.coupons}
                    orders={data.orders}
                    settings={settings}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="orders"
                element={
                  <OrdersPage
                    orders={data.orders}
                    products={data.products}
                    productTypes={data.productTypes}
                    deliveryRates={data.deliveryRates}
                    zrOffices={data.zrOffices}
                    settings={settings}
                    selectedOrder={selectedOrder}
                    onSelectOrder={setSelectedOrder}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="custom-orders"
                element={
                  <CustomOrdersPage
                    orders={data.orders}
                    products={data.products}
                    productTypes={data.productTypes}
                    deliveryRates={data.deliveryRates}
                    zrOffices={data.zrOffices}
                    settings={settings}
                    selectedOrder={selectedOrder}
                    onSelectOrder={setSelectedOrder}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="delivery"
                element={
                  <DeliveryPage
                    rates={data.deliveryRates}
                    offices={data.zrOffices}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="zr-offices"
                element={
                  <ZrOfficesPage
                    offices={data.zrOffices}
                    rates={data.deliveryRates}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route
                path="communes"
                element={<CommunesPage deliveryRates={data.deliveryRates} />}
              />
              <Route
                path="appearance"
                element={<AppearancePage settings={settings} onRefresh={refreshAll} />}
              />
              <Route
                path="about-contact"
                element={<AboutContactPage settings={settings} onRefresh={refreshAll} />}
              />
              <Route path="media" element={<MediaLibraryPage />} />
              <Route
                path="settings"
                element={
                  <SettingsPage
                    settings={settings}
                    backupSnapshot={{
                      products: data.products,
                      categories: data.categories,
                      productTypes: data.productTypes,
                      sections: data.sections,
                      heroSlides: data.heroSlides,
                      deliveryRates: data.deliveryRates,
                      coupons: data.coupons,
                    }}
                    onRefresh={refreshAll}
                  />
                }
              />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
          </ErrorBoundary>
        </main>
      </div>

      {/* Mobile Bottom Quick Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 no-print">
        {[
          { path: '/admin', label: 'الرئيسية', icon: BarChart3 },
          { path: '/admin/orders', label: 'الطلبات', icon: ShoppingBag },
          { path: '/admin/products', label: 'المنتجات', icon: Package },
          { path: '/admin/appearance', label: 'المظهر', icon: Palette },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            item.path === '/admin'
              ? location.pathname === '/admin'
              : location.pathname.startsWith(item.path);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center gap-0.5 font-arabic text-[10px] cursor-pointer ${
                active ? 'text-[#00AEEF]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function AdminLayout() {
  return (
    <AdminToastProvider>
      <AdminShellInner />
    </AdminToastProvider>
  );
}
