import type { DeliveryRate } from '../types/store';

export interface WilayaCommunes {
  code: string;
  name: string;
  name_ar: string;
  communes: string[];
}

export const ALGERIA_WILAYAS: WilayaCommunes[] = [
  { code: '01', name: 'Adrar', name_ar: 'أدرار', communes: ['أدرار', 'رقان', 'تيميمون', 'أولف', 'زاوية كنتة', 'تسابيت'] },
  { code: '02', name: 'Chlef', name_ar: 'الشلف', communes: ['الشلف', 'تنس', 'وادي الفضة', 'أبو الحسن', 'بوقادير', 'الكريمية', 'الشطية'] },
  { code: '03', name: 'Laghouat', name_ar: 'الأغواط', communes: ['الأغواط', 'أفلو', 'قصر الحيران', 'حاسي الرمل', 'عين ماضي'] },
  { code: '04', name: 'Oum El Bouaghi', name_ar: 'أم البواقي', communes: ['أم البواقي', 'عين البيضاء', 'عين مليلة', 'مسكيانة', 'سيقوس', 'عين فكرون'] },
  { code: '05', name: 'Batna', name_ar: 'باتنة', communes: ['باتنة', 'بريكة', 'عين التوتة', 'آريس', 'مروانة', 'نقاوس', 'تازولت'] },
  { code: '06', name: 'Bejaia', name_ar: 'بجاية', communes: ['بجاية', 'أقبو', 'تازملت', 'سيدي عيش', 'أميزور', 'القصر', 'خراطة', 'سوق الاثنين'] },
  { code: '07', name: 'Biskra', name_ar: 'بسكرة', communes: ['بسكرة', 'طولقة', 'سيدي عقبة', 'زريبة الوادي', 'أورلال', 'القنطرة'] },
  { code: '08', name: 'Bechar', name_ar: 'بشار', communes: ['بشار', 'القنادسة', 'العبادلة', 'بني ونيف', 'تاغيت'] },
  { code: '09', name: 'Blida', name_ar: 'البليدة', communes: ['البليدة', 'بوفاريك', 'الأربعاء', 'موزاية', 'أولاد يعيش', 'بوينان', 'العفرون', 'بوقرة'] },
  { code: '10', name: 'Bouira', name_ar: 'البويرة', communes: ['البويرة', 'الأخضرية', 'سور الغزلان', 'عين بسام', 'مشدالة', 'بشلول'] },
  { code: '11', name: 'Tamanrasset', name_ar: 'تمنراست', communes: ['تمنراست', 'أبلسة', 'عين أمقل', 'تاظروك'] },
  { code: '12', name: 'Tebessa', name_ar: 'تبسة', communes: ['تبسة', 'الشريعة', 'بئر العاتر', 'الونزة', 'العوينات', 'مرسط'] },
  { code: '13', name: 'Tlemcen', name_ar: 'تلمسان', communes: ['تلمسان', 'مغنية', 'شتوان', 'الرمشي', 'غزوات', 'سبدو', 'أولاد ميمون', 'منصورة'] },
  { code: '14', name: 'Tiaret', name_ar: 'تيارت', communes: ['تيارت', 'فرندة', 'السوقر', 'مهدية', 'قصر الشلالة', 'عين الذهب'] },
  { code: '15', name: 'Tizi Ouzou', name_ar: 'تيزي وزو', communes: ['تيزي وزو', 'عزازقة', 'ذراع بن خدة', 'تيقزيرت', 'أزفون', 'الأربعاء ناث إيراثن', 'بوغني', 'ذراع الميزان'] },
  { code: '16', name: 'Alger', name_ar: 'الجزائر العاصمة', communes: ['الجزائر الوسطى', 'باب الزوار', 'حيدرة', 'بئر مراد رايس', 'دالي إبراهيم', 'الشراقة', 'درارية', 'الرويبة', 'الحراش', 'القبة', 'بوزريعة', 'باب الوادي', 'الدار البيضاء', 'برج الكيفان', 'سيدي امحمد', 'المحمدية', 'زرالدة', 'بئر توتة'] },
  { code: '17', name: 'Djelfa', name_ar: 'الجلفة', communes: ['الجلفة', 'عين وسارة', 'مسعد', 'حاسي بحبح', 'دار الشيوخ', 'البيرين'] },
  { code: '18', name: 'Jijel', name_ar: 'جيجل', communes: ['جيجل', 'الطاهير', 'الميلية', 'العوانة', 'سيدي عبد العزيز', 'جيملة'] },
  { code: '19', name: 'Setif', name_ar: 'سطيف', communes: ['سطيف', 'العلمة', 'عين ولمان', 'بوقاعة', 'عين أرنات', 'عين أزال', 'جميلة', 'بني عزيز'] },
  { code: '20', name: 'Saida', name_ar: 'سعيدة', communes: ['سعيدة', 'عين الحجر', 'يوب', 'سيدي بوبكر', 'الحساسنة'] },
  { code: '21', name: 'Skikda', name_ar: 'سكيكدة', communes: ['سكيكدة', 'عزابة', 'القل', 'الحروش', 'تمالوس', 'فلفلة', 'رمضان جمال'] },
  { code: '22', name: 'Sidi Bel Abbes', name_ar: 'سيدي بلعباس', communes: ['سيدي بلعباس', 'تلاغ', 'سفيزف', 'بن باديس', 'رأس الماء', 'عين البرد'] },
  { code: '23', name: 'Annaba', name_ar: 'عنابة', communes: ['عنابة', 'البوني', 'الحجار', 'برحال', 'سيدي عمار', 'شطايبي', 'عين الباردة'] },
  { code: '24', name: 'Guelma', name_ar: 'قالمة', communes: ['قالمة', 'وادي الزناتي', 'بوشقوف', 'هيليوبوليس', 'حمام دباغ', 'قلعة بوصبع'] },
  { code: '25', name: 'Constantine', name_ar: 'قسنطينة', communes: ['قسنطينة', 'الخروب', 'علي منجلي', 'عين عبيد', 'حامة بوزيان', 'ديدوش مراد', 'زيغود يوسف'] },
  { code: '26', name: 'Medea', name_ar: 'المدية', communes: ['المدية', 'البرواقية', 'قصر البخاري', 'تابلاط', 'عين بوسيف', 'بني سليمان'] },
  { code: '27', name: 'Mostaganem', name_ar: 'مستغانم', communes: ['مستغانم', 'عين تادلس', 'سيدي علي', 'مزغران', 'خير الدين', 'حاسي ماماش'] },
  { code: '28', name: 'MSila', name_ar: 'المسيلة', communes: ['المسيلة', 'بوسعادة', 'سيدي عيسى', 'عين الملح', 'مقرة', 'حمام الضلعة'] },
  { code: '29', name: 'Mascara', name_ar: 'معسكر', communes: ['معسكر', 'سيق', 'المحمدية', 'تيغنيف', 'غريس', 'بوحنيفية'] },
  { code: '30', name: 'Ouargla', name_ar: 'ورقلة', communes: ['ورقلة', 'حاسي مسعود', 'الرويسات', 'عين البيضاء', 'سيدي خويلد'] },
  { code: '31', name: 'Oran', name_ar: 'وهران', communes: ['وهران', 'بئر الجير', 'السانية', 'أرزيو', 'عين الترك', 'قديل', 'بطيوة', 'وادي تليلات', 'المرسى الكبير'] },
  { code: '32', name: 'El Bayadh', name_ar: 'البيض', communes: ['البيض', 'الأبيض سيدي الشيخ', 'بوقطب', 'بريزينة'] },
  { code: '33', name: 'Illizi', name_ar: 'إليزي', communes: ['إليزي', 'إن أميناس', 'برج عمر إدريس'] },
  { code: '34', name: 'Bordj Bou Arreridj', name_ar: 'برج بوعريريج', communes: ['برج بوعريريج', 'رأس الوادي', 'المنصورة', 'برج الغدير', 'مجانة'] },
  { code: '35', name: 'Boumerdes', name_ar: 'بومرداس', communes: ['بومرداس', 'بودواو', 'الثنية', 'دلس', 'برج منايل', 'خميس الخشنة', 'يسر', 'قورصو'] },
  { code: '36', name: 'El Tarf', name_ar: 'الطارف', communes: ['الطارف', 'القالة', 'الذرعان', 'بن مهيدي', 'بوثلجة'] },
  { code: '37', name: 'Tindouf', name_ar: 'تندوف', communes: ['تندوف', 'أم العسل'] },
  { code: '38', name: 'Tissemsilt', name_ar: 'تيسمسيلت', communes: ['تيسمسيلت', 'ثنية الحد', 'برج بونعامة', 'خميستي'] },
  { code: '39', name: 'El Oued', name_ar: 'الوادي', communes: ['الوادي', 'قمار', 'الرباح', 'البياضة', 'طالب العربي', 'الدبيلة'] },
  { code: '40', name: 'Khenchela', name_ar: 'خنشلة', communes: ['خنشلة', 'قايس', 'ششار', 'أولاد رشاش', 'بابار'] },
  { code: '41', name: 'Souk Ahras', name_ar: 'سوق أهراس', communes: ['سوق أهراس', 'سدراتة', 'مداوروش', 'تاورة', 'المشروحة'] },
  { code: '42', name: 'Tipaza', name_ar: 'تيبازة', communes: ['تيبازة', 'القليعة', 'بواسماعيل', 'شرشال', 'حجوط', 'فوكة', 'الداموس'] },
  { code: '43', name: 'Mila', name_ar: 'ميلة', communes: ['ميلة', 'شلغوم العيد', 'فرجيوة', 'تاجنانت', 'وادي العثمانية', 'القرارم قوقة'] },
  { code: '44', name: 'Ain Defla', name_ar: 'عين الدفلى', communes: ['عين الدفلى', 'خميس مليانة', 'مليانة', 'العطاف', 'جندل', 'بومدفع'] },
  { code: '45', name: 'Naama', name_ar: 'النعامة', communes: ['النعامة', 'المشرية', 'عين الصفراء', 'عسلة'] },
  { code: '46', name: 'Ain Temouchent', name_ar: 'عين تموشنت', communes: ['عين تموشنت', 'بني صاف', 'حمام بوحجر', 'العامرية', 'المالح'] },
  { code: '47', name: 'Ghardaia', name_ar: 'غرداية', communes: ['غرداية', 'بريان', 'متليلي', 'القرارة', 'ضاية بن ضحوة'] },
  { code: '48', name: 'Relizane', name_ar: 'غليزان', communes: ['غليزان', 'وادي رهيو', 'مازونة', 'سيدي محمد بن علي', 'يلل'] },
  { code: '49', name: 'Timimoun', name_ar: 'تيميمون', communes: ['تيميمون', 'شروين', 'أوقروت'] },
  { code: '50', name: 'Bordj Badji Mokhtar', name_ar: 'برج باجي مختار', communes: ['برج باجي مختار', 'تيمياوين'] },
  { code: '51', name: 'Ouled Djellal', name_ar: 'أولاد جلال', communes: ['أولاد جلال', 'سيدي خالد', 'الدوسن'] },
  { code: '52', name: 'Beni Abbes', name_ar: 'بني عباس', communes: ['بني عباس', 'كرزاز', 'إقلي'] },
  { code: '53', name: 'In Salah', name_ar: 'عين صالح', communes: ['عين صالح', 'إن غار', 'فقارة الزوى'] },
  { code: '54', name: 'In Guezzam', name_ar: 'عين قزام', communes: ['عين قزام', 'تين زواتين'] },
  { code: '55', name: 'Touggourt', name_ar: 'تقرت', communes: ['تقرت', 'تماسين', 'المقارين', 'الطيبات'] },
  { code: '56', name: 'Djanet', name_ar: 'جانت', communes: ['جانت', 'برج الحواس'] },
  { code: '57', name: 'El MGhair', name_ar: 'المغير', communes: ['المغير', 'جامعة', 'سيدي خليل'] },
  { code: '58', name: 'El Meniaa', name_ar: 'المنيعة', communes: ['المنيعة', 'حاسي الفحل', 'حاسي القارة'] },
];

export function buildDefaultDeliveryRates(): DeliveryRate[] {
  return ALGERIA_WILAYAS.map((w) => {
    const codeNum = parseInt(w.code, 10);
    let home = 650;
    let desk = 450;

    if (codeNum === 16) {
      home = 400;
      desk = 250;
    } else if ([9, 35, 42].includes(codeNum)) {
      home = 500;
      desk = 350;
    } else if ([31, 25, 23, 19, 6, 15, 2, 10, 44].includes(codeNum)) {
      home = 600;
      desk = 400;
    } else if ([1, 8, 11, 33, 37, 49, 50, 52, 53, 54, 56, 58].includes(codeNum)) {
      home = 1100;
      desk = 800;
    } else if ([3, 7, 17, 30, 32, 39, 45, 47, 51, 55, 57].includes(codeNum)) {
      home = 850;
      desk = 550;
    }

    return {
      wilaya_code: codeNum,
      wilaya_name: `${w.code} - ${w.name_ar} (${w.name})`,
      home_price: home,
      desk_price: desk,
      return_price: 0,
      enabled: true,
    };
  });
}
