import { createContext, useContext } from 'react';

const DashboardConfigContext = createContext(null);
function useDashboardConfig() {
  return useContext(DashboardConfigContext);
}

export { DashboardConfigContext, useDashboardConfig };
