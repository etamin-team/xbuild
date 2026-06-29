import { z } from 'zod';
import {
  HiOutlineBookmark,
  HiOutlineCheckBadge,
  HiOutlineFire,
  HiOutlineSparkles,
  HiOutlineSquares2X2,
  HiOutlineUserMinus,
  HiOutlineUsers,
} from 'react-icons/hi2';

export const SOURCES = ['website', 'referral', 'instagram', 'telegram', 'call', 'walk_in', 'other'];

export const SOURCE_LABELS = {
  website: 'Сайт',
  referral: 'Тавсия',
  instagram: 'Instagram',
  telegram: 'Telegram',
  call: 'Қўнғироқ',
  walk_in: 'Бевосита',
  other: 'Бошқа',
};

export const STATUS_ORDER = ['new', 'interested', 'meeting', 'reserved', 'sold', 'lost'];

export const STATUS_LABELS = {
  new: 'Янги',
  interested: 'Қизиқяпти',
  meeting: 'Учрашув',
  reserved: 'Банд',
  sold: 'Сотиб олган',
  lost: 'Йўқотилган',
};

export const STATUS_COLORS = {
  new: { soft: '#DBEAFE', hard: '#1E40AF' },
  interested: { soft: '#FEF3C7', hard: '#92400E' },
  meeting: { soft: '#EDE9FE', hard: '#5B21B6' },
  reserved: { soft: '#FFEDD5', hard: '#9A3412' },
  sold: { soft: '#D1FAE5', hard: '#065F46' },
  lost: { soft: '#FEE2E2', hard: '#991B1B' },
};

export const STATUS_ICONS = {
  new: HiOutlineSparkles,
  interested: HiOutlineFire,
  meeting: HiOutlineUsers,
  reserved: HiOutlineBookmark,
  sold: HiOutlineCheckBadge,
  lost: HiOutlineUserMinus,
};

export const clientSchema = z.object({
  firstName: z.string().min(2, 'Исмни киритинг'),
  lastName: z.string().min(2, 'Фамилияни киритинг'),
  phone: z.string().min(9, 'Телефон рақамини киритинг'),
  email: z.union([z.string().email('Нотўғри email'), z.literal('')]).optional(),
  company: z.string().optional(),
  source: z.string().optional(),
  status: z.string().optional(),
  budget: z.preprocess(
    (v) => (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? undefined : Number(v)),
    z.number().min(0).optional(),
  ),
  address: z.string().optional(),
  notes: z.string().optional(),
});

export const defaultClientFormValues = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  company: '',
  source: 'other',
  status: 'new',
  budget: undefined,
  address: '',
  notes: '',
};

export function normalizeClientsCache(v) {
  if (Array.isArray(v)) return v;
  if (Array.isArray(v?.data)) return v.data;
  return [];
}

export function withPatchedCache(prev, nextList) {
  if (Array.isArray(prev)) return nextList;
  if (prev && typeof prev === 'object') return { ...prev, data: nextList };
  return nextList;
}

export function clientSortValue(client, key) {
  if (key === 'name') return `${client.firstName || ''} ${client.lastName || ''}`.toLowerCase();
  if (key === 'budget') return Number(client.budget || 0);
  if (key === 'source') return (SOURCE_LABELS[client.source] || '').toLowerCase();
  if (key === 'createdAt') return new Date(client.createdAt || 0).getTime();
  return (client[key] || '').toString().toLowerCase();
}

/** API namespace config for clients CRM pages. */
export const CRM_CLIENTS_CONFIG = {
  apiBase: '/clients',
  queryKey: 'clients',
  variant: 'crm',
};

export const SALES_CLIENTS_CONFIG = {
  apiBase: '/sales-department/clients',
  queryKey: 'sales-clients',
  variant: 'sales',
};
