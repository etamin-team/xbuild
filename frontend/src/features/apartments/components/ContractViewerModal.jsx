import { useState } from 'react';
import { X, Download, Expand, Minimize2 } from 'lucide-react';
import { getContractHtml, downloadContractDoc } from '../utils';

export function ContractViewerModal({ sale, onClose }) {
  const [isWide, setIsWide] = useState(true);
  if (!sale) return null;

  return (
    <div className="fixed inset-0 z-[10001] bg-slate-950/70 backdrop-blur-sm p-3 sm:p-6">
      <div className={`mx-auto h-full rounded-[30px] bg-white shadow-2xl border border-white/30 overflow-hidden flex flex-col ${isWide ? 'max-w-[96vw]' : 'max-w-5xl'}`}>
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Word кўриниши</p>
            <h3 className="text-lg font-bold text-slate-900">КЎП ҚАВАТЛИ УЙДА ЖОЙЛАШГАН ХОНАДОН ОЛДИ-СОТДИ ШАРТНОМАСИ</h3>
            <p className="text-sm text-slate-500">№{sale.contractNumber}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setIsWide((prev) => !prev)} className="h-10 px-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center gap-2">
              {isWide ? <Minimize2 size={15} /> : <Expand size={15} />}
              {isWide ? 'Kichraytirish' : 'To`liq ekran'}
            </button>
            <button onClick={() => downloadContractDoc(sale)} className="h-10 px-3 rounded-xl bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-2">
              <Download size={15} />
              Word yuklash
            </button>
            <button onClick={onClose} className="h-10 w-10 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50">
              <X size={16} className="mx-auto" />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-slate-200/80 p-3 sm:p-5">
          <iframe title="contract-preview" srcDoc={getContractHtml(sale)} className="h-full w-full rounded-2xl border border-slate-300 bg-white" />
        </div>
      </div>
    </div>
  );
}


