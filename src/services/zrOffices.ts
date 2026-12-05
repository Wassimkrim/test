import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { isAbortError, isNetworkError } from '../lib/cache';
import type { CommuneItem } from './communes';
import type { ZrOffice } from '../types/store';

export interface FetchWilayaOfficesResult {
  offices: ZrOffice[];
  error: { message: string; code?: string } | null;
}

const OFFICE_PUBLIC_COLUMNS =
  'id, wilaya_code, name, name_ar, office_type, pickup, commune, address, postal_code, phone, hours, active, sort_order';

const wilayaPickupCache = new Map<number, ZrOffice[]>();
const officeByIdCache = new Map<string, ZrOffice>();

export function normalizeLocationText(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[-_']/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

export function doesOfficeMatchCommune(
  office: Pick<ZrOffice, 'commune'>,
  selectedCommune: string,
  communesList: CommuneItem[] = []
): boolean {
  const normSel = normalizeLocationText(selectedCommune);
  if (!normSel) return false;
  const normOfficeCommune = normalizeLocationText(office.commune);
  if (!normOfficeCommune) return false;

  if (normOfficeCommune === normSel) return true;
  if (normOfficeCommune.includes(normSel) || normSel.includes(normOfficeCommune)) {
    return true;
  }

  const matchedCommuneRow = communesList.find(
    (c) =>
      normalizeLocationText(c.name_ar) === normSel ||
      normalizeLocationText(c.name) === normSel
  );
  if (matchedCommuneRow) {
    const ar = normalizeLocationText(matchedCommuneRow.name_ar);
    const lat = normalizeLocationText(matchedCommuneRow.name);
    if (
      (ar && (normOfficeCommune === ar || normOfficeCommune.includes(ar) || ar.includes(normOfficeCommune))) ||
      (lat && (normOfficeCommune === lat || normOfficeCommune.includes(lat) || lat.includes(normOfficeCommune)))
    ) {
      return true;
    }
  }
  return false;
}

export function sortOfficesForCommune(
  offices: ZrOffice[],
  selectedCommune: string,
  communesList: CommuneItem[] = []
): ZrOffice[] {
  if (offices.length <= 1) return [...offices];
  const copy = [...offices];
  copy.sort((a, b) => {
    const aMatch = selectedCommune ? doesOfficeMatchCommune(a, selectedCommune, communesList) : false;
    const bMatch = selectedCommune ? doesOfficeMatchCommune(b, selectedCommune, communesList) : false;
    if (aMatch !== bMatch) return aMatch ? -1 : 1;

    const communeCmp = (a.commune || '').localeCompare(b.commune || '', 'fr', {
      sensitivity: 'base',
    });
    if (communeCmp !== 0) return communeCmp;

    return (a.name || '').localeCompare(b.name || '', 'fr', {
      sensitivity: 'base',
    });
  });
  return copy;
}

function normalizeZrOfficeRow(r: Record<string, unknown>): ZrOffice {
  return {
    id: String(r.id ?? ''),
    wilaya_code: Number(r.wilaya_code ?? 0),
    name: String(r.name ?? ''),
    name_ar: r.name_ar != null ? String(r.name_ar) : null,
    office_type: r.office_type != null ? String(r.office_type) : null,
    pickup: Boolean(r.pickup),
    commune: String(r.commune ?? ''),
    address: r.address != null ? String(r.address) : null,
    postal_code: r.postal_code != null ? String(r.postal_code) : null,
    phone: r.phone != null ? String(r.phone) : null,
    hours: r.hours != null ? String(r.hours) : null,
    active: r.active !== false,
    sort_order: r.sort_order != null ? Number(r.sort_order) : 0,
    created_at: r.created_at != null ? String(r.created_at) : null,
  };
}

export function clearZrOfficesCache(wilayaCode?: number): void {
  if (typeof wilayaCode === 'number' && !Number.isNaN(wilayaCode)) {
    wilayaPickupCache.delete(Number(wilayaCode));
  } else {
    wilayaPickupCache.clear();
  }
  officeByIdCache.clear();
}

export async function fetchWilayaPickupOffices(
  wilayaCode: number,
  signal?: AbortSignal
): Promise<FetchWilayaOfficesResult> {
  const code = Number(wilayaCode);
  if (!code || Number.isNaN(code)) {
    return { offices: [], error: null };
  }

  const cached = wilayaPickupCache.get(code);
  if (cached && cached.length > 0) {
    return { offices: cached, error: null };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      offices: [],
      error: { message: 'تعذر الاتصال بقاعدة البيانات', code: 'not_configured' },
    };
  }

  let query = supabase
    .from('zr_offices')
    .select(OFFICE_PUBLIC_COLUMNS)
    .eq('wilaya_code', code)
    .eq('active', true)
    .eq('pickup', true)
    .order('sort_order', { ascending: true })
    .order('commune', { ascending: true })
    .order('name', { ascending: true });

  if (signal) {
    query = query.abortSignal(signal);
  }

  const { data, error } = await query;

  if (error) {
    if (isAbortError(error) || signal?.aborted) {
      return { offices: [], error: null };
    }
    if (isNetworkError(error)) {
      console.warn('[Supabase zr_offices network error]', error.message);
    } else {
      console.error('[Supabase zr_offices Error]', {
        code: error.code,
        message: error.message,
        wilaya_code: code,
      });
    }
    // Never cache empty or failed results
    return {
      offices: [],
      error: {
        message: 'تعذر تحميل قائمة مكاتب ZR EXPRESS. يرجى المحاولة مرة أخرى.',
        code: error.code,
      },
    };
  }

  const rows = ((data as Array<Record<string, unknown>>) || [])
    .map(normalizeZrOfficeRow)
    .filter((o) => o.active && o.pickup);

  // Never cache an empty result
  if (rows.length > 0) {
    wilayaPickupCache.set(code, rows);
    for (const office of rows) {
      if (office.id) officeByIdCache.set(office.id, office);
    }
  }

  return { offices: rows, error: null };
}

export async function fetchZrOfficeById(id: string): Promise<ZrOffice | null> {
  const cleanId = (id || '').trim();
  if (!cleanId) return null;

  const cached = officeByIdCache.get(cleanId);
  if (cached) return cached;

  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase
    .from('zr_offices')
    .select(OFFICE_PUBLIC_COLUMNS)
    .eq('id', cleanId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const normalized = normalizeZrOfficeRow(data as Record<string, unknown>);
  if (normalized.id) {
    officeByIdCache.set(normalized.id, normalized);
  }
  return normalized;
}

export async function fetchAllZrOfficesAdmin(): Promise<ZrOffice[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  const { data, error } = await supabase
    .from('zr_offices')
    .select('*')
    .order('wilaya_code', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('commune', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`${error.code ? `${error.code}: ` : ''}${error.message}`);
  }

  const rows = ((data as Array<Record<string, unknown>>) || []).map(normalizeZrOfficeRow);
  for (const office of rows) {
    if (office.id) officeByIdCache.set(office.id, office);
  }
  return rows;
}

export interface UpsertZrOfficeInput {
  id?: string;
  wilaya_code: number;
  name: string;
  name_ar?: string | null;
  office_type?: string | null;
  pickup: boolean;
  commune: string;
  address?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  hours?: string | null;
  active: boolean;
  sort_order?: number | null;
}

export async function upsertZrOffice(input: UpsertZrOfficeInput): Promise<ZrOffice> {
  if (!supabase) throw new Error('Supabase غير متصل');

  const payload: Record<string, unknown> = {
    wilaya_code: Number(input.wilaya_code),
    name: input.name.trim(),
    name_ar: input.name_ar?.trim() || null,
    office_type: input.office_type?.trim() || 'Hub',
    pickup: Boolean(input.pickup),
    commune: input.commune.trim(),
    address: input.address?.trim() || null,
    postal_code: input.postal_code?.trim() || null,
    phone: input.phone?.trim() || null,
    hours: input.hours?.trim() || '08:00-18:00',
    active: Boolean(input.active),
    sort_order: Number(input.sort_order ?? 0),
  };

  if (input.id) {
    payload.id = input.id;
  }

  const { data, error } = await supabase
    .from('zr_offices')
    .upsert(payload)
    .select('*')
    .single();

  if (error) {
    throw new Error(`${error.code ? `${error.code}: ` : ''}${error.message}`);
  }

  clearZrOfficesCache(Number(input.wilaya_code));
  return normalizeZrOfficeRow(data as Record<string, unknown>);
}

export async function bulkInsertZrOffices(
  rows: Array<Omit<UpsertZrOfficeInput, 'id'>>
): Promise<number> {
  if (!supabase) throw new Error('Supabase غير متصل');
  if (rows.length === 0) return 0;

  const payload = rows.map((r, idx) => ({
    wilaya_code: Number(r.wilaya_code),
    name: r.name.trim(),
    name_ar: r.name_ar?.trim() || null,
    office_type: r.office_type?.trim() || 'Hub',
    pickup: Boolean(r.pickup),
    commune: r.commune.trim(),
    address: r.address?.trim() || null,
    postal_code: r.postal_code?.trim() || null,
    phone: r.phone?.trim() || null,
    hours: r.hours?.trim() || '08:00-18:00',
    active: r.active !== false,
    sort_order: Number(r.sort_order ?? idx + 1),
  }));

  const { data, error } = await supabase
    .from('zr_offices')
    .insert(payload)
    .select('id');

  if (error) {
    throw new Error(`${error.code ? `${error.code}: ` : ''}${error.message}`);
  }

  clearZrOfficesCache();
  return Array.isArray(data) ? data.length : payload.length;
}

export async function deleteZrOffice(id: string, wilayaCode?: number): Promise<void> {
  if (!supabase) throw new Error('Supabase غير متصل');
  const { error } = await supabase.from('zr_offices').delete().eq('id', id);
  if (error) {
    throw new Error(`${error.code ? `${error.code}: ` : ''}${error.message}`);
  }
  clearZrOfficesCache(wilayaCode);
}
