import { FileText, Download, CheckCircle } from 'lucide-react';

export function GeneratedContractSuccess({ contract, onClose }) {
  return (
    <div className="flex-1 overflow-y-auto px-6 py-8">
      <div className="max-w-md mx-auto text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
          <CheckCircle size={32} className="text-emerald-600" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-1">Шартнома тайёр</h3>
        <p className="text-sm text-slate-500 mb-2">{contract.templateName}</p>
        <p className="text-xs text-slate-400 mb-6 break-all">{contract.fileName}</p>

        <div className="space-y-2.5">
          <a
            href={contract.docxUrl}
            download={contract.fileName}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 shadow-md"
          >
            <Download size={16} />Скачать DOCX
          </a>
          {contract.pdfUrl ? (
            <>
              <a
                href={contract.pdfUrl}
                download={(contract.fileName || 'contract').replace(/\.docx$/i, '.pdf')}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 shadow-md"
              >
                <Download size={16} />Скачать PDF
              </a>
              <a
                href={contract.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                <FileText size={16} />Просмотр (PDF)
              </a>
            </>
          ) : (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-left">
              PDF яратилмади. {contract.pdfError || 'LibreOffice сервер машинасига ўрнатилмаган бўлиши мумкин.'}
            </div>
          )}
        </div>

        <button
          onClick={onClose}
          className="mt-6 px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
        >
          Тайёр
        </button>
      </div>
    </div>
  );
}


