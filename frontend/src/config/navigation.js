/** Shared navigation access rules (used by Sidebar + RouteAccess). */

export const STANDALONE = [
  { to: '/dashboard', label: 'Dashboard', roles: ['admin', 'super_admin'], module: 'construction' },
];

export const USTA_GROUP = {
  id: 'usta',
  label: 'Уста',
  children: [
    { to: '/work-journal', label: 'Иш жараёни', roles: ['usta'] },
    { to: '/usta/materials', label: 'Материаллар', roles: ['usta'] },
    { to: '/usta/equipment', label: 'Ускуналар',   roles: ['usta'] },
    { to: '/usta/requests',  label: 'Заявкалар',     roles: ['usta'] },
    { to: '/usta/transfer',  label: 'QR ўтказиш',  roles: ['usta'] },
    { to: '/usta/smeta',     label: 'Смета иши',   roles: ['usta'] },
  ],
};

export const OMBOR_GROUP = null; // merged into the 'warehouse' group below

export const GROUPS = [
  {
    id: 'construction',
    label: 'Қурилиш',
    children: [
      { to: '/projects', label: 'Объектлар', roles: ['admin', 'super_admin', 'supervisor', 'foreman', 'viewer', 'quality_inspector', 'naryadchik'], module: 'construction' },
      { to: '/work-journal', label: 'Иш жараёни', roles: ['admin', 'super_admin', 'foreman', 'quality_inspector'], module: 'construction' },
      { to: '/naryad', label: 'Наряд', roles: ['admin', 'super_admin', 'naryadchik', 'foreman'], module: 'construction' },
      { to: '/stages', label: 'Босқичлар', roles: ['admin', 'super_admin', 'supervisor', 'foreman', 'viewer'], module: 'construction' },
      { to: '/smeta', label: 'Смета', roles: ['admin', 'super_admin', 'foreman'], module: 'construction' },
      { to: '/floor-smeta', label: 'Қават сметаси', roles: ['admin', 'super_admin', 'foreman'], module: 'construction' },
      { to: '/workers', label: 'Ишчилар', roles: ['admin', 'super_admin', 'supervisor', 'foreman'], module: 'construction' },
      { to: '/ustas',   label: 'Усталар',  roles: ['admin', 'super_admin', 'supervisor', 'foreman'], module: 'construction' },
      { to: '/usta-activity', label: 'Усталар фаолияти', roles: ['admin', 'super_admin', 'supervisor', 'foreman'], module: 'construction' },
      { to: '/equipment', label: 'Авто техника', roles: ['admin', 'super_admin', 'supervisor', 'foreman'], module: 'equipment' },
    ],
  },
  {
    id: 'warehouse',
    label: 'Омбор',
    children: [
      { to: '/warehouse', label: 'Омборлар', roles: ['admin', 'super_admin', 'storekeeper', 'foreman', 'viewer'], module: 'warehouse' },
      { to: '/ombor',     label: 'Чиқариш / Қайтариш', roles: ['admin', 'super_admin', 'storekeeper'], module: 'warehouse' },
      { to: '/requests', label: 'Заявкалар', roles: ['admin', 'super_admin', 'storekeeper', 'foreman', 'supervisor'], module: 'warehouse' },
      { to: '/ombor/equipment', label: 'Ускуналар', roles: ['admin', 'super_admin', 'storekeeper'], module: 'warehouse' },
      { to: '/kirim-tarixi', label: 'Кирим тарихи', roles: ['admin', 'super_admin', 'storekeeper'], module: 'warehouse' },
      { to: '/custody',   label: 'Чиқариш тарихи',     roles: ['admin', 'super_admin', 'storekeeper'], module: 'warehouse' },
      { to: '/materials', label: 'Материаллар', roles: ['admin', 'super_admin', 'storekeeper', 'foreman', 'supervisor', 'viewer'], module: 'warehouse' },
      { to: '/suppliers', label: 'Таъминотчилар', roles: ['admin', 'super_admin', 'storekeeper', 'supplier_head'], module: 'warehouse' },
      { to: '/purchases', label: 'Харидлар', roles: ['admin', 'super_admin', 'storekeeper'], module: 'warehouse' },
      { to: '/inventory', label: 'Инвентаризация', roles: ['admin', 'super_admin', 'storekeeper'], module: 'warehouse' },
      { to: '/warehouse-analytics', label: 'Аналитика', roles: ['admin', 'super_admin', 'storekeeper', 'supervisor'], module: 'warehouse' },
    ],
  },
  {
    id: 'crm',
    label: 'CRM',
    children: [
      { to: '/apartments', label: 'Квартиралар', roles: ['admin', 'super_admin', 'sales_manager'], module: 'crm' },
      { to: '/clients', label: 'Мижозлар', roles: ['admin', 'super_admin', 'sales_manager'], module: 'crm' },
      { to: '/sales', label: 'Сотувлар', roles: ['admin', 'super_admin', 'sales_manager', 'accountant'], module: 'crm' },
      { to: '/promo-codes', label: 'Промо-кодлар', roles: ['admin'], module: 'crm' },
      { to: '/crm-tasks', label: 'CRM Вазифалар', roles: ['admin', 'super_admin', 'sales_manager', 'accountant'], module: 'crm' },
    ],
  },
  {
    id: 'sales_department',
    label: 'Сотув бўлими',
    children: [
      { to: '/sales-department/dashboard', label: 'Дашборд', roles: ['admin', 'super_admin'], module: 'sales_department' },
      { to: '/sales-department/projects', label: 'Объектлар', roles: ['admin'], module: 'sales_department' },
      { to: '/sales-department/apartments', label: 'Квартиралар', roles: ['admin', 'super_admin', 'sales_manager'], module: 'sales_department' },
      { to: '/sales-department/clients', label: 'Мижозлар', roles: ['admin', 'super_admin', 'sales_manager'], module: 'sales_department' },
      { to: '/sales-department/sales', label: 'Сотувлар', roles: ['admin', 'super_admin', 'sales_manager', 'accountant'], module: 'sales_department' },
      { to: '/sales-department/crm-tasks', label: 'Вазифалар', roles: ['admin', 'super_admin', 'sales_manager', 'accountant'], module: 'sales_department' },
      { to: '/sales-department/promo-codes', label: 'Промо-кодлар', roles: ['admin'], module: 'sales_department' },
      { to: '/sales-department/contract-templates', label: 'Шартнома шаблонлари', roles: ['admin', 'super_admin'], module: 'sales_department' },
    ],
  },
  {
    id: 'cash',
    label: 'Касса',
    children: [
      { to: '/cashier', label: 'Касса', roles: ['admin', 'super_admin', 'accountant'], module: 'cash' },
      { to: '/debts', label: 'Қарздорлар', roles: ['admin', 'super_admin', 'accountant', 'sales_manager'], module: 'cash' },
      { to: '/debt-ledger', label: 'Қарзлар дафтари', roles: ['admin', 'super_admin', 'accountant', 'sales_manager'], module: 'cash' },
      { to: '/exchange-rates', label: 'Валюта Курслари', roles: ['admin', 'super_admin', 'accountant'], module: 'cash' },
    ],
  },
  {
    id: 'hrm',
    label: 'HRM',
    children: [
      { to: '/hrm/dashboard', label: 'Бошпанель', roles: ['admin', 'super_admin'], module: 'hrm' },
      { to: '/hrm/employees', label: 'Ходимлар', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/departments', label: 'Бўлимлар', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/attendance', label: 'Давомат', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/leaves', label: 'Таътиллар', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/payroll', label: 'HRM Маош', roles: ['admin', 'super_admin', 'supervisor', 'accountant'], module: 'hrm' },
      { to: '/hrm/documents', label: 'Ҳужжатлар', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/recruitment', label: 'Вакансиялар', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/performance', label: 'KPI / OKR', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/overview', label: 'Умумий кўриниш', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/sales', label: 'Сотув аналитикаси', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/salesmanagement', label: 'Сотув ёзувлари', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      { to: '/hrm/salecategories', label: 'Сотув тоифалари', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
      // Face ID / devices: API only — no sold UI; do not add a nav link.
    ],
  },
  {
    id: 'finance',
    label: 'Молия & Таҳлил',
    children: [
      { to: '/finance', label: 'Молия', roles: ['admin', 'super_admin', 'accountant'], module: 'finance' },
      { to: '/reports', label: 'Ҳисоботлар', roles: ['admin', 'super_admin', 'supervisor', 'accountant', 'viewer'], module: 'finance' },
    ],
  },
  {
    id: 'ai',
    label: 'AI',
    children: [
      { to: '/ai', label: 'AI ёрдамчи', roles: ['admin', 'super_admin', 'viewer', 'supervisor'], module: 'ai' },
    ],
  },
  {
    id: 'buxgalteriya',
    label: 'Бухгалтерия',
    children: [
      { to: '/buxgalteriya', label: 'Умумий', roles: ['admin', 'super_admin', 'accountant'], module: 'buxgalteriya' },
      { to: '/invoices', label: 'Инвойслар', roles: ['admin', 'super_admin', 'accountant'], module: 'buxgalteriya' },
      { to: '/payroll', label: 'Бухгалтерия маоши', roles: ['admin', 'super_admin', 'accountant'], module: 'buxgalteriya' },
      { to: '/brigade-contracts', label: 'Бригада шартномалари', roles: ['admin', 'super_admin', 'accountant'], module: 'buxgalteriya' },
      { to: '/cadence', label: 'Ойлик жадвал', roles: ['admin', 'super_admin', 'accountant'], module: 'buxgalteriya' },
    ],
  },
  {
    id: 'system',
    label: 'Тизим',
    children: [
      { to: '/users', label: 'Фойдаланувчилар', roles: ['admin', 'super_admin'] },
      { to: '/notifications', label: 'Хабарнома' },
      { to: '/settings', label: 'Созламалар', roles: ['admin', 'super_admin'] },
      { to: '/profile', label: 'Профил' },
    ],
  },
  {
    id: 'superadmin',
    label: 'Super Admin',
    children: [
      { to: '/super-admin', label: 'Бошқарув панели', roles: ['super_admin'] },
      { to: '/tenants', label: 'Компаниялар', roles: ['super_admin'] },
    ],
  },
  USTA_GROUP,
];

// Route-only access rules (not shown in the sidebar). Used by RouteAccess for
// deep-linked / scanned pages. Longest-prefix match wins in findNavRule, so these
// override a broader parent rule (e.g. /custody/batch is viewable by an usta who
// scanned the handover QR, even though /custody itself is storekeeper-only).
const ROUTE_ONLY = [
  { to: '/custody/batch', roles: ['admin', 'super_admin', 'storekeeper', 'foreman', 'supervisor', 'usta'] },
  // Catch-all so unknown /hrm/* paths are not allow-unknown (longest-prefix
  // match lets specific HRM nav items override, e.g. accountant → /hrm/payroll).
  { to: '/hrm', roles: ['admin', 'super_admin', 'supervisor'], module: 'hrm' },
];

const ALL_NAV_ITEMS = [...STANDALONE, ...GROUPS.flatMap((g) => g.children), ...ROUTE_ONLY];

/** Longest-prefix match for route access rules. Prefer a rule that includes the current role. */
export function findNavRule(pathname, role) {
  let best = null;
  let bestForRole = null;
  for (const item of ALL_NAV_ITEMS) {
    if (pathname === item.to || pathname.startsWith(`${item.to}/`)) {
      if (!best || item.to.length > best.to.length) best = item;
      const roleOk = !item.roles?.length || (role && item.roles.includes(role));
      if (roleOk && (!bestForRole || item.to.length > bestForRole.to.length)) {
        bestForRole = item;
      }
    }
  }
  return bestForRole || best;
}
