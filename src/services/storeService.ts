import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  CACHE_TTL,
  createDebouncer,
  dedupeInFlight,
  getCachedData,
  hasCachedData,
  isAbortError,
  isNetworkError,
  removeCachedData,
  setCachedData,
} from '../lib/cache';
import { fetchEnabledWilayas } from './delivery';
import {
  DEFAULT_PUZZLE_CONFIG,
  DEFAULT_STORE_SETTINGS,
  DEMO_SECTIONS,
} from '../data/demoData';
import type {
  ColorPaletteItem,
  CouponType,
  DeliveryRate,
  DeliveryType,
  OrderItemPayload,
  PuzzleConfig,
  SectionItem,
  StoreSettings,
  WilayaDeliveryMode,
  ZrOffice,
} from '../types/store';

export interface StorefrontSnapshot {
  settings: StoreSettings;
  sections: SectionItem[];
  deliveryRates: DeliveryRate[];
  usingDemoFallback: boolean;
  sectionsError?: string | null;
}

const SNAPSHOT_CACHE_KEY = 'storefront:snapshot';
const SETTINGS_CACHE_KEY = 'settings';

export function hasCachedStorefrontSnapshot(): boolean {
  return hasCachedData(SNAPSHOT_CACHE_KEY);
}

export function getInitialStorefrontSnapshot(): {
  snapshot: StorefrontSnapshot;
  fromCache: boolean;
} {
  const cached = getCachedData<StorefrontSnapshot>(SNAPSHOT_CACHE_KEY);
  if (cached && cached.settings && Array.isArray(cached.sections)) {
    return {
      snapshot: {
        settings: cached.settings,
        sections: cached.sections.length > 0 ? cached.sections : DEMO_SECTIONS,
        deliveryRates: Array.isArray(cached.deliveryRates)
          ? cached.deliveryRates.filter((r) => r.enabled)
          : [],
        usingDemoFallback: Boolean(cached.usingDemoFallback),
        sectionsError: cached.sectionsError ?? null,
      },
      fromCache: true,
    };
  }
  return {
    snapshot: {
      settings: DEFAULT_STORE_SETTINGS,
      sections: DEMO_SECTIONS,
      deliveryRates: [],
      usingDemoFallback: true,
    },
    fromCache: false,
  };
}

export function invalidateStorefrontCache(): void {
  removeCachedData(SNAPSHOT_CACHE_KEY);
  removeCachedData(SETTINGS_CACHE_KEY);
}

