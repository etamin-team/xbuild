import SalesListPage from '../../features/sales/SalesListPage';
import { CRM_SALES_LIST_CONFIG } from '../../features/sales/apiConfig';

export default function Sales() {
  return <SalesListPage apiConfig={CRM_SALES_LIST_CONFIG} />;
}
