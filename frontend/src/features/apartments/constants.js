export const STATUS_BG = {
  available: 'bg-emerald-100 border-emerald-300 text-emerald-900',
  reserved: 'bg-amber-100  border-amber-300  text-amber-900',
  sold: 'bg-blue-100   border-blue-300   text-blue-900',
  blocked: 'bg-red-100    border-red-300    text-red-900',
};

export const STATUS_SOLID = {
  available: 'bg-emerald-500',
  reserved: 'bg-amber-500',
  sold: 'bg-blue-500',
  blocked: 'bg-red-500',
};

export const STATUS_LABEL = {
  available: 'Бўш',
  reserved: 'Банд',
  sold: 'Сотилган',
  blocked: 'Блокланган',
};

export const ROOM_LABEL = { 1: '1-х', 2: '2-х', 3: '3-х', 4: '4+х' };
export const roomLabel = (r) => ROOM_LABEL[Math.min(r || 1, 4)] || '?';

export const ROOM_DOT = { 1: 'bg-sky-400', 2: 'bg-indigo-400', 3: 'bg-violet-500', 4: 'bg-orange-400' };
export const roomDotColor = (r) => ROOM_DOT[Math.min(r || 1, 4)] || 'bg-slate-400';

export const ROOM_OPTS = [
  { v: 1, l: '1-хонали' },
  { v: 2, l: '2-хонали' },
  { v: 3, l: '3-хонали' },
  { v: 4, l: '4-хонали+' },
];

export const PAYMENT_TYPE_LABELS = {
  cash: 'Нақд',
  installment: 'Муддатли тўлов',
  mortgage: 'Ипотека',
  mixed: 'Аралаш',
};

export const DEAL_TYPE_META = {
  reservation: { title: 'Брон қилиш', badge: 'Брон', nextStatus: 'reserved' },
  purchase: { title: 'Сотиб олиш', badge: 'Харид', nextStatus: 'sold' },
};

export const DEFAULT_SELLER = {
  fullName: 'NAMANGAN ISTIQLOL BOG`I MChJ',
  representative: 'A. O. Olimov',
  basis: 'Ustav asosida',
  address: 'Namangan shahri, A. Navoiy ko`chasi 63-uy',
  phone: '+99893 947 77 77',
  accountNumber: '2020 8000 9007 6259 9016',
  bankName: 'Ипотека bank ATIB Namangan viloyat filiali',
  mfo: '00223',
  inn: '304 831 940',
  oked: '41100',
};

export const MAX_FLOOR_PLAN_IMAGES = 5;
