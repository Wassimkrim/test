import type { CommuneItem } from '../services/communes';
import type { StoreSettings, WilayaDeliveryMode, ZrOffice } from '../types/store';

export const WILAYA_DELIVERY_MODE_LABELS: Record<WilayaDeliveryMode, string> = {
  both: 'المنزل والمكتب معاً',
  home_only: 'للمنزل فقط',
  desk_only: 'للمكتب فقط (Stop Desk)',
};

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

export const DEFAULT_ZR_OFFICES: ZrOffice[] = [
  { id: 'zr-01-adrar', wilaya_code: 1, commune: 'أدرار', name: 'مكتب أدرار (مركز الفرز)', address: 'بجانب ثانوية المغيلي، خلف المجلس القضائي', pickup: true, active: true },
  { id: 'zr-02-chlef', wilaya_code: 2, commune: 'الشلف', name: 'مكتب الشلف - حي عروج', address: 'حي عروج، وسط مدينة الشلف', pickup: true, active: true },
  { id: 'zr-02-tenes', wilaya_code: 2, commune: 'تنس', name: 'مكتب تنس', address: 'وسط مدينة تنس', pickup: true, active: true },
  { id: 'zr-03-laghouat', wilaya_code: 3, commune: 'الأغواط', name: 'مكتب الأغواط - حي المحافير', address: 'حي المحافير، الأغواط', pickup: true, active: true },
  { id: 'zr-04-oeb', wilaya_code: 4, commune: 'أم البواقي', name: 'مكتب أم البواقي', address: 'وسط المدينة، أم البواقي', pickup: true, active: true },
  { id: 'zr-04-ain-mlila', wilaya_code: 4, commune: 'عين مليلة', name: 'مكتب عين مليلة', address: 'حي وسط المدينة، عين مليلة', pickup: true, active: true },
  { id: 'zr-05-batna', wilaya_code: 5, commune: 'باتنة', name: 'مكتب باتنة', address: 'طريق تازولت / بوعقال، باتنة', pickup: true, active: true },
  { id: 'zr-05-barika', wilaya_code: 5, commune: 'بريكة', name: 'مكتب بريكة', address: 'وسط مدينة بريكة', pickup: true, active: true },
  { id: 'zr-06-bejaia', wilaya_code: 6, commune: 'بجاية', name: 'مكتب بجاية - إديمكو', address: 'حي إديمكو، بجاية', pickup: true, active: true },
  { id: 'zr-06-akbou', wilaya_code: 6, commune: 'أقبو', name: 'مكتب أقبو', address: 'وسط مدينة أقبو', pickup: true, active: true },
  { id: 'zr-07-biskra', wilaya_code: 7, commune: 'بسكرة', name: 'مكتب بسكرة', address: 'المنطقة الغربية / وسط بسكرة', pickup: true, active: true },
  { id: 'zr-08-bechar', wilaya_code: 8, commune: 'بشار', name: 'مكتب بشار', address: 'حي بشار الجديد، بشار', pickup: true, active: true },
  { id: 'zr-09-blida', wilaya_code: 9, commune: 'البليدة', name: 'مكتب البليدة', address: 'حي 1 ماي / وسط البليدة', pickup: true, active: true },
  { id: 'zr-09-boufarik', wilaya_code: 9, commune: 'بوفاريك', name: 'مكتب بوفاريك', address: 'شارع جيش التحرير، بوفاريك', pickup: true, active: true },
  { id: 'zr-10-bouira', wilaya_code: 10, commune: 'البويرة', name: 'مكتب البويرة', address: 'المدينة الجديدة، البويرة', pickup: true, active: true },
  { id: 'zr-10-lakhdaria', wilaya_code: 10, commune: 'الأخضرية', name: 'مكتب الأخضرية', address: 'وسط مدينة الأخضرية', pickup: true, active: true },
  { id: 'zr-11-tamanrasset', wilaya_code: 11, commune: 'تمنراست', name: 'مكتب تمنراست', address: 'وسط مدينة تمنراست', pickup: true, active: true },
  { id: 'zr-12-tebessa', wilaya_code: 12, commune: 'تبسة', name: 'مكتب تبسة', address: 'طريق عنابة، تبسة', pickup: true, active: true },
  { id: 'zr-13-tlemcen', wilaya_code: 13, commune: 'تلمسان', name: 'مكتب تلمسان', address: 'أمام بريد الجزائر / إيمامة، تلمسان', pickup: true, active: true },
  { id: 'zr-13-maghnia', wilaya_code: 13, commune: 'مغنية', name: 'مكتب مغنية', address: 'وسط مدينة مغنية', pickup: true, active: true },
  { id: 'zr-14-tiaret', wilaya_code: 14, commune: 'تيارت', name: 'مكتب تيارت', address: 'حي زعرورة، تيارت', pickup: true, active: true },
  { id: 'zr-15-tizi', wilaya_code: 15, commune: 'تيزي وزو', name: 'مكتب تيزي وزو', address: 'المدينة الجديدة، تيزي وزو', pickup: true, active: true },
  { id: 'zr-15-azazga', wilaya_code: 15, commune: 'عزازقة', name: 'مكتب عزازقة', address: 'وسط مدينة عزازقة', pickup: true, active: true },
  { id: 'zr-16-ain-naadja', wilaya_code: 16, commune: 'جسر قسنطينة', name: 'المقر الرئيسي - عين النعجة', address: 'شارع الورود، عين النعجة القديمة', pickup: true, active: true },
  { id: 'zr-16-bab-ezzouar', wilaya_code: 16, commune: 'باب الزوار', name: 'مكتب باب الزوار', address: 'حي 5 جويلية / قرب الجامعة، باب الزوار', pickup: true, active: true },
  { id: 'zr-16-rouiba', wilaya_code: 16, commune: 'الرويبة', name: 'مكتب الرويبة', address: 'المنطقة الصناعية، الرويبة', pickup: true, active: true },
  { id: 'zr-16-birkhadem', wilaya_code: 16, commune: 'بئر خادم', name: 'مكتب بئر خادم', address: 'وسط بئر خادم', pickup: true, active: true },
  { id: 'zr-16-cheraga', wilaya_code: 16, commune: 'الشراقة', name: 'مكتب الشراقة', address: 'الطريق الرئيسي، الشراقة', pickup: true, active: true },
  { id: 'zr-16-kouba', wilaya_code: 16, commune: 'القبة', name: 'مكتب القبة', address: 'حي قاريدي / القبة القديمة', pickup: true, active: true },
  { id: 'zr-16-bek', wilaya_code: 16, commune: 'برج الكيفان', name: 'مكتب برج الكيفان', address: 'قرب محطة الترامواي، برج الكيفان', pickup: true, active: true },
  { id: 'zr-16-baraki', wilaya_code: 16, commune: 'براقي', name: 'مكتب براقي', address: 'وسط براقي', pickup: true, active: true },
  { id: 'zr-16-birtouta', wilaya_code: 16, commune: 'بئر توتة', name: 'مكتب بئر توتة', address: 'قرب محطة السكة الحديدية، بئر توتة', pickup: true, active: true },
  { id: 'zr-16-ouled-fayet', wilaya_code: 16, commune: 'أولاد فايت', name: 'مكتب أولاد فايت', address: 'وسط أولاد فايت', pickup: true, active: true },
  { id: 'zr-16-reghaia', wilaya_code: 16, commune: 'الرغاية', name: 'مكتب الرغاية', address: 'حي رشيد، الرغاية', pickup: true, active: true },
  { id: 'zr-16-eucalyptus', wilaya_code: 16, commune: 'الكاليتوس', name: 'مركز الكاليتوس', address: 'المنطقة الصناعية الكاليتوس', pickup: true, active: true },
  { id: 'zr-17-djelfa', wilaya_code: 17, commune: 'الجلفة', name: 'مكتب الجلفة', address: 'حي البرج / وسط الجلفة', pickup: true, active: true },
  { id: 'zr-18-jijel', wilaya_code: 18, commune: 'جيجل', name: 'مكتب جيجل', address: 'حي موسى / وسط جيجل', pickup: true, active: true },
  { id: 'zr-19-setif', wilaya_code: 19, commune: 'سطيف', name: 'مكتب سطيف', address: 'حي الهضاب / تندجة، سطيف', pickup: true, active: true },
  { id: 'zr-19-el-eulma', wilaya_code: 19, commune: 'العلمة', name: 'مكتب العلمة', address: 'حي دبي التجاري، العلمة', pickup: true, active: true },
  { id: 'zr-20-saida', wilaya_code: 20, commune: 'سعيدة', name: 'مكتب سعيدة', address: 'وسط مدينة سعيدة', pickup: true, active: true },
  { id: 'zr-21-skikda', wilaya_code: 21, commune: 'سكيكدة', name: 'مكتب سكيكدة', address: 'الممر، وسط مدينة سكيكدة', pickup: true, active: true },
  { id: 'zr-22-sba', wilaya_code: 22, commune: 'سيدي بلعباس', name: 'مكتب سيدي بلعباس', address: 'حي الوئام / سيدي الجيلالي', pickup: true, active: true },
  { id: 'zr-23-annaba', wilaya_code: 23, commune: 'عنابة', name: 'مكتب عنابة', address: 'حي سيدي إبراهيم / واد القبة، عنابة', pickup: true, active: true },
  { id: 'zr-24-guelma', wilaya_code: 24, commune: 'قالمة', name: 'مكتب قالمة', address: 'وسط مدينة قالمة', pickup: true, active: true },
  { id: 'zr-25-ali-mendjeli', wilaya_code: 25, commune: 'الخروب', name: 'مكتب علي منجلي', address: 'المدينة الجديدة علي منجلي', pickup: true, active: true },
  { id: 'zr-25-bellevue', wilaya_code: 25, commune: 'قسنطينة', name: 'مكتب بيلفو - قسنطينة', address: 'حي بيلفو، قسنطينة', pickup: true, active: true },
  { id: 'zr-26-medea', wilaya_code: 26, commune: 'المدية', name: 'مكتب المدية', address: 'وسط مدينة المدية', pickup: true, active: true },
  { id: 'zr-27-mosta', wilaya_code: 27, commune: 'مستغانم', name: 'مكتب مستغانم', address: 'حي صلامندر / وسط المدينة', pickup: true, active: true },
  { id: 'zr-28-msila', wilaya_code: 28, commune: 'المسيلة', name: 'مكتب المسيلة', address: 'حي إشبيلية / وسط المسيلة', pickup: true, active: true },
  { id: 'zr-28-bousaada', wilaya_code: 28, commune: 'بوسعادة', name: 'مكتب بوسعادة', address: 'وسط مدينة بوسعادة', pickup: true, active: true },
  { id: 'zr-29-mascara', wilaya_code: 29, commune: 'معسكر', name: 'مكتب معسكر', address: 'وسط مدينة معسكر', pickup: true, active: true },
  { id: 'zr-30-ouargla', wilaya_code: 30, commune: 'ورقلة', name: 'مكتب ورقلة', address: 'حي بني ثور / وسط ورقلة', pickup: true, active: true },
  { id: 'zr-30-hassi', wilaya_code: 30, commune: 'حاسي مسعود', name: 'مكتب حاسي مسعود', address: 'وسط حاسي مسعود', pickup: true, active: true },
  { id: 'zr-31-bir-el-djir', wilaya_code: 31, commune: 'بئر الجير', name: 'مكتب وهران - بئر الجير', address: 'حي الياسمين / ميلينيوم، بئر الجير', pickup: true, active: true },
  { id: 'zr-31-oran', wilaya_code: 31, commune: 'وهران', name: 'مكتب وهران - مارافال', address: 'حي مارافال، وهران', pickup: true, active: true },
  { id: 'zr-31-es-senia', wilaya_code: 31, commune: 'السانيا', name: 'مكتب السانيا', address: 'وسط السانيا، وهران', pickup: true, active: true },
  { id: 'zr-32-el-bayadh', wilaya_code: 32, commune: 'البيض', name: 'مكتب البيض', address: 'وسط مدينة البيض', pickup: true, active: true },
  { id: 'zr-33-illizi', wilaya_code: 33, commune: 'إليزي', name: 'مكتب إليزي', address: 'وسط مدينة إليزي', pickup: true, active: true },
  { id: 'zr-34-bba', wilaya_code: 34, commune: 'برج بوعريريج', name: 'مكتب برج بوعريريج', address: 'حي 1000 مسكن / وسط المدينة', pickup: true, active: true },
  { id: 'zr-35-boumerdes', wilaya_code: 35, commune: 'بومرداس', name: 'مكتب بومرداس', address: 'حي 800 مسكن / وسط بومرداس', pickup: true, active: true },
  { id: 'zr-35-bordj-menaiel', wilaya_code: 35, commune: 'برج منايل', name: 'مكتب برج منايل', address: 'وسط برج منايل', pickup: true, active: true },
  { id: 'zr-36-el-tarf', wilaya_code: 36, commune: 'الطارف', name: 'مكتب الطارف', address: 'وسط مدينة الطارف', pickup: true, active: true },
  { id: 'zr-37-tindouf', wilaya_code: 37, commune: 'تندوف', name: 'مكتب تندوف', address: 'وسط مدينة تندوف', pickup: true, active: true },
  { id: 'zr-38-tissemsilt', wilaya_code: 38, commune: 'تيسمسيلت', name: 'مكتب تيسمسيلت', address: 'وسط مدينة تيسمسيلت', pickup: true, active: true },
  { id: 'zr-39-el-oued', wilaya_code: 39, commune: 'الوادي', name: 'مكتب الوادي', address: 'حي 19 مارس / وسط الوادي', pickup: true, active: true },
  { id: 'zr-40-khenchela', wilaya_code: 40, commune: 'خنشلة', name: 'مكتب خنشلة', address: 'طريق العيزار، خنشلة', pickup: true, active: true },
  { id: 'zr-41-souk-ahras', wilaya_code: 41, commune: 'سوق أهراس', name: 'مكتب سوق أهراس', address: 'وسط مدينة سوق أهراس', pickup: true, active: true },
  { id: 'zr-42-tipaza', wilaya_code: 42, commune: 'تيبازة', name: 'مكتب تيبازة', address: 'وسط مدينة تيبازة', pickup: true, active: true },
  { id: 'zr-42-kolea', wilaya_code: 42, commune: 'القليعة', name: 'مكتب القليعة', address: 'وسط مدينة القليعة', pickup: true, active: true },
  { id: 'zr-43-mila', wilaya_code: 43, commune: 'ميلة', name: 'مكتب ميلة', address: 'حي صناوة / وسط ميلة', pickup: true, active: true },
  { id: 'zr-43-chelghoum', wilaya_code: 43, commune: 'شلغوم العيد', name: 'مكتب شلغوم العيد', address: 'وسط شلغوم العيد', pickup: true, active: true },
  { id: 'zr-44-ain-defla', wilaya_code: 44, commune: 'عين الدفلى', name: 'مكتب عين الدفلى', address: 'وسط عين الدفلى', pickup: true, active: true },
  { id: 'zr-44-khemis', wilaya_code: 44, commune: 'خميس مليانة', name: 'مكتب خميس مليانة', address: 'وسط خميس مليانة', pickup: true, active: true },
  { id: 'zr-45-naama', wilaya_code: 45, commune: 'المشرية', name: 'مكتب المشرية - النعامة', address: 'وسط مدينة المشرية', pickup: true, active: true },
  { id: 'zr-46-ain-temouchent', wilaya_code: 46, commune: 'عين تموشنت', name: 'مكتب عين تموشنت', address: 'وسط عين تموشنت', pickup: true, active: true },
  { id: 'zr-47-ghardaia', wilaya_code: 47, commune: 'غرداية', name: 'مكتب غرداية', address: 'بوهراوة / وسط غرداية', pickup: true, active: true },
  { id: 'zr-48-relizane', wilaya_code: 48, commune: 'غليزان', name: 'مكتب غليزان', address: 'وسط مدينة غليزان', pickup: true, active: true },
  { id: 'zr-49-timimoun', wilaya_code: 49, commune: 'تيميمون', name: 'مكتب تيميمون', address: 'وسط مدينة تيميمون', pickup: true, active: true },
  { id: 'zr-51-ouled-djellal', wilaya_code: 51, commune: 'أولاد جلال', name: 'مكتب أولاد جلال', address: 'وسط أولاد جلال', pickup: true, active: true },
  { id: 'zr-52-beni-abbes', wilaya_code: 52, commune: 'بني عباس', name: 'مكتب بني عباس', address: 'وسط بني عباس', pickup: true, active: true },
  { id: 'zr-53-in-salah', wilaya_code: 53, commune: 'عين صالح', name: 'مكتب عين صالح', address: 'وسط عين صالح', pickup: true, active: true },
  { id: 'zr-55-touggourt', wilaya_code: 55, commune: 'تقرت', name: 'مكتب تقرت', address: 'وسط مدينة تقرت', pickup: true, active: true },
  { id: 'zr-56-djanet', wilaya_code: 56, commune: 'جانت', name: 'مكتب جانت', address: 'وسط جانت', pickup: true, active: true },
  { id: 'zr-57-el-mghair', wilaya_code: 57, commune: 'المغير', name: 'مكتب المغير', address: 'وسط المغير', pickup: true, active: true },
  { id: 'zr-58-el-meniaa', wilaya_code: 58, commune: 'المنيعة', name: 'مكتب المنيعة', address: 'وسط المنيعة', pickup: true, active: true },
];

export function resolveWilayaDeliveryMode(
  settings: StoreSettings,
  wilayaCode: number | null | undefined
): WilayaDeliveryMode {
  if (wilayaCode === null || wilayaCode === undefined) return 'both';
  const mode = settings.wilaya_delivery_modes?.[String(wilayaCode)];
  if (mode === 'home_only' || mode === 'desk_only' || mode === 'both') {
    return mode;
  }
  return 'both';
}

export function getAllZrOffices(settings: StoreSettings): ZrOffice[] {
  if (Array.isArray(settings.zr_offices)) {
    return settings.zr_offices;
  }
  return DEFAULT_ZR_OFFICES;
}

export function getWilayaOffices(
  settings: StoreSettings,
  wilayaCode: number | null | undefined,
  onlyActive = true
): ZrOffice[] {
  if (wilayaCode === null || wilayaCode === undefined) return [];
  const code = Number(wilayaCode);
  return getAllZrOffices(settings).filter(
    (o) => Number(o.wilaya_code) === code && (!onlyActive || o.active !== false)
  );
}

export function doesOfficeMatchCommune(
  office: ZrOffice,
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
