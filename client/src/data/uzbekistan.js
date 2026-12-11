export const REGIONS_DATA = {
  "Toshkent shahri": [
    "Yunusobod", "Chilonzor", "Mirzo Ulug‘bek", "Yashnobod", "Mirobod",
    "Shayxontohur", "Olmazor", "Uchtepa", "Yakkasaroy", "Sergeli", "Bektemir", "Yangihayot"
  ],
  "Toshkent viloyati": [
    "Chinoz", "Zangiota", "Yangiyo‘l", "Qibray", "Toshkent tumani", "Bo‘stonliq",
    "Chirchiq sh.", "Olmaliq sh.", "Angren sh.", "Bekobod sh.", "Parkent", "Yuqori Chirchiq"
  ],
  "Samarqand": [
    "Samarqand sh.", "Pastdarg‘om", "Urgut", "Toyloq", "Jomboy", "Bulung‘ur",
    "Ishtixon", "Payariq", "Kattaqo‘rg‘on sh.", "Narpay", "Oqdaryo"
  ],
  "Farg‘ona": [
    "Farg‘ona sh.", "Marg‘ilon sh.", "Qo‘qon sh.", "Quva", "Oltiariq",
    "Rishton", "Beshariq", "Uchko‘prik", "Bag‘dod", "Toshloq"
  ],
  "Andijon": [
    "Andijon sh.", "Asaka", "Shahrixon", "Xo‘jaobod", "Qo‘rg‘ontepa",
    "Baliqchi", "Buloqboshi", "Izboskan", "Jalaquduq", "Marhamat"
  ],
  "Namangan": [
    "Namangan sh.", "Chust", "Pop", "Kosonsoy", "To‘raqo‘rg‘on",
    "Uychi", "Yangiqo‘rg‘on", "Uchqo‘rg‘on", "Chortoq"
  ],
  "Buxoro": [
    "Buxoro sh.", "G‘ijduvon", "Kogon sh.", "Vobkent", "Jondor",
    "Romitan", "Shofirkon", "Qorako‘l"
  ],
  "Qashqadaryo": [
    "Qarshi sh.", "Shahrisabz sh.", "Kitob", "Yakkabog‘", "Kasbi",
    "Nishon", "Koson", "G‘uzor"
  ],
  "Surxondaryo": [
    "Termiz sh.", "Denov", "Sherobod", "Sho‘rchi", "Boysun",
    "Sariosiyo", "Qumqo‘rg‘on"
  ],
  "Navoiy": [
    "Navoiy sh.", "Zarafshon sh.", "Karmana", "Qiziltepa", "Xatirchi", "Nurota"
  ],
  "Xorazm": [
    "Urganch sh.", "Xiva sh.", "Xonqa", "Shovot", "Gurlan", "Bog‘ot", "Hazorasp"
  ],
  "Jizzax": [
    "Jizzax sh.", "G‘allaorol", "Zomin", "Paxtakor", "Do‘stlik", "Sharof Rashidov"
  ],
  "Sirdaryo": [
    "Guliston sh.", "Yangiyer sh.", "Shirin sh.", "Boyovut", "Sardoba", "Xovos"
  ],
  "Qoraqalpog‘iston": [
    "Nukus sh.", "Xo‘jayli", "Qo‘ng‘irot", "Beruniy", "To‘rtko‘l", "Chimboy"
  ]
};

export const REGION_COORDS = {
  "Toshkent shahri": [41.2995, 69.2401],
  "Toshkent viloyati": [41.1167, 69.4333],
  "Samarqand": [39.6542, 66.9597],
  "Farg‘ona": [40.3864, 71.7864],
  "Andijon": [40.7821, 72.3442],
  "Namangan": [41.0011, 71.6683],
  "Buxoro": [39.7747, 64.4286],
  "Qashqadaryo": [38.8606, 65.7891],
  "Surxondaryo": [37.2242, 67.2783],
  "Navoiy": [40.0844, 65.3792],
  "Xorazm": [41.5500, 60.6333],
  "Jizzax": [40.1158, 67.8422],
  "Sirdaryo": [40.4897, 68.7842],
  "Qoraqalpog‘iston": [42.4531, 59.6103],
};

export const DEAL_TYPES = [
  { id: 'rent_monthly', label: 'Ijara (Oylik)', group: 'rent' },
  { id: 'rent_daily', label: 'Ijara (Kunlik)', group: 'rent' },
  { id: 'sale_cash', label: 'Sotuv (Naqd)', group: 'sale' },
  { id: 'sale_mortgage', label: 'Sotuv (Ipoteka)', group: 'sale' },
];

export const PROPERTY_TYPES = [
  { id: 'apartment', label: 'Kvartira' },
  { id: 'house_cottage', label: 'Kottej / Hovli' },
  { id: 'new_building', label: 'Yangi qurilgan uy (Novostroyka)' },
  { id: 'commercial', label: 'Ofis / Do‘kon' },
];

export const AMENITIES_LIST = [
  'Wi-Fi',
  'Konditsioner',
  'Kir yuvish mashinasi',
  'Muzlatgich',
  'Mebel',
  'TV',
  'Avtoturargoh (Parkovka)',
  'Balkon',
  'Bolalar maydonchasi',
  'Metroga yaqin',
  'Oila uchun',
  'Talabalar uchun',
  'Qizlar uchun',
  'Bolalar bilan ruxsat',
];

export const AVAILABILITY_LABELS = {
  available: { label: 'Faol (Bo‘sh)', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  viewing: { label: 'Ko‘rilmoqda', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  booked: { label: 'Band qilindi / Sotildi', color: 'bg-slate-200 text-slate-700 border-slate-300' },
};

export function formatPrice(price, currency) {
  const num = Number(price || 0);
  if (currency === 'USD') {
    return `$${num.toLocaleString('en-US')}`;
  }
  return `${num.toLocaleString('uz-UZ')} so‘m`;
}