function mergeSettings(rows: Array<{ key: string; value: unknown }>): StoreSettings {
  const merged: StoreSettings = structuredClone(DEFAULT_STORE_SETTINGS);
  for (const row of rows) {
    if (!row || !row.key) continue;
    const val = row.value;
    switch (row.key) {
      case 'store_name':
        if (typeof val === 'string' && val.trim()) merged.store_name = val;
        break;
      case 'logo_url':
        if (typeof val === 'string' && val.trim()) merged.logo_url = val;
        break;
      case 'favicon_url':
        if (typeof val === 'string' && val.trim()) merged.favicon_url = val;
        break;
      case 'bg1_url':
        if (typeof val === 'string' && val.trim()) merged.bg1_url = val;
        break;
      case 'bg2_url':
        if (typeof val === 'string' && val.trim()) merged.bg2_url = val;
        break;
      case 'colors':
        if (val && typeof val === 'object') {
          const raw = val as Record<string, unknown>;
          const mapped: Partial<StoreSettings['colors']> = {};
          const str = (k: string) => (typeof raw[k] === 'string' && raw[k] ? (raw[k] as string) : undefined);
          mapped.blue_primary = str('blue_primary') ?? str('blue');
          mapped.red_accent = str('red_accent') ?? str('red');
          mapped.green_accent = str('green_accent') ?? str('green');
          mapped.gray_btn = str('gray_btn') ?? str('gray');
          mapped.product_title = str('product_title') ?? str('product_name');
          mapped.section_teal = str('section_teal') ?? str('card_title');
          mapped.bg_pale = str('bg_pale') ?? str('page_bg');
          mapped.header_pill_color = str('header_pill_color');
          if (typeof raw.header_pill_opacity === 'number') {
            mapped.header_pill_opacity = raw.header_pill_opacity;
          } else if (typeof raw.header_pill === 'string') {
            const m = raw.header_pill.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
            if (m) {
              const toHex = (n: string) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
              if (!mapped.header_pill_color) {
                mapped.header_pill_color = `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`;
              }
              if (m[4] !== undefined) {
                const alpha = Number(m[4]);
                if (!Number.isNaN(alpha)) mapped.header_pill_opacity = alpha;
              }
            }
          }
          const cleanEntries = Object.fromEntries(
            Object.entries(mapped).filter(([, v]) => v !== undefined)
          ) as Partial<StoreSettings['colors']>;
          merged.colors = { ...merged.colors, ...cleanEntries };
        }
        break;
      case 'color_palette':
        if (Array.isArray(val)) {
          merged.color_palette = val as ColorPaletteItem[];
        }
        break;
      case 'fonts':
        if (val && typeof val === 'object') {
          const f = val as Partial<StoreSettings['fonts']>;
          const latin = f.latin
            ? { ...merged.fonts.latin, ...f.latin }
            : {
                ...merged.fonts.latin,
                family: f.latin_name || merged.fonts.latin.family,
                url: f.latin_url || merged.fonts.latin.url,
                source: f.latin_url ? ('file' as const) : ('google' as const),
              };
          const arabic = f.arabic
            ? { ...merged.fonts.arabic, ...f.arabic }
            : {
                ...merged.fonts.arabic,
                family: f.arabic_name || merged.fonts.arabic.family,
                url: f.arabic_url || merged.fonts.arabic.url,
                source: 'file' as const,
              };
          merged.fonts = {
            ...merged.fonts,
            ...f,
            latin,
            arabic,
            latin_name: latin.family,
            latin_url: latin.url,
            arabic_name: arabic.family,
            arabic_url: arabic.url,
          };
        }
        break;
      case 'phone':
        if (typeof val === 'string') merged.phone = val;
        break;
      case 'whatsapp':
        if (typeof val === 'string') merged.whatsapp = val;
        break;
      case 'facebook':
        if (typeof val === 'string') merged.facebook = val;
        break;
      case 'instagram':
        if (
          typeof val === 'string' &&
          val.trim() &&
          !/^https?:\/\/(www\.)?instagram\.com\/?$/i.test(val.trim())
        ) {
          merged.instagram = val.trim();
        }
        break;
      case 'tiktok':
        if (typeof val === 'string') merged.tiktok = val;
        break;
      case 'address':
        if (typeof val === 'string') merged.address = val;
        break;
      case 'working_hours':
        if (typeof val === 'string') merged.working_hours = val;
        break;
      case 'about_title':
        if (typeof val === 'string') merged.about_title = val;
        break;
      case 'about_title_ar':
        if (typeof val === 'string') merged.about_title_ar = val;
        break;
      case 'about_text':
        if (typeof val === 'string') merged.about_text = val;
        break;
      case 'about_text_ar':
        if (typeof val === 'string') merged.about_text_ar = val;
        break;
      case 'about_image':
        if (typeof val === 'string') merged.about_image = val;
        break;
      case 'footer_text':
        if (typeof val === 'string') merged.footer_text = val;
        break;
      case 'currency_label':
        if (typeof val === 'string' && val.trim()) merged.currency_label = val;
        break;
      case 'maintenance_mode':
        if (typeof val === 'boolean') merged.maintenance_mode = val;
        break;
      case 'maintenance_message':
        if (typeof val === 'string') merged.maintenance_message = val;
        break;
      case 'hero_interval_seconds':
        if (typeof val === 'number' && val > 0) merged.hero_interval_seconds = val;
        break;
      case 'hero_config':
        if (val && typeof val === 'object') {
          const raw = val as Record<string, Record<string, unknown>>;
          const next: StoreSettings['hero_config'] = { ...merged.hero_config };
          (['mugs', 'poster', 'puzzle'] as const).forEach((sec) => {
            const entry = raw[sec];
            if (entry && typeof entry === 'object') {
              next[sec] = {
                interval:
                  typeof entry.interval === 'number' && entry.interval > 0
                    ? entry.interval
                    : next[sec]?.interval ?? 5,
                button_text:
                  typeof entry.button_text === 'string'
                    ? entry.button_text
                    : next[sec]?.button_text ?? 'للطلبات الخاصة',
                button_link:
                  typeof entry.button_link === 'string' && entry.button_link.trim()
                    ? entry.button_link
                    : next[sec]?.button_link ?? '/custom-order',
              };
            }
          });
          merged.hero_config = next;
        }
        break;
      case 'promo_strip':
        if (val && typeof val === 'object') {
          merged.promo_strip = { ...merged.promo_strip, ...(val as StoreSettings['promo_strip']) };
        }
        break;
      case 'green_button':
        if (val && typeof val === 'object') {
          merged.green_button = { ...merged.green_button, ...(val as StoreSettings['green_button']) };
        }
        break;
      case 'free_delivery_threshold':
        if (val && typeof val === 'object' && 'amount' in val) {
          merged.free_delivery_threshold = {
            amount: Number((val as { amount: number }).amount) || 0,
          };
        }
        break;
      case 'trending_config':
        if (val && typeof val === 'object') {
          const obj = val as Partial<{ mode: 'auto' | 'manual' | 'mixed'; days: number; limit: number }>;
          merged.trending_config = {
            mode:
              obj.mode === 'auto' || obj.mode === 'manual' || obj.mode === 'mixed'
                ? obj.mode
                : merged.trending_config?.mode || 'mixed',
            days:
              obj.days === 7 || obj.days === 30 || obj.days === 90 || obj.days === 3650
                ? obj.days
                : merged.trending_config?.days || 30,
            limit: Number(obj.limit) > 0 ? Number(obj.limit) : merged.trending_config?.limit || 15,
          };
        }
        break;
      case 'font_scale':
        if (typeof val === 'number' && val >= 0.75 && val <= 1.5) {
          merged.font_scale = val;
        }
        break;
      case 'hide_products_without_image':
        if (typeof val === 'boolean') {
          merged.hide_products_without_image = val;
        }
        break;
      case 'telegram_notifications_enabled':
        if (typeof val === 'boolean') {
          merged.telegram_notifications_enabled = val;
        }
        break;
      case 'frame_sizes':
        if (Array.isArray(val)) {
          merged.frame_sizes = val
            .map((s) => (typeof s === 'string' ? s.trim() : ''))
            .filter(Boolean);
        }
        break;
      case 'puzzle_config':
        if (val && typeof val === 'object') {
          const raw = val as Partial<PuzzleConfig> & {
            sizes?: Array<{ price?: number; enabled?: boolean }>;
          };
          const rows =
            Array.isArray(raw.rows) && raw.rows.length > 0
              ? raw.rows.map((r) => Math.max(1, Number(r) || 1))
              : DEFAULT_PUZZLE_CONFIG.rows;
          const rowSum = rows.reduce((s, r) => s + r, 0);
          const slots = Number(raw.slots) > 0 && Number(raw.slots) === rowSum ? Number(raw.slots) : rowSum;
          const legacySizePrice = Array.isArray(raw.sizes)
            ? raw.sizes.find((sz) => sz.enabled)?.price ?? raw.sizes[0]?.price
            : undefined;
          const price = Math.max(
            0,
            Number(raw.price ?? legacySizePrice ?? DEFAULT_PUZZLE_CONFIG.price) || 0
          );
          const tiers = Array.isArray(raw.tiers)
            ? raw.tiers
                .map((t) => ({
                  min: Math.max(1, Math.round(Number(t.min) || 1)),
                  percent: Math.max(1, Math.min(90, Number(t.percent) || 1)),
                }))
                .sort((a, b) => a.min - b.min)
            : DEFAULT_PUZZLE_CONFIG.tiers;
          merged.puzzle_config = {
            slots,
            rows,
            price,
            tiers,
            custom_extra: Math.max(0, Number(raw.custom_extra ?? DEFAULT_PUZZLE_CONFIG.custom_extra) || 0),
          };
        }
        break;
      case 'interface_texts':
        if (val && typeof val === 'object') {
          merged.interface_texts = {
            ...merged.interface_texts,
            ...(val as StoreSettings['interface_texts']),
          };
        }
        break;
      case 'wilaya_delivery_modes':
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          const cleanModes: Record<string, WilayaDeliveryMode> = {};
          for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
            if (v === 'both' || v === 'home_only' || v === 'desk_only') {
              cleanModes[String(k)] = v;
            }
          }
          merged.wilaya_delivery_modes = cleanModes;
        }
        break;
    }
  }
  return merged;
}

