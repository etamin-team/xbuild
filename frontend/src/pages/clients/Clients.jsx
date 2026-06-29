import ClientsPage from '../../features/clients/ClientsPage';
import { CRM_CLIENTS_CONFIG } from '../../features/clients/constants';

export default function Clients() {
  return <ClientsPage apiConfig={CRM_CLIENTS_CONFIG} />;
}
