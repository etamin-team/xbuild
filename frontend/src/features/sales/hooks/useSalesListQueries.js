import { useQuery } from '@tanstack/react-query';
import api from '../../../api';

/**
 * Shared data queries for sales list pages (CRM + Sales Department).
 */
export function useSalesListQueries(apiConfig, filters) {
  const {
    salesApi,
    projectsApi,
    apartmentsApi,
    clientsApi,
    queryKey,
    projectsListQueryKey,
    apartmentsQueryKey,
    clientsListQueryKey,
    apartmentsLimit,
  } = apiConfig;

  const {
    selectedProject,
    appliedDateFrom,
    appliedDateTo,
    debouncedSearch,
  } = filters;

  const projectsQuery = useQuery({
    queryKey: [projectsListQueryKey],
    queryFn: () => api.get(`${projectsApi}?limit=50`),
    select: (r) => r.data,
  });

  const salesQuery = useQuery({
    queryKey: [queryKey, selectedProject, appliedDateFrom, appliedDateTo, debouncedSearch],
    queryFn: () => {
      const p = new URLSearchParams({ limit: '500' });
      if (selectedProject) p.set('projectId', selectedProject);
      if (appliedDateFrom) p.set('dateFrom', appliedDateFrom);
      if (appliedDateTo) p.set('dateTo', appliedDateTo);
      if (debouncedSearch) p.set('search', debouncedSearch);
      return api.get(`${salesApi}?${p}`);
    },
    select: (r) => r.data,
  });

  const apartmentsQuery = useQuery({
    queryKey: [apartmentsQueryKey],
    queryFn: () => api.get(`${apartmentsApi}?limit=${apartmentsLimit}`),
    select: (r) => r.data,
  });

  const clientsQuery = useQuery({
    queryKey: [clientsListQueryKey],
    queryFn: () => api.get(`${clientsApi}?limit=500`),
    select: (r) => r.data,
  });

  return {
    projects: projectsQuery.data,
    sales: salesQuery.data,
    apartments: apartmentsQuery.data,
    clients: clientsQuery.data,
    isLoading: salesQuery.isLoading,
  };
}