export async function fetchStorefrontSnapshot(signal?: AbortSignal): Promise<StorefrontSnapshot> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      settings: DEFAULT_STORE_SETTINGS,
      sections: DEMO_SECTIONS,
      deliveryRates: [],
      usingDemoFallback: true,
    };
  }

  return dedupeInFlight<StorefrontSnapshot>(
    SNAPSHOT_CACHE_KEY,
    async (internalSignal) => {
      try {
        type EarlyBootBucket = {
          settingsPromise?: Promise<{ data: Array<{ key: string; value: unknown }>; error: null } | null>;
          sectionsPromise?: Promise<{ data: SectionItem[]; error: null } | null>;
        };
        const earlyBoot =
          typeof window !== 'undefined'
            ? (window as unknown as { __MGW_EARLY_BOOT__?: EarlyBootBucket }).__MGW_EARLY_BOOT__
            : undefined;
        const earlySettingsPromise = earlyBoot?.settingsPromise;
        const earlySectionsPromise = earlyBoot?.sectionsPromise;
        if (earlyBoot) {
          delete earlyBoot.settingsPromise;
          delete earlyBoot.sectionsPromise;
        }

        const loadSettings = async (): Promise<{
          data: Array<{ key: string; value: unknown }> | null;
          error: { code?: string; message: string } | null;
        }> => {
          if (earlySettingsPromise) {
            const early = await earlySettingsPromise;
            if (early && Array.isArray(early.data)) {
              return { data: early.data, error: null };
            }
          }
          const res = await supabase!
            .from('settings')
            .select('key, value')
            .abortSignal(internalSignal);
          return {
            data: (res.data as Array<{ key: string; value: unknown }> | null) ?? null,
            error: res.error ? { code: res.error.code, message: res.error.message } : null,
          };
        };

        const loadSections = async (): Promise<{
          data: SectionItem[] | null;
          error: { code?: string; message: string } | null;
        }> => {
          if (earlySectionsPromise) {
            const early = await earlySectionsPromise;
            if (early && Array.isArray(early.data)) {
              return { data: early.data, error: null };
            }
          }
          const res = await supabase!
            .from('sections')
            .select('*')
            .eq('active', true)
            .order('sort_order', { ascending: true })
            .abortSignal(internalSignal);
          return {
            data: (res.data as SectionItem[] | null) ?? null,
            error: res.error ? { code: res.error.code, message: res.error.message } : null,
          };
        };

        const [settingsRes, sectionsRes, deliveryRes] = await Promise.all([
          loadSettings(),
          loadSections(),
          fetchEnabledWilayas(internalSignal),
        ]);

        const cachedSnapshot = getCachedData<StorefrontSnapshot>(SNAPSHOT_CACHE_KEY);

        const queryResults = [
          ['settings', settingsRes.error],
          ['sections', sectionsRes.error],
          ['delivery_rates', deliveryRes.error],
        ] as const;

        for (const [tbl, qErr] of queryResults) {
          if (!qErr || isAbortError(qErr)) continue;
          if (isNetworkError(qErr)) {
            console.warn(`[Supabase ${tbl} network fallback]`, qErr.message);
          } else {
            console.error(`[Supabase ${tbl} Error]`, {
              code: qErr.code,
              message: qErr.message,
            });
          }
        }

        const settingsRows = settingsRes.data || [];
        const sections = (sectionsRes.data as SectionItem[]) || [];
        const deliveryRates =
          deliveryRes.rates.length > 0
            ? deliveryRes.rates.filter((r) => r.enabled)
            : (cachedSnapshot?.deliveryRates || []).filter((r) => r.enabled);

        const isSectionsNetworkErr = isNetworkError(sectionsRes.error);
        const sectionsErrStr =
          sectionsRes.error && !isSectionsNetworkErr
            ? `${sectionsRes.error.code || 'sections_error'}: ${sectionsRes.error.message}`
            : null;

        const nextSnapshot: StorefrontSnapshot = {
          settings:
            settingsRows.length > 0
              ? mergeSettings(settingsRows)
              : cachedSnapshot?.settings || DEFAULT_STORE_SETTINGS,
          sections:
            !sectionsRes.error && Array.isArray(sectionsRes.data)
              ? sections
              : cachedSnapshot?.sections && cachedSnapshot.sections.length > 0
                ? cachedSnapshot.sections
                : DEMO_SECTIONS,
          deliveryRates,
          usingDemoFallback:
            Boolean(settingsRes.error && !cachedSnapshot) ||
            Boolean(sectionsRes.error && !cachedSnapshot),
          sectionsError: sectionsErrStr,
        };

        if (!settingsRes.error && !sectionsRes.error) {
          setCachedData(SNAPSHOT_CACHE_KEY, nextSnapshot, CACHE_TTL.STATIC);
          setCachedData(SETTINGS_CACHE_KEY, nextSnapshot.settings, CACHE_TTL.STATIC);
        }

        return nextSnapshot;
      } catch (err) {
        if (isAbortError(err)) {
          throw err;
        }
        const errMsg = err instanceof Error ? err.message : String(err);
        if (isNetworkError(err)) {
          console.warn('[Supabase Storefront Snapshot network fallback]', errMsg);
        } else {
          console.error('[Supabase Storefront Snapshot Error]', {
            code: 'snapshot_error',
            message: errMsg,
          });
        }
        const cached = getCachedData<StorefrontSnapshot>(SNAPSHOT_CACHE_KEY);
        if (cached) return cached;
        return {
          settings: DEFAULT_STORE_SETTINGS,
          sections: DEMO_SECTIONS,
          deliveryRates: [],
          usingDemoFallback: true,
          sectionsError: isNetworkError(err) ? null : `snapshot_error: ${errMsg}`,
        };
      }
    },
    signal
  );
}

