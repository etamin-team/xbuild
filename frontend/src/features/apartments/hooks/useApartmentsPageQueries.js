import { useQuery } from '@tanstack/react-query';
import api from '../../../api';

/**
 * Core data queries for the apartments chessboard page.
 */
export function useApartmentsPageQueries(cfg, { canProcessDeal }) {
  const projectsQuery = useQuery({
    queryKey: [cfg.queryKeyProjects],
    queryFn: () => api.get(`${cfg.projectsApi}?limit=50`),
    select: (r) => r.data,
  });

  const clientsQuery = useQuery({
    queryKey: [cfg.queryKeyClients],
    queryFn: () => api.get(`${cfg.clientsApi}?limit=300`),
    select: (r) => r.data,
    enabled: canProcessDeal,
  });

  return {
    projects: projectsQuery.data,
    clients: clientsQuery.data,
  };
}
