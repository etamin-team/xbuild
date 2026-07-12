import { useState } from 'react';
import { Users, Building2, FileText } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import HrmEmployees from './HrmEmployees';
import HrmDepartments from './HrmDepartments';
import HrmDocuments from './HrmDocuments';

const TABS = [
  { key: 'employees',   label: 'Ходимлар',  icon: Users },
  { key: 'departments', label: 'Бўлимлар',  icon: Building2 },
  { key: 'documents',   label: 'Ҳужжатлар', icon: FileText },
];

export default function HrmPeople({ departments, employees, onRefresh }) {
  const [tab, setTab] = useState('employees');

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-center gap-1 px-5 pt-4 bg-white border-b border-slate-100">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                active
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1">
        {tab === 'employees' && <HrmEmployees departments={departments} />}
        {tab === 'departments' && <HrmDepartments onRefresh={onRefresh} />}
        {tab === 'documents' && (
          <PageWrapper title="Ҳужжатлар">
            <HrmDocuments employees={employees} />
          </PageWrapper>
        )}
      </div>
    </div>
  );
}
