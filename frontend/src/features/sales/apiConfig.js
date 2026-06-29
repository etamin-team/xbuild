/** API namespace config for sale detail pages. */
export const CRM_SALE_DETAIL_CONFIG = {
  salesApi: '/sales',
  queryKey: 'sale-detail-page',
  salesListQueryKey: 'sales',
  apartmentsAvailableQueryKey: 'apartments-available',
};

export const SALES_DEPT_SALE_DETAIL_CONFIG = {
  salesApi: '/sales-department/sales',
  queryKey: 'sales-sale-detail-page',
  salesListQueryKey: 'sales-department-sales',
  apartmentsAvailableQueryKey: 'sales-apartments-available',
};

/** API namespace config for sales list pages. */
export const CRM_SALES_LIST_CONFIG = {
  salesApi: '/sales',
  projectsApi: '/projects',
  apartmentsApi: '/apartments',
  clientsApi: '/clients',
  queryKey: 'sales',
  projectsListQueryKey: 'projects-list',
  apartmentsQueryKey: 'apartments-available',
  clientsListQueryKey: 'clients-list',
  statsQueryKey: 'sales-stats',
  routeBase: '/sales',
  apartmentsLimit: 300,
  showManagerFilter: false,
};

export const SALES_DEPT_SALES_LIST_CONFIG = {
  salesApi: '/sales-department/sales',
  projectsApi: '/sales-department/projects',
  apartmentsApi: '/sales-department/apartments',
  clientsApi: '/sales-department/clients',
  queryKey: 'sales-department-sales',
  projectsListQueryKey: 'sales-projects-list',
  apartmentsQueryKey: 'sales-apartments-available',
  clientsListQueryKey: 'sales-clients-list',
  statsQueryKey: 'sales-stats',
  routeBase: '/sales-department/sales',
  apartmentsLimit: 500,
  showManagerFilter: true,
};
