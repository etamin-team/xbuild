import { useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, User, Calendar, Warehouse, ArrowLeft, CheckCircle2, FileText, Building2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Button } from '../../components/common/Button';
import { LoadingOverlay } from '../../components/common/Spinner';
import { EmptyState } from '../../components/common/EmptyState';
import { formatDateTime, formatNumber } from '../../utils/format';
import { printHtmlViaIframe } from '../../components/common/qrLabel';
import { useAuthStore } from '../../store/authStore';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function CustodyBatchPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const tenant = useAuthStore((s) => s.tenant);
  const user = useAuthStore((s) => s.user);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['custody-batch', code],
    queryFn: () => api.get(`/custody/batch/${encodeURIComponent(code)}`),
    select: (r) => r?.data || null,
    retry: false,
  });

  const confirmBatchMut = useMutation({
    mutationFn: (batchCode) => api.post('/custody/confirm-batch', { batchCode }),
    onSuccess: (res) => {
      const n = res?.data?.confirmed ?? 0;
      toast.success(res?.message || (n ? `${n} та қабул қилинди` : 'Партия тасдиқланди'));
      qc.invalidateQueries({ queryKey: ['custody-batch', code] });
      qc.invalidateQueries({ queryKey: ['custody-mine'] });
    },
    onError: (e) => toast.error(e?.message || 'Хато юз берди'),
  });

  if (isLoading) {
    return (
      <PageWrapper title="Партия">
        <LoadingOverlay />
      </PageWrapper>
    );
  }

  if (isError || !data) {
    return (
      <PageWrapper title="Партия">
        <EmptyState
          icon={Package}
          title="Партия топилмади"
          description={`"${code}" коди бўйича партия мавжуд эмас`}
          action={<Button variant="secondary" onClick={() => navigate('/ombor')}><ArrowLeft size={14} className="mr-1.5" />Орқага</Button>}
        />
      </PageWrapper>
    );
  }

  const usta = data.usta ? `${data.usta.firstName} ${data.usta.lastName}` : '—';
  const issuedBy = data.issuedBy ? `${data.issuedBy.firstName} ${data.issuedBy.lastName}` : '—';
  const blockName = data.block?.name || data.block?.blockName || data.block?.code || '';
  const batchUrl = `${window.location.origin}/custody/batch/${data.batchCode}`;
  const pendingCount = data.pendingConfirmCount
    ?? (data.items || []).filter((it) => it.status === 'active' && it.confirmationStatus === 'pending').length;
  const isRecipient = data.usta && user?._id && String(data.usta._id) === String(user._id);
  const canConfirmBatch = pendingCount > 0 && (
    isRecipient
    || ['admin', 'super_admin', 'storekeeper'].includes(user?.role)
  );

  const printIssueReceipt = () => {
    const company = tenant?.name || 'XBuild';
    const rows = (data.items || []).map((it, i) => `
      <tr>
        <td class="n">${i + 1}</td>
        <td class="name">${escapeHtml(it.name || '—')}</td>
        <td class="floor">${escapeHtml(it.floorLabel || '—')}</td>
        <td class="qty">${formatNumber(it.quantity)} ${escapeHtml(it.unit || '')}</td>
      </tr>
    `).join('');
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<title>Чиқариш квитанцияси — ${escapeHtml(data.batchCode)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Courier New', Courier, monospace; font-size: 12px; color: #111; margin: 0; }
  .wrap { width: 72mm; margin: 0 auto; }
  .center { text-align: center; }
  .title { font-size: 15px; font-weight: 800; margin: 0 0 2px; }
  .sub { font-size: 11px; margin: 0 0 8px; }
  .line { border-top: 1px dashed #222; margin: 8px 0; }
  .meta { font-size: 11px; line-height: 1.45; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { text-align: left; font-size: 10px; border-bottom: 1px solid #222; padding: 3px 0; }
  td { padding: 4px 0; vertical-align: top; border-bottom: 1px dotted #ccc; font-size: 11px; }
  td.n { width: 14px; color: #666; }
  td.floor { width: 52px; white-space: nowrap; }
  td.qty { width: 58px; text-align: right; white-space: nowrap; font-weight: 700; }
  .code { font-size: 12px; font-weight: 800; }
  .foot { margin-top: 10px; font-size: 10px; color: #555; }
  .signs { display: flex; justify-content: space-between; margin-top: 18px; font-size: 10px; }
  .signs div { width: 45%; text-align: center; border-top: 1px solid #222; padding-top: 4px; }
</style></head><body>
<div class="wrap">
  <div class="center">
    <p class="title">${escapeHtml(company)}</p>
    <p class="sub">МАТЕРИАЛ ЧИҚАРИШ КВИТАНЦИЯСИ</p>
  </div>
  <div class="line"></div>
  <div class="meta">
    <div><b>Партия:</b> ${escapeHtml(data.batchCode)}</div>
    <div><b>Сана:</b> ${escapeHtml(formatDateTime(data.issuedAt))}</div>
    <div><b>Уста:</b> ${escapeHtml(usta)}</div>
    <div><b>Омбор:</b> ${escapeHtml(data.warehouse?.name || '—')}</div>
    ${blockName ? `<div><b>Блок:</b> ${escapeHtml(blockName)}</div>` : ''}
    <div><b>Берган:</b> ${escapeHtml(issuedBy)}</div>
  </div>
  <div class="line"></div>
  <table>
    <thead><tr><th>#</th><th>Материал</th><th>Қават</th><th>Миқдор</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="line"></div>
  <div class="meta"><b>Жами:</b> ${(data.items || []).length} тур</div>
  <div class="center" style="margin:10px 0 4px">
    <img id="receipt-qr" alt="QR" width="120" height="120" />
  </div>
  <div class="center code">${escapeHtml(data.batchCode)}</div>
  <p class="foot center">QR сканерлаб партия таркибини кўринг.</p>
  <div class="signs"><div>Омборчи</div><div>Уста</div></div>
</div>
<script src="https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js"><\/script>
<script>
  (function(){
    var url = ${JSON.stringify(batchUrl)};
    if (window.QRCode && QRCode.toDataURL) {
      QRCode.toDataURL(url, { width: 120, margin: 1 }, function(err, dataUrl) {
        if (!err) document.getElementById('receipt-qr').src = dataUrl;
      });
    }
  })();
<\/script>
</body></html>`;
    printHtmlViaIframe(html);
  };

  return (
    <PageWrapper title="Партия таркиби" subtitle={data.batchCode}>
      {canConfirmBatch && (
        <div className="card p-4 mb-4 bg-amber-50 border-amber-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <AlertCircle size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                {pendingCount} та позиция қабул қилишни кутмоқда
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Бу партияни бир босишда тасдиқланг — барча кутилган позициялар қабул қилинади.
              </p>
              <Button
                className="mt-3 w-full sm:w-auto"
                size="xl"
                icon={<CheckCircle2 size={20} />}
                loading={confirmBatchMut.isPending}
                onClick={() => confirmBatchMut.mutate(data.batchCode)}
              >
                Партияни қабул қилдим
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="card p-4 mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <User size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Уста</p>
            <p className="text-sm font-semibold text-slate-800 truncate">{usta}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Warehouse size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Омбор</p>
            <p className="text-sm font-semibold text-slate-800 truncate">{data.warehouse?.name || '—'}</p>
          </div>
        </div>
        {blockName ? (
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Building2 size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Блок</p>
              <p className="text-sm font-semibold text-slate-800 truncate">{blockName}</p>
            </div>
          </div>
        ) : null}
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Calendar size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Сана</p>
            <p className="text-sm font-semibold text-slate-800 truncate">{formatDateTime(data.issuedAt)}</p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm font-semibold text-slate-800">Материаллар ({data.totalItems})</p>
          <div className="flex items-center gap-2">
            <p className="text-xs text-slate-400">Берган: {issuedBy}</p>
            <Button size="sm" variant="secondary" icon={<FileText size={14} />} onClick={printIssueReceipt}>
              Квитанция
            </Button>
          </div>
        </div>
        <div className="hidden sm:grid grid-cols-[1fr_auto_auto] gap-3 px-4 py-2 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
          <span>Материал</span>
          <span>Қават</span>
          <span className="text-right">Миқдор</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {data.items.map((it) => (
            <li key={it._id} className="px-4 py-3 grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_auto] gap-2 sm:gap-3 items-center">
              <div className="min-w-0 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-slate-50 text-slate-500 flex items-center justify-center shrink-0">
                  <Package size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{it.name}</p>
                  {it.status === 'closed' && (
                    <p className="text-[11px] text-emerald-600 inline-flex items-center gap-1">
                      <CheckCircle2 size={11} /> Блокка ўтказилган
                    </p>
                  )}
                  {it.status === 'active' && it.confirmationStatus === 'pending' && (
                    <p className="text-[11px] text-amber-700 font-semibold">Тасдиқлаш керак</p>
                  )}
                  {it.status === 'active' && it.confirmationStatus === 'confirmed' && (
                    <p className="text-[11px] text-emerald-600 inline-flex items-center gap-1">
                      <CheckCircle2 size={11} /> Қабул қилинган
                    </p>
                  )}
                  <p className="sm:hidden text-xs text-slate-500 mt-0.5">{it.floorLabel || 'Қаватсиз'}</p>
                </div>
              </div>
              <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">{it.floorLabel || '—'}</span>
              <span className="font-bold text-blue-700 text-sm text-right whitespace-nowrap">
                {formatNumber(it.quantity)} {it.unit}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4">
        <Button variant="secondary" onClick={() => navigate('/ombor')}>
          <ArrowLeft size={14} className="mr-1.5" />Орқага
        </Button>
      </div>
    </PageWrapper>
  );
}
