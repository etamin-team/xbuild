import { useQuery } from '@tanstack/react-query';
import { Navigate, useLocation } from 'react-router-dom';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { useAuthStore } from '../../store/authStore';
import HrmDashboard from './HrmDashboard';
import HrmDepartments from './HrmDepartments';
import HrmPeople from './HrmPeople';
import HrmAttendance from './HrmAttendance';
import HrmLeaves from './HrmLeaves';
import HrmPayroll from './HrmPayroll';
import HrmRecruitment from './HrmRecruitment';
import HrmPerformanceReview from './HrmPerformanceReview';
import HrmDocuments from './HrmDocuments';
import HrmSalesAnalytics from './HrmSalesAnalytics';
import HrmSalesManagement from './HrmSalesManagement';
import HrmSaleCategories from './HrmSaleCategories';
import HrmOverview from './HrmOverview';

const ROUTE_META = {
  dashboard: { title: 'HRM - Кадрлар бошқаруви', wrapped: true },
  overview:  { title: '', wrapped: false },
  employees: { title: '', wrapped: false },
  departments: { title: '', wrapped: false },
  attendance: { title: '', wrapped: false },
  leaves: { title: 'Таътиллар', wrapped: false },
  payroll: { title: 'HRM Маош', wrapped: false },
  recruitment: { title: 'Вакансиялар', wrapped: true },
  performance: { title: 'KPI / OKR', wrapped: true },
  documents: { title: 'Ҳужжатлар', wrapped: true },
  sales:           { title: '', wrapped: false },
  salesmanagement: { title: '', wrapped: false },
  salecategories:  { title: '', wrapped: false },
};

export default function HRM() {
  const location = useLocation();
  const hasModule = useAuthStore(s => s.hasModule);
  const isAdmin = useAuthStore(s => s.isAdmin);
  const section = location.pathname.split('/')[2] || '';
  const hrmHome = isAdmin() ? '/hrm/dashboard' : '/hrm/employees';

  if (!hasModule('hrm')) {
    return <Navigate to="/upgrade" replace />;
  }

  const { data: departments = [], refetch: refetchDepts } = useQuery({
    queryKey: ['hrm-departments'],
    queryFn: () => api.get('/hrm/departments'),
    select: r => r.data?.data || r.data || [],
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['hrm-employees-list'],
    queryFn: () => api.get('/hrm/employees', { params: { limit: 500 } }),
    select: r => r.data?.data || r.data || [],
  });

  if (!section || section === 'hrm') {
    return <Navigate to={hrmHome} replace />;
  }

  if (section === 'dashboard' && !isAdmin()) {
    return <Navigate to={hrmHome} replace />;
  }

  const renderSection = () => {
    switch (section) {
      case 'dashboard':
        return <HrmDashboard />;
      case 'overview':
        return <HrmOverview />;
      case 'employees':
        return <HrmPeople departments={departments} employees={employees} onRefresh={refetchDepts} />;
      case 'departments':
        return <HrmDepartments onRefresh={refetchDepts} />;
      case 'attendance':
        return <HrmAttendance departments={departments} employees={employees} />;
      case 'leaves':
        return <HrmLeaves employees={employees} />;
      case 'payroll':
        return <HrmPayroll />;
      case 'recruitment':
        return <HrmRecruitment departments={departments} />;
      case 'performance':
        return <HrmPerformanceReview employees={employees} />;
      case 'documents':
        return <HrmDocuments employees={employees} />;
      case 'sales':
        return <HrmSalesAnalytics />;
      case 'salesmanagement':
        return <HrmSalesManagement />;
      case 'salecategories':
        return <HrmSaleCategories />;
      default:
        return null;
    }
  };

  const content = renderSection();
  if (!content) return <Navigate to={hrmHome} replace />;

  const meta = ROUTE_META[section];
  if (!meta || !meta.wrapped) return content;

  return <PageWrapper title={meta.title}>{content}</PageWrapper>;
}
