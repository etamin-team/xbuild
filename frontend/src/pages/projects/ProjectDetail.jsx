import ProjectDetailPage from '../../features/projects/ProjectDetailPage';
import { CRM_PROJECTS_CONFIG } from '../../features/projects/apiConfig';

export default function ProjectDetail() {
  return <ProjectDetailPage apiConfig={CRM_PROJECTS_CONFIG} />;
}
