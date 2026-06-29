import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../../api';

/**
 * Shared data + mutations for sale detail pages (CRM + Sales Department).
 */
export function useSaleDetailQueries(apiConfig, id, { onPaymentSuccess, onCancelSuccess } = {}) {
  const { salesApi, queryKey, salesListQueryKey, apartmentsAvailableQueryKey } = apiConfig;
  const qc = useQueryClient();

  const saleQuery = useQuery({
    queryKey: [queryKey, id],
    queryFn: () => api.get(`${salesApi}/${id}`),
    select: (res) => res.data,
    enabled: !!id,
  });

  const updatePaymentMut = useMutation({
    mutationFn: ({ scheduleItemId, payload }) => api.put(`${salesApi}/${id}/payment/${scheduleItemId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [queryKey, id] });
      qc.invalidateQueries({ queryKey: [salesListQueryKey] });
      qc.invalidateQueries({ queryKey: ['sales-stats'] });
      toast.success('Тўлов жадвали янгиланди');
      onPaymentSuccess?.();
    },
    onError: (e) => toast.error(e?.message || 'Янгилашда хато'),
  });

  const cancelMut = useMutation({
    mutationFn: (reason) => api.post(`${salesApi}/${id}/cancel`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [queryKey, id] });
      qc.invalidateQueries({ queryKey: [salesListQueryKey] });
      qc.invalidateQueries({ queryKey: [apartmentsAvailableQueryKey] });
      toast.success('Шартнома бекор қилинди');
      onCancelSuccess?.();
    },
    onError: (e) => toast.error(e?.response?.data?.message || e?.message || 'Хато юз берди'),
  });

  return {
    sale: saleQuery.data,
    isLoading: saleQuery.isLoading,
    updatePaymentMut,
    cancelMut,
  };
}
