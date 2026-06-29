import SaleDetailPage from '../../features/sales/SaleDetailPage';
import { SALES_DEPT_SALE_DETAIL_CONFIG } from '../../features/sales/apiConfig';

export default function DepartmentSaleDetail() {
  return <SaleDetailPage apiConfig={SALES_DEPT_SALE_DETAIL_CONFIG} />;
}
