import CrmTasksPage from '../../features/crm-tasks/CrmTasksPage';
import { SALES_CRM_TASKS_CONFIG } from '../../features/crm-tasks/apiConfig';

export default function SalesCrmTasks() {
  return <CrmTasksPage apiConfig={SALES_CRM_TASKS_CONFIG} />;
}
