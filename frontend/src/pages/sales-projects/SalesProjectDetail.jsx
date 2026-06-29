import ProjectDetailPage from '../../features/projects/ProjectDetailPage';
import { SALES_PROJECTS_CONFIG } from '../../features/projects/apiConfig';

export default function SalesProjectDetail() {
  return <ProjectDetailPage apiConfig={SALES_PROJECTS_CONFIG} />;
}
