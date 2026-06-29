import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import api from '../../../api';
import { useApartmentsApi } from '../apiConfig';
import { formatDate } from '../../../utils/format';

export function GeneratedContractsList({ saleId }) {
  const cfg = useApartmentsApi();
  if (!cfg.enableContractTemplates) return null;
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['generated-contracts', saleId],
    queryFn: () => api.get(`${cfg.contractsApi}/by-sale/${saleId}`),
    select: (r) => r?.data || [],
    enabled: !!saleId,
    staleTime: 30_000,
  });

  if (isLoading || !items.length) return null;

  return (
    <div className="mt-2 pt-2 border-t border-slate-200 space-y-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Шартнома файллари</p>
      {items.map((c) => (
        <div key={c._id} className="flex items-center justify-between gap-2 text-xs bg-white border border-slate-200 rounded-lg px-2 py-1.5">
          <div className="flex-1 min-w-0">
            <p className="font-medium text-slate-700 truncate">{c.templateName || 'Шартнома'}</p>
            <p className="text-[10px] text-slate-400 truncate">{formatDate(c.createdAt)}</p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {c.docxUrl && (
              <a
                href={c.docxUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="DOCX yuklab olish"
                className="px-2 py-1 rounded-md bg-blue-600 text-white hover:bg-blue-700 flex items-center gap-1"
              >
                <Download size={10} />DOCX
              </a>
            )}
            {c.pdfUrl && (
              <a
                href={c.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="PDF yuklab olish"
                className="px-2 py-1 rounded-md bg-rose-600 text-white hover:bg-rose-700 flex items-center gap-1"
              >
                <Download size={10} />PDF
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}


