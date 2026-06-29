import ClientsPage from '../../features/clients/ClientsPage';
import { SALES_CLIENTS_CONFIG } from '../../features/clients/constants';

export default function SalesClients() {
  return <ClientsPage apiConfig={SALES_CLIENTS_CONFIG} />;
}