export function subscribeToStorefrontChanges(onUpdate: () => void): () => void {
  if (typeof document === 'undefined' || !isSupabaseConfigured || !supabase) return () => {};

  const debouncer = createDebouncer(() => {
    invalidateStorefrontCache();
    onUpdate();
  }, 300);

  let hiddenAt = 0;
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
    } else if (document.visibilityState === 'visible' && hiddenAt > 0) {
      if (Date.now() - hiddenAt >= 60_000) {
        debouncer.trigger();
      }
      hiddenAt = 0;
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);

  let cancelled = false;
  let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
  const subscribeTimer = window.setTimeout(() => {
    if (cancelled || !supabase) return;
    try {
      realtimeChannel = supabase
        .channel('storefront-sections-realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'sections' },
          () => {
            debouncer.trigger();
          }
        )
        .subscribe();
    } catch {
      // ignore realtime setup failures in constrained environments
    }
  }, 1500);

  return () => {
    cancelled = true;
    window.clearTimeout(subscribeTimer);
    debouncer.cancel();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (realtimeChannel && supabase) {
      void supabase.removeChannel(realtimeChannel);
    }
  };
}

export interface CreateOrderInput {
  customer_name: string;
  phone: string;
  wilaya_code: number;
  commune: string;
  address: string;
  delivery_type: DeliveryType;
  office_id?: string;
  notes?: string;
  coupon_code?: string;
  items: OrderItemPayload[];
  is_custom?: boolean;
  custom_design_urls?: string[];
}

