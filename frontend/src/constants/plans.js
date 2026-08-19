import { Building2, Package, Shield, Star, Users, Zap } from 'lucide-react';

/** Keep in sync with backend/src/config/plans.js */
export const PLANS = [
  {
    key: 'starter',
    name: 'Starter',
    price: '2 990 000',
    period: "so'm/oy",
    badge: '',
    icon: Zap,
    color: 'from-slate-500 to-slate-700',
    ring: 'ring-slate-400/40',
    modules: ['construction', 'warehouse'],
    limits: { projects: 1, users: 5, warehouses: 1, skus: 100 },
    roles: ['admin', 'supervisor', 'foreman', 'storekeeper', 'supplier_head'],
    sections: ['Obektlar', 'Bosqichlar', 'Omborlar', 'Materiallar'],
    highlights: ['Kichik jamoa', 'Qurilish + ombor'],
    features: [
      '1 ta loyiha',
      '5 ta foydalanuvchi',
      '1 ta ombor',
      '100 SKU',
      'Qurilish moduli',
      'Asosiy ombor',
    ],
  },
  {
    key: 'warehouse_pro',
    name: 'Ombor',
    price: '3 290 000',
    period: "so'm/oy",
    badge: 'Ombor',
    icon: Package,
    color: 'from-emerald-600 to-teal-700',
    ring: 'ring-emerald-400/50',
    modules: ['warehouse'],
    limits: { projects: 1, users: 8, warehouses: 1, skus: 150 },
    roles: ['admin', 'storekeeper', 'supplier_head', 'foreman', 'supervisor'],
    sections: [
      'Omborlar',
      'Chiqarish / Qaytarish',
      'Chiqarish tarixi',
      'Materiallar',
      "Ta'minotchilar",
      'Xaridlar',
      'Inventarizatsiya',
      'Analitika',
    ],
    highlights: ['Faqat ombor', 'Starterdan biroz yuqori'],
    features: [
      '1 ta loyiha',
      '8 ta foydalanuvchi',
      '1 ta ombor',
      '150 SKU',
      'Barcha ombor bo\'limlari',
      'Omborchi, prorab rollari',
    ],
  },
  {
    key: 'professional',
    name: 'Professional',
    price: '6 990 000',
    period: "so'm/oy",
    badge: 'Mashhur',
    icon: Shield,
    color: 'from-blue-600 to-blue-800',
    ring: 'ring-blue-400/50',
    modules: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'buxgalteriya'],
    limits: { projects: 3, users: 30, warehouses: 3, skus: 500 },
    roles: ['admin', 'supervisor', 'foreman', 'storekeeper', 'supplier_head', 'sales_manager', 'accountant', 'usta', 'quality_inspector', 'naryadchik'],
    sections: ['Qurilish', 'Ombor', 'CRM', 'Moliya', 'Texnika', 'Buxgalteriya'],
    highlights: ['O\'rta kompaniya', 'CRM va moliya'],
    features: [
      '3 ta loyiha',
      '30 ta foydalanuvchi',
      '3 ta ombor',
      '500 SKU',
      'CRM va savdo',
      'Moliya moduli',
      'Buxgalteriya moduli',
      'Texnika moduli',
    ],
  },
  {
    key: 'sales_pro',
    name: 'Sales & HR',
    price: '4 990 000',
    period: "so'm/oy",
    badge: 'Sotuv',
    icon: Users,
    color: 'from-orange-500 to-red-600',
    ring: 'ring-orange-400/50',
    modules: ['sales_department', 'cash', 'hrm', 'crm', 'buxgalteriya'],
    limits: { projects: 3, users: 15, warehouses: 0, skus: 0 },
    roles: ['admin', 'sales_manager', 'accountant', 'supervisor'],
    sections: ['Sotuv bo\'limi', 'Kassa', 'HRM', 'CRM mijozlar', 'Buxgalteriya'],
    highlights: ['Ko\'chmas mulk', 'HRM va kassa'],
    features: [
      '3 ta loyiha',
      '15 ta foydalanuvchi',
      'Sotuv bo\'limi',
      'Kassa moduli',
      'HRM va oylik maosh',
      'CRM mijozlar',
      'Buxgalteriya moduli',
    ],
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    price: '14 990 000',
    period: "so'm/oy",
    badge: 'To\'liq',
    icon: Star,
    color: 'from-indigo-600 to-blue-700',
    ring: 'ring-indigo-400/50',
    modules: ['construction', 'warehouse', 'crm', 'finance', 'equipment', 'hrm', 'ai', 'cash', 'sales_department', 'buxgalteriya'],
    limits: { projects: 9999, users: 9999, warehouses: 9999, skus: 9999 },
    roles: ['admin', 'supervisor', 'foreman', 'storekeeper', 'supplier_head', 'sales_manager', 'accountant', 'usta', 'viewer', 'quality_inspector', 'naryadchik'],
    sections: ['Barcha modullar va rollar'],
    highlights: ['Yirik holding', 'Barcha modullar'],
    features: [
      'Cheksiz loyiha',
      'Cheksiz foydalanuvchi',
      'Barcha modullar',
      'AI yordamchi',
      'Ustuvor qo\'llab-quvvatlash',
      'API integratsiya',
    ],
  },
];

