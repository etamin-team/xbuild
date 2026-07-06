import DashboardPage from '../../features/dashboard/DashboardPage';
import { SALES_DASHBOARD_CONFIG } from '../../features/dashboard/apiConfig';
import { DashboardExportButtons } from './DashboardExportButtons';

export default function SalesDashboard() {
  return (
    <DashboardPage
      apiConfig={SALES_DASHBOARD_CONFIG}
      apartmentStatsFooter={<DashboardExportButtons apiConfig={SALES_DASHBOARD_CONFIG} />}
    />
  );
}
