import SaleDetailPage from '../../features/sales/SaleDetailPage';
import { CRM_SALE_DETAIL_CONFIG } from '../../features/sales/apiConfig';

export default function SaleDetail() {
  return <SaleDetailPage apiConfig={CRM_SALE_DETAIL_CONFIG} />;
}
