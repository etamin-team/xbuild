import ProjectsPage from '../../features/projects/ProjectsPage';
import { SALES_PROJECTS_CONFIG } from '../../features/projects/apiConfig';

export default function SalesProjects() {
  return <ProjectsPage apiConfig={SALES_PROJECTS_CONFIG} />;
}
