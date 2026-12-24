// Vehicle categories (value stored in English).
export const CAR_CATEGORIES = [
  { en: 'Classic / Vintage', ar: 'كلاسيكية / قديمة' },
  { en: 'American Muscle', ar: 'أمريكية عضلية (Muscle Car)' },
  { en: 'Japanese Performance (JDM)', ar: 'يابانية رياضية (JDM)' },
  { en: 'European Performance', ar: 'أوروبية رياضية' },
  { en: 'Sports Car', ar: 'سيارة رياضية' },
  { en: 'Supercar', ar: 'سوبركار' },
  { en: 'Hypercar', ar: 'هايبركار' },
  { en: 'Luxury', ar: 'فاخرة' },
  { en: 'Off-road / 4x4', ar: 'طرق وعرة / دفع رباعي' },
  { en: 'Pickup Truck', ar: 'بيك أب' },
  { en: 'SUV / Crossover', ar: 'متعددة الاستخدامات (SUV) / كروس أوفر' },
  { en: 'Modified / Custom Build', ar: 'معدّلة / بناء خاص' },
  { en: 'Restomod', ar: 'ريستومود (كلاسيكية بتحديثات حديثة)' },
  { en: 'Race / Track', ar: 'سباقات / حلبات' },
  { en: 'Convertible / Roadster', ar: 'مكشوفة / رودستر' },
  { en: 'Electric Vehicle', ar: 'سيارة كهربائية' },
  { en: 'Motorcycle', ar: 'دراجة نارية' },
];

export const SPECIFICATIONS = [
  { en: 'GCC', ar: 'خليجية' },
  { en: 'Japanese import', ar: 'وارد اليابان' },
  { en: 'American import', ar: 'وارد أمريكا' },
  { en: 'European import', ar: 'وارد أوروبا' },
  { en: 'Other', ar: 'أخرى' },
];

// Business types, grouped. Value stored in English.
export const BUSINESS_GROUPS = [
  {
    en: 'Food & drink', ar: 'المأكولات والمشروبات',
    items: [
      { en: 'Restaurant', ar: 'مطعم' },
      { en: 'Café / Coffee shop', ar: 'مقهى' },
      { en: 'Coffee roastery', ar: 'محمصة قهوة' },
      { en: 'Food kiosk', ar: 'كشك طعام' },
      { en: 'Food truck', ar: 'عربة طعام' },
      { en: 'Desserts', ar: 'حلويات' },
      { en: 'Bakery', ar: 'مخبز' },
      { en: 'Juice & beverages', ar: 'عصائر ومشروبات' },
      { en: 'Specialty food', ar: 'أطعمة متخصصة' },
    ],
  },
  {
    en: 'Automotive', ar: 'السيارات',
    items: [
      { en: 'Garage / Workshop', ar: 'كراج / ورشة' },
      { en: 'Automotive services', ar: 'خدمات السيارات' },
      { en: 'Car detailing', ar: 'العناية التفصيلية بالسيارات' },
      { en: 'Car wash', ar: 'غسيل سيارات' },
      { en: 'PPF / Window tinting', ar: 'أفلام حماية الطلاء / تظليل' },
      { en: 'Wrapping / Paint', ar: 'تغليف / طلاء' },
      { en: 'Performance / Tuning', ar: 'تعديل الأداء' },
      { en: 'Spare parts / Accessories', ar: 'قطع غيار / إكسسوارات' },
      { en: 'Tyres / Wheels', ar: 'إطارات / جنوط' },
      { en: 'Restoration', ar: 'ترميم السيارات' },
      { en: 'Car dealership', ar: 'معرض / وكالة سيارات' },
      { en: 'Car rental / Leasing', ar: 'تأجير سيارات' },
      { en: 'Transport / Recovery', ar: 'نقل / سحب السيارات' },
      { en: 'Insurance / Finance', ar: 'تأمين / تمويل' },
      { en: 'Motorsport / Club', ar: 'رياضة سيارات / نادٍ' },
    ],
  },
  {
    en: 'Retail & lifestyle', ar: 'التجزئة وأسلوب الحياة',
    items: [
      { en: 'Retail business', ar: 'متجر تجزئة' },
      { en: 'Apparel / Fashion', ar: 'ملابس / أزياء' },
      { en: 'Collectibles / Memorabilia', ar: 'مقتنيات / تذكارات' },
      { en: 'Art / Design / Crafts', ar: 'فن / تصميم / حِرف' },
      { en: 'Lifestyle products', ar: 'منتجات أسلوب الحياة' },
      { en: 'Home business', ar: 'مشروع منزلي' },
    ],
  },
  {
    en: 'Media & services', ar: 'الإعلام والخدمات',
    items: [
      { en: 'Photography / Videography', ar: 'تصوير فوتوغرافي / فيديو' },
      { en: 'Automotive media', ar: 'إعلام السيارات' },
      { en: 'Event services', ar: 'خدمات الفعاليات' },
      { en: 'Other', ar: 'أخرى' },
    ],
  },
];

// Plate source: the emirate or country that issued the plate (value stored in English).
export const PLATE_SOURCES = [
  {
    en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة',
    items: [
      { en: 'Abu Dhabi', ar: 'أبوظبي' },
      { en: 'Dubai', ar: 'دبي' },
      { en: 'Sharjah', ar: 'الشارقة' },
      { en: 'Ajman', ar: 'عجمان' },
      { en: 'Umm Al Quwain', ar: 'أم القيوين' },
      { en: 'Ras Al Khaimah', ar: 'رأس الخيمة' },
      { en: 'Fujairah', ar: 'الفجيرة' },
    ],
  },
  {
    en: 'Other GCC countries', ar: 'دول الخليج الأخرى',
    items: [
      { en: 'Saudi Arabia', ar: 'المملكة العربية السعودية' },
      { en: 'Oman', ar: 'سلطنة عُمان' },
      { en: 'Kuwait', ar: 'الكويت' },
      { en: 'Bahrain', ar: 'البحرين' },
      { en: 'Qatar', ar: 'قطر' },
    ],
  },
  { en: 'Other country', ar: 'دولة أخرى' },
];
