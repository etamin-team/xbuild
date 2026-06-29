import {
  Phone, Users, Bell, Mail, MoreHorizontal, Flame, Minus,
} from 'lucide-react';

export const TYPE_CONFIG = {
  call:             { label: 'Қўнғироқ',  Icon: Phone,         color: 'text-blue-600',   bg: 'bg-blue-50',   border: 'border-blue-200'  },
  meeting:          { label: 'Учрашув',    Icon: Users,         color: 'text-violet-600', bg: 'bg-violet-50', border: 'border-violet-200' },
  payment_reminder: { label: 'Эслатма',    Icon: Bell,          color: 'text-amber-600',  bg: 'bg-amber-50',  border: 'border-amber-200'  },
  email:            { label: 'Email',       Icon: Mail,          color: 'text-teal-600',   bg: 'bg-teal-50',   border: 'border-teal-200'   },
  other:            { label: 'Бошқа',      Icon: MoreHorizontal,color: 'text-slate-500',  bg: 'bg-slate-50',  border: 'border-slate-200'  },
};

export const PRIORITY_CONFIG = {
  high:   { label: 'Юқори', Icon: Flame,  stripe: 'bg-red-500',   text: 'text-red-600',   bg: 'bg-red-50',   border: 'border-red-200'   },
  medium: { label: 'Ўрта',  Icon: Minus,  stripe: 'bg-amber-400', text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200' },
  low:    { label: 'Паст',  Icon: Minus,  stripe: 'bg-slate-300', text: 'text-slate-500', bg: 'bg-slate-50', border: 'border-slate-200' },
};

export const STATUS_CONFIG = {
  pending:     { label: 'Кутилмоқда', dot: 'bg-amber-400',  text: 'text-amber-700',  bg: 'bg-amber-50'  },
  in_progress: { label: 'Жараёнда',   dot: 'bg-blue-500',   text: 'text-blue-700',   bg: 'bg-blue-50'   },
  completed:   { label: 'Тугалланди', dot: 'bg-emerald-500',text: 'text-emerald-700',bg: 'bg-emerald-50'},
  cancelled:   { label: 'Бекор',      dot: 'bg-red-400',    text: 'text-red-600',    bg: 'bg-red-50'    },
};

export const STATUS_TABS = [
  { id: 'pending',     label: 'Кутилмоқда' },
  { id: 'in_progress', label: 'Жараёнда'   },
  { id: 'completed',   label: 'Тугалланди' },
  { id: '',            label: 'Барчаси'    },
];