export const ADDONS = [
  {
    key: 'buxgalteriya',
    name: 'Buxgalteriya moduli',
    description: 'Маош, ойлик жадвал, пул оқими ва ҳисоб-китоб.',
    includedIn: ['enterprise', 'sales_pro', 'professional', 'trial'],
    icon: Shield,
  },
  {
    key: 'hrm',
    name: 'HRM moduli',
    description: 'Kadrlar, davomat, maosh va rekruting.',
    includedIn: ['enterprise', 'sales_pro'],
    icon: Users,
  },
  {
    key: 'cash',
    name: 'Kassa',
    description: 'Kassa, qarzdorlar, qarzdorlar daftari va valyuta kurslari.',
    includedIn: ['enterprise', 'sales_pro'],
    icon: Building2,
  },
];

export const MODULE_LABELS = {
  construction: 'Қурилиш',
  warehouse: 'Омбор',
  crm: 'CRM',
  finance: 'Молия',
  equipment: 'Техника',
  hrm: 'HRM',
  ai: 'AI',
  cash: 'Касса',
  sales_department: 'Сотув бўлими',
  buxgalteriya: 'Бухгалтерия',
};

/** Human-readable plan names for selects / badges (keys stay English in DB). */
export const PLAN_KEY_LABELS = {
  trial: 'Trial',
  starter: 'Starter',
  warehouse_pro: 'Ombor',
  professional: 'Professional',
  enterprise: 'Enterprise',
  sales_pro: 'Sales Pro',
};

export function formatPlan(plan) {
  return PLAN_KEY_LABELS[plan] || plan || '—';
}

export const LIMIT_LABELS = {
  projects: 'Loyiha',
  users: 'Foydalanuvchi',
  warehouses: 'Ombor',
  skus: 'SKU',
};

export const ROLE_LABELS = {
  admin: 'Admin',
  supervisor: 'Nazoratchi',
  foreman: 'Prorab',
  storekeeper: 'Omborchi',
  supplier_head: 'Таъминотчилар раҳбари',
  sales_manager: 'Sotuv manager',
  accountant: 'Buxgalter',
  usta: 'Usta',
  quality_inspector: 'Sifat nazoratchisi',
  naryadchik: 'Naryadchik',
  viewer: 'Kuzatuvchi',
};

export function formatLimit(value, key) {
  if (value >= 9999) return 'Cheksiz';
  if (key === 'warehouses' && value === 0) return '—';
  if (key === 'skus' && value === 0) return '—';
  return String(value);
}

export function formatRole(role) {
  return ROLE_LABELS[role] || role;
}

export function formatModule(module) {
  return MODULE_LABELS[module] || module.replace(/_/g, ' ');
}
