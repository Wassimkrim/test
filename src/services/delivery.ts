import { supabase } from '../lib/supabase';
import {
  CACHE_TTL,
  getCachedData,
  isAbortError,
  isNetworkError,
  setCachedData,
} from '../lib/cache';
import type { DeliveryRate } from '../types/store';

const DELIVERY_CACHE_KEY = 'delivery_rates:enabled_v2';

function normalizeRateRow(r: Record<string, unknown>): DeliveryRate {
  return {
    wilaya_code: Number(r.wilaya_code),
    wilaya_name: String(r.wilaya_name ?? ''),
    home_price: Number(r.home_price ?? 0),
    desk_price: Number(r.desk_price ?? 0),
    return_price: Number(r.return_price ?? 0),
    enabled: Boolean(r.enabled ?? true),
  };
}

export async function fetchEnabledWilayas(signal?: AbortSignal): Promise<{
  rates: DeliveryRate[];
  error: { message: string; code?: string } | null;
}> {
  let query = supabase
    .from('delivery_rates')
    .select('wilaya_code, wilaya_name, home_price, desk_price, return_price, enabled')
    .eq('enabled', true)
    .order('wilaya_code', { ascending: true });

  if (signal) {
    query = query.abortSignal(signal);
  }

  const { data, error } = await query;

  if (error) {
    const cached = (getCachedData<DeliveryRate[]>(DELIVERY_CACHE_KEY) || []).filter((r) => r.enabled);
    if (isAbortError(error) || signal?.aborted) {
      return { rates: cached, error: null };
    }
    if (isNetworkError(error)) {
      console.warn('[Supabase delivery_rates network fallback]', error.message);
      return {
        rates: cached,
        error: cached.length > 0 ? null : { message: error.message, code: error.code },
      };
    }
    console.error('[Supabase delivery_rates Error]', {
      code: error.code,
      message: error.message,
    });
    return {
      rates: cached,
      error: { message: error.message, code: error.code },
    };
  }

  const rates = ((data as Array<Record<string, unknown>>) || [])
    .map(normalizeRateRow)
    .filter((r) => r.enabled);
  if (rates.length > 0) {
    setCachedData(DELIVERY_CACHE_KEY, rates, CACHE_TTL.STATIC);
  }

  return {
    rates,
    error: null,
  };
}

export async function fetchAllDeliveryRates(): Promise<DeliveryRate[]> {
  const { data, error } = await supabase
    .from('delivery_rates')
    .select('wilaya_code, wilaya_name, home_price, desk_price, return_price, enabled')
    .order('wilaya_code', { ascending: true });

  if (error) {
    throw new Error(`${error.code ? `${error.code}: ` : ''}${error.message}`);
  }

  return ((data as Array<Record<string, unknown>>) || []).map(normalizeRateRow);
}

export async function upsertDeliveryRate(rate: DeliveryRate): Promise<void> {
  const { error } = await supabase.from('delivery_rates').upsert({
    wilaya_code: Number(rate.wilaya_code),
    wilaya_name: rate.wilaya_name,
    home_price: Number(rate.home_price),
    desk_price: Number(rate.desk_price),
    return_price: Number(rate.return_price ?? 0),
    enabled: Boolean(rate.enabled),
  });
  if (error) {
    throw new Error(`${error.code ? `${error.code}: ` : ''}${error.message}`);
  }
}
