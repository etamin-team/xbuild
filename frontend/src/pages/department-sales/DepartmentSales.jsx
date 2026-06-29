import SalesListPage from '../../features/sales/SalesListPage';
import { SALES_DEPT_SALES_LIST_CONFIG } from '../../features/sales/apiConfig';

export default function DepartmentSales() {
  return <SalesListPage apiConfig={SALES_DEPT_SALES_LIST_CONFIG} />;
}
