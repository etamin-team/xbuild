export const formatCurrency = (amount, currency = 'UZS') => {
  if (amount == null) return '—';
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  // Keep up to 3 fraction digits so material unit prices like 0.75 / 7.125 display correctly.
  const n = new Intl.NumberFormat('uz-UZ', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(num);
  return currency === 'UZS' ? `${n} сўм` : `$${n}`;
};

export const formatNumber = (n) => n == null ? '—' : new Intl.NumberFormat('uz-UZ').format(n);

export const formatCompact = (amount) => {
  if (amount == null) return '—';
  const n = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (n >= 1_000_000_000_000) {
    const v = n / 1_000_000_000_000;
    return `${sign}${v % 1 === 0 ? v : v.toFixed(2).replace(/\.?0+$/, '')} трлн`;
  }
  if (n >= 1_000_000_000) {
    const v = n / 1_000_000_000;
    return `${sign}${v % 1 === 0 ? v : v.toFixed(2).replace(/\.?0+$/, '')} млрд`;
  }
  if (n >= 1_000_000) {
    const v = n / 1_000_000;
    return `${sign}${v % 1 === 0 ? v : v.toFixed(1).replace(/\.?0+$/, '')} млн`;
  }
  if (n >= 100_000) {
    const v = n / 1_000;
    return `${sign}${v % 1 === 0 ? v : v.toFixed(0)} минг`;
  }
  return `${sign}${new Intl.NumberFormat('uz-UZ').format(Math.round(n))}`;
};

export const formatCurrencyCompact = (amount) => {
  if (amount == null) return '—';
  return `${formatCompact(amount)} сўм`;
};

export const formatDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export const formatDateTime = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** Whole days until dueAt (end of that calendar day). Negative = overdue. */
export const daysUntilDue = (dueAt) => {
  if (!dueAt) return null;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return null;
  const end = new Date(due);
  end.setHours(23, 59, 59, 999);
  const now = new Date();
  return Math.ceil((end.getTime() - now.getTime()) / 86400000);
};

export const dueLabel = (dueAt) => {
  const days = daysUntilDue(dueAt);
  if (days == null) return null;
  if (days < 0) return `${Math.abs(days)} кун кечикди`;
  if (days === 0) return 'Бугун қайтариш';
  return `${days} кун қолди`;
};

export const formatPercent = (v, d = 1) => v == null ? '—' : `${Number(v).toFixed(d)}%`;

export const formatArea = (a) => a ? `${formatNumber(a)} m²` : '—';

export const getInitials = (first = '', last = '') =>
  `${first[0] || ''}${last[0] || ''}`.toUpperCase();

export const statusConfig = {
  planned:     { label: 'Режада',       color: 'badge-gray'   },
  in_progress: { label: 'Жараёнда',    color: 'badge-blue'   },
  completed:   { label: 'Тугалланган', color: 'badge-green'  },
  cancelled:   { label: 'Бекор',       color: 'badge-red'    },
  on_hold:     { label: 'Тўхтатилган', color: 'badge-yellow' },
  available:   { label: 'Бўш',         color: 'badge-green'  },
  reserved:    { label: 'Банд',        color: 'badge-yellow' },
  sold:        { label: 'Сотилган',    color: 'badge-blue'   },
  blocked:     { label: 'Блокланган',  color: 'badge-red'    },
  pending:     { label: 'Кутилмоқда', color: 'badge-yellow' },
  approved:    { label: 'Тасдиқланган',color: 'badge-green'  },
  rejected:    { label: 'Рад этилган', color: 'badge-red'    },
  active:      { label: 'Фаол',        color: 'badge-green'  },
  inactive:    { label: 'Нофаол',      color: 'badge-gray'   },
  trial:       { label: 'Синов',       color: 'badge-yellow' },
};

export const roleConfig = {
  super_admin:   'Super Admin',
  admin:         'Admin',
  supervisor:    'Назоратчи',
  foreman:       'Прораб',
  storekeeper:   'Омборчи',
  supplier_head: 'Таъминотчилар раҳбари',
  sales_manager: 'Сотув Менежер',
  accountant:    'Бухгалтер',
  viewer:        'Кузатувчи',
  usta:          'Уста',
  quality_inspector: 'Сифат назоратчиси',
  naryadchik:    'Нарядчик',
};

export const stageTypeLabels = {
  site_preparation: 'Майдон тайёрлаш',
  foundation:       'Пойдевор',
  frame:            'Каркас',
  walls:            'Деворлар',
  roofing:          'Том ёпиш',
  engineering:      'Инженерлик',
  finishing:        'Таъмир/безак',
  handover:         'Топшириш',
  custom:           'Бошқа',
};

/** Prefer typed customTypeName when type is Бошқа. */
export function stageTypeLabelOf(stageOrType, customTypeName) {
  if (stageOrType && typeof stageOrType === 'object') {
    const type = stageOrType.type || 'custom';
    const custom = String(stageOrType.customTypeName || '').trim();
    if (type === 'custom' && custom) return custom;
    return stageTypeLabels[type] || type;
  }
  const type = stageOrType || 'custom';
  const custom = String(customTypeName || '').trim();
  if (type === 'custom' && custom) return custom;
  return stageTypeLabels[type] || type;
}