export interface CheckCouponResult {
  valid: boolean;
  code: string;
  type?: CouponType;
  value?: number;
  discount: number;
  free_shipping?: boolean;
  message?: string;
}

export async function checkCouponRpc(
  code: string,
  subtotal: number
): Promise<CheckCouponResult> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) {
    return { valid: false, code: '', discount: 0, message: 'يرجى إدخال كود الخصم' };
  }
  if (!isSupabaseConfigured || !supabase) {
    if (cleanCode === 'MUGI10') {
      const discount = Math.round(subtotal * 0.1);
      return { valid: true, code: cleanCode, type: 'percent', value: 10, discount };
    }
    return { valid: false, code: cleanCode, discount: 0, message: 'كود الخصم غير صالح أو منتهي' };
  }

  const { data, error } = await supabase.rpc('check_coupon', {
    p_code: cleanCode,
    p_subtotal: subtotal,
  });

  if (error) {
    return {
      valid: false,
      code: cleanCode,
      discount: 0,
      message: mapOrderRpcError(error.message || 'invalid_coupon'),
    };
  }

  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const valid = Boolean(obj.valid);
    if (!valid) {
      const reason = String(obj.reason || obj.error || obj.message || 'invalid_coupon');
      if (reason === 'min_order') {
        const minOrder = Number(obj.min_order ?? 0);
        return {
          valid: false,
          code: cleanCode,
          discount: 0,
          message:
            minOrder > 0
              ? `الطلب أقل من الحد الأدنى للكود (${minOrder} DA)`
              : 'الطلب أقل من الحد الأدنى للكود',
        };
      }
      return {
        valid: false,
        code: cleanCode,
        discount: 0,
        message: mapOrderRpcError(reason === 'invalid' ? 'invalid_coupon' : reason),
      };
    }
    const type = obj.type as CouponType | undefined;
    const value = Number(obj.value ?? 0);
    const discount = Number(obj.discount ?? 0);
    return {
      valid: true,
      code: cleanCode,
      type,
      value,
      discount,
      free_shipping: type === 'free_shipping' || Boolean(obj.free_shipping),
    };
  }

  return { valid: false, code: cleanCode, discount: 0, message: 'كود الخصم غير صالح أو منتهي' };
}

