import ProjectsPage from '../../features/projects/ProjectsPage';
import { CRM_PROJECTS_CONFIG } from '../../features/projects/apiConfig';

export default function Projects() {
  return <ProjectsPage apiConfig={CRM_PROJECTS_CONFIG} />;
}

export { ProjectCard } from '../../features/projects/ProjectsPage';
