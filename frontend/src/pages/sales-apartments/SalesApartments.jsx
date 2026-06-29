import ApartmentsPage from '../../features/apartments/ApartmentsPage';
import { SALES_APARTMENTS_CONFIG } from '../../features/apartments/apiConfig';

export default function SalesApartments() {
  return <ApartmentsPage apiConfig={SALES_APARTMENTS_CONFIG} />;
}
