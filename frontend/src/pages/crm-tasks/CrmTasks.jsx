import CrmTasksPage from '../../features/crm-tasks/CrmTasksPage';
import { CRM_TASKS_CONFIG } from '../../features/crm-tasks/apiConfig';

export default function CrmTasks() {
  return <CrmTasksPage apiConfig={CRM_TASKS_CONFIG} />;
}
