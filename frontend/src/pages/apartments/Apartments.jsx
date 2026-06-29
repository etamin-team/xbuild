import ApartmentsPage from '../../features/apartments/ApartmentsPage';
import { CRM_APARTMENTS_CONFIG } from '../../features/apartments/apiConfig';

export default function Apartments() {
  return <ApartmentsPage apiConfig={CRM_APARTMENTS_CONFIG} />;
}
