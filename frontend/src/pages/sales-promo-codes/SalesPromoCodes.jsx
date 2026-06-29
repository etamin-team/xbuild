import { PromoCodesPage } from '../../features/promo-codes/PromoCodesPage';

export default function SalesPromoCodes() {
  return <PromoCodesPage apiBase="/sales-department/promo-codes" queryKey="my-sales-promo-codes" />;
}
