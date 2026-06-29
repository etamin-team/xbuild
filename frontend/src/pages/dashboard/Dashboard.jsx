import DashboardPage from '../../features/dashboard/DashboardPage';
import { CRM_DASHBOARD_CONFIG } from '../../features/dashboard/apiConfig';

export default function Dashboard() {
  return <DashboardPage apiConfig={CRM_DASHBOARD_CONFIG} />;
}
