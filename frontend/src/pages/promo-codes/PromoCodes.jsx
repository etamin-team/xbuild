import { PromoCodesPage } from '../../features/promo-codes/PromoCodesPage';

export default function PromoCodes() {
  return <PromoCodesPage apiBase="/promo-codes" queryKey="my-promo-codes" />;
}
