/** Shared API config context for apartments module. */
import { createContext, useContext } from 'react';

export const ApartmentsApiContext = createContext(null);

export function useApartmentsApi() {
  const cfg = useContext(ApartmentsApiContext);
  if (!cfg) throw new Error('ApartmentsApiContext missing');
  return cfg;
}

export const CRM_APARTMENTS_CONFIG = {
  apartmentsApi: '/apartments',
  salesApi: '/sales',
  projectsApi: '/projects',
  clientsApi: '/clients',
  contractsApi: '/contracts',
  contractTemplatesPath: '/contract-templates',
  queryKeyApartments: 'apartments',
  queryKeyProjects: 'apartments-projects-list',
  queryKeyClients: 'apartments-clients-list',
  enableContractTemplates: false,
};

export const SALES_APARTMENTS_CONFIG = {
  apartmentsApi: '/sales-department/apartments',
  salesApi: '/sales-department/sales',
  projectsApi: '/sales-department/projects',
  clientsApi: '/sales-department/clients',
  contractsApi: '/sales-department/contracts',
  contractTemplatesPath: '/sales-department/contract-templates',
  queryKeyApartments: 'sales-apartments',
  queryKeyProjects: 'sales-projects-list',
  queryKeyClients: 'sales-clients-list-for-apartments',
  enableContractTemplates: true,
};
