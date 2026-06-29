export const PIE_COLORS = ['#059669', '#F59E0B', '#1B4FD8', '#DC2626'];

export const APT_TYPES = [
  { value: 'studio', label: 'Студия' },
  { value: '1br',    label: '1 хонали' },
  { value: '2br',    label: '2 хонали' },
  { value: '3br',    label: '3 хонали' },
  { value: '4br+',   label: '4+ хонали' },
  { value: 'commercial', label: 'Тижорат' },
];

export const APT_STATUSES = [
  { key: 'sold',      label: 'Сотилган', color: '#059669', bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-200' },
  { key: 'reserved',  label: 'Банд',     color: '#F59E0B', bg: 'bg-amber-50',   text: 'text-amber-700',  ring: 'ring-amber-200'   },
  { key: 'available', label: 'Бўш',      color: '#1B4FD8', bg: 'bg-blue-50',    text: 'text-blue-700',   ring: 'ring-blue-200'    },
  { key: 'blocked',   label: 'Блок',     color: '#DC2626', bg: 'bg-red-50',     text: 'text-red-700',    ring: 'ring-red-200'     },
];

export const SMETA_CATS = [
  { value: 'materials', label: 'Материаллар', color: '#3B82F6' },
  { value: 'labor', label: 'Меҳнат', color: '#8B5CF6' },
  { value: 'equipment', label: 'Техника', color: '#F59E0B' },
  { value: 'logistics', label: 'Логистика', color: '#0EA5E9' },
  { value: 'admin', label: 'Бошқарув', color: '#94A3B8' },
  { value: 'other', label: 'Бошқа', color: '#6B7280' },
];

export const SMETA_CAT = Object.fromEntries(SMETA_CATS.map(c => [c.value, c]));

export const PERIODS = [
  { days: 7, label: '7 кун' },
  { days: 30, label: '30 кун' },
  { days: 90, label: '90 кун' },
  { days: 365, label: 'Йил' },
];

export const MONTHS_UZ = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

export const SMETA_CAT_KEYS = ['materials', 'labor', 'equipment', 'logistics', 'admin', 'other'];