export function mapOrderRpcError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('design_not_found')) {
    return 'لم يتم العثور على الصورة، أعد رفعها';
  }
  if (lower.includes('invalid_design')) {
    return 'ملف الصورة غير صالح';
  }
  if (lower.includes('invalid_size')) {
    return 'المقاس غير متوفر';
  }
  if (lower.includes('size_unavailable')) {
    return 'هذا المقاس نفد';
  }
  if (lower.includes('invalid_cells')) {
    return 'التركيبة غير صالحة، أعد ترتيب السداسيات';
  }
  if (lower.includes('invalid_type')) {
    return 'النوع غير متوفر';
  }
  if (lower.includes('type_unavailable')) {
    return 'هذا النوع نفد';
  }
  if (lower.includes('invalid_color')) {
    return 'اللون غير متوفر';
  }
  if (lower.includes('color_unavailable')) {
    return 'هذا اللون نفد';
  }
  if (lower.includes('coupon_min_order')) {
    return 'الطلب أقل من الحد الأدنى للكود';
  }
  if (lower.includes('invalid_coupon')) {
    return 'كود الخصم غير صالح أو منتهي';
  }
  if (lower.includes('rate_limited')) {
    return 'لقد أرسلت طلباً منذ قليل. يرجى الانتظار قليلاً قبل إرسال طلب جديد.';
  }
  if (lower.includes('invalid_phone')) {
    return 'رقم الهاتف غير صالح. يرجى إدخال رقم جزائري صحيح يبدأ بـ 05 أو 06 أو 07 ومكوّن من 10 أرقام.';
  }
  if (lower.includes('invalid_office')) {
    return 'المكتب غير صالح، اختر مكتباً من القائمة';
  }
  if (lower.includes('desk_unavailable')) {
    return 'التوصيل إلى المكتب غير متوفر في هذه الولاية';
  }
  if (lower.includes('invalid_wilaya')) {
    return 'الولاية المختارة غير متوفرة حالياً للتوصيل.';
  }
  if (lower.includes('invalid_product')) {
    return 'أحد المنتجات المختارة غير متوفر حالياً. يرجى تحديث السلة.';
  }
  if (lower.includes('invalid_name')) {
    return 'يرجى إدخال الاسم الكامل بشكل صحيح.';
  }
  return 'تعذر تسجيل الطلب حالياً. يرجى المحاولة مرة أخرى أو التواصل معنا عبر واتساب.';
}

export async function submitOrderRpc(
  payload: CreateOrderInput
): Promise<{ order_number: string; demo?: boolean }> {
  if (!isSupabaseConfigured || !supabase) {
    const randomNum = String(Math.floor(100 + Math.random() * 900)).padStart(6, '0');
    return { order_number: `MGW-${randomNum}`, demo: true };
  }

  const { data, error } = await supabase.rpc('create_order', { p: payload });
  if (error) {
    console.error('[create_order RPC error]', error.message, error);
    throw new Error(mapOrderRpcError(error.message || 'unknown_error'));
  }

  if (typeof data === 'string') {
    return { order_number: data };
  }
  if (data && typeof data === 'object' && 'order_number' in data) {
    return { order_number: String((data as { order_number: string }).order_number) };
  }
  return { order_number: 'MGW-000001' };
}

export async function uploadCustomDesignFile(file: File): Promise<string> {
  const { uploadCustomDesign } = await import('./designUpload');
  const { path } = await uploadCustomDesign({ file, folder: 'custom' });
  return path;
}

export async function uploadPuzzleCustomImage(webpFile: File): Promise<string> {
  const { uploadCustomDesign } = await import('./designUpload');
  const { path } = await uploadCustomDesign({
    preConvertedBlob: webpFile,
    folder: 'puzzle',
  });
  return path;
}

export async function resolveCustomDesignShareUrl(path: string): Promise<string> {
  if (!path) return '';
  if (path.startsWith('blob:') || path.startsWith('data:')) return path;
  const { getDesignPreviewUrl } = await import('./designUpload');
  return getDesignPreviewUrl(path) || '';
}
