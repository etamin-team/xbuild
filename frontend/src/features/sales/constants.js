import { z } from 'zod';
import { Banknote, Calendar, Building2, CreditCard, Layers, X } from 'lucide-react';

export const PAYMENT_TYPE_LABELS = { cash: 'Нақд', installment: 'Муддатли', mortgage: 'Ипотека', mixed: 'Аралаш' };

export const PAYMENT_FILTERS = [
  { key: '', label: 'Барчаси', icon: <Layers size={12} />, active: 'bg-slate-800 text-white border-slate-800', idle: 'bg-white text-slate-600 border-slate-200 hover:border-slate-400' },
  { key: 'cash', label: 'Нақд', icon: <Banknote size={12} />, active: 'bg-emerald-600 text-white border-emerald-600', idle: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
  { key: 'installment', label: 'Муддатли', icon: <Calendar size={12} />, active: 'bg-blue-600 text-white border-blue-600', idle: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100' },
  { key: 'mortgage', label: 'Ипотека', icon: <Building2 size={12} />, active: 'bg-violet-600 text-white border-violet-600', idle: 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100' },
  { key: 'mixed', label: 'Аралаш', icon: <CreditCard size={12} />, active: 'bg-orange-500 text-white border-orange-500', idle: 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100' },
  { key: '__cancelled__', label: 'Бекор', icon: <X size={12} />, active: 'bg-red-600 text-white border-red-600', idle: 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100' },
];

export const saleCreateSchema = z.object({
  apartmentId: z.string().min(1, 'Квартирани танланг'),
  clientId: z.string().min(1, 'Мижозни танланг'),
  paymentType: z.string().min(1, 'Тўлов усулини танланг'),
  initialPayment: z.preprocess((v) => (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v))) ? undefined : Number(v), z.number().min(0).optional()),
  contractDate: z.string().optional(),
  notes: z.string().optional(),
  installmentMonths: z.preprocess((v) => (v === '' || v === undefined) ? 0 : Number(v), z.number().min(0)),
  installmentAmount: z.preprocess((v) => (v === '' || v === undefined) ? 0 : Number(v), z.number().min(0)),
  paymentPlanMethod: z.string().optional(),
});
