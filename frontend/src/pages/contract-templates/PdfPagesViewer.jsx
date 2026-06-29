import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import 'pdfjs-dist/web/pdf_viewer.css';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export const PdfPagesViewer = forwardRef(function PdfPagesViewer(
  { pdfUrl, htmlUrl, fetchHeaders, onMouseUp, scale = 1.3, version },
  ref,
) {
  const containerRef = useRef(null);
  const [state, setState] = useState({ loading: true, error: null, mode: null, pageCount: 0 });

  useImperativeHandle(ref, () => containerRef.current, []);

  useEffect(() => {
    let cancelled = false;
    let pdfDoc = null;
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';
    setState({ loading: true, error: null, mode: null, pageCount: 0 });

    const bust = (url) => `${url}${url.includes('?') ? '&' : '?'}v=${version}`;
    const pdfUrlBusted = bust(pdfUrl);
    const htmlUrlBusted = bust(htmlUrl);

    (async () => {
      try {
        const res = await fetch(pdfUrlBusted, {
          headers: fetchHeaders || {},
          credentials: 'same-origin',
          cache: 'no-cache',
        });

        if (res.status === 503) {
          throw { kind: 'libreoffice_missing' };
        }
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const body = await res.json();
            if (body?.message) msg = body.message;
          } catch {  }
          throw new Error(msg);
        }

        const arrayBuffer = await res.arrayBuffer();
        if (cancelled) return;

        const loadingTask = pdfjsLib.getDocument({
          data: arrayBuffer,
          isEvalSupported: false,
          useSystemFonts: true,
        });
        pdfDoc = await loadingTask.promise;
        if (cancelled) { pdfDoc?.destroy(); return; }

        const numPages = pdfDoc.numPages;
        setState({ loading: true, error: null, mode: 'pdf', pageCount: numPages });

        for (let i = 1; i <= numPages; i++) {
          const page = await pdfDoc.getPage(i);
          if (cancelled) return;

          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale });

          const tc = await page.getTextContent();
          const flat = (tc.items || [])
            .map((item) => (item && typeof item.str === 'string' ? item.str : ''))
            .join('')
            .replace(/\s+/g, '');
          if (flat.length < 3) {
            continue;
          }

          const pageDiv = document.createElement('div');
          pageDiv.className = 'pdf-page';
          pageDiv.style.width = `${viewport.width}px`;
          pageDiv.style.height = `${viewport.height}px`;
          pageDiv.dataset.pageNumber = String(i);

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;

          const textLayerDiv = document.createElement('div');
          textLayerDiv.className = 'textLayer';
          textLayerDiv.style.width = `${viewport.width}px`;
          textLayerDiv.style.height = `${viewport.height}px`;
          textLayerDiv.style.setProperty('--scale-factor', String(scale));

          const badge = document.createElement('div');
          badge.className = 'pdf-page-badge';

          pageDiv.appendChild(canvas);
          pageDiv.appendChild(textLayerDiv);
          pageDiv.appendChild(badge);
          container.appendChild(pageDiv);

          const ctx = canvas.getContext('2d');
          ctx.scale(dpr, dpr);
          await page.render({ canvasContext: ctx, viewport }).promise;
          if (cancelled) return;

          const textLayer = new pdfjsLib.TextLayer({
            textContentSource: page.streamTextContent(),
            container: textLayerDiv,
            viewport,
          });
          await textLayer.render();
          if (cancelled) return;
        }

        const visiblePages = Array.from(container.querySelectorAll('.pdf-page'));
        const visibleCount = visiblePages.length;
        visiblePages.forEach((p, idx) => {
          const b = p.querySelector('.pdf-page-badge');
          if (b) b.textContent = `${idx + 1} / ${visibleCount}`;
        });

        if (!cancelled) {
          setState({ loading: false, error: null, mode: 'pdf', pageCount: visibleCount });
        }
        return;
      } catch (e) {
        if (cancelled) return;

        const isLibreMissing =
          e?.kind === 'libreoffice_missing' ||
          /libreoffice/i.test(e?.message || '');

        if (!isLibreMissing) {
          setState({ loading: false, error: e?.message || 'PDF render error', mode: null, pageCount: 0 });
          return;
        }
      }

      try {
        const res = await fetch(htmlUrlBusted, {
          headers: fetchHeaders || {},
          credentials: 'same-origin',
          cache: 'no-cache',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (cancelled) return;

        const html = json?.data?.html || '';
        container.innerHTML = '';

        const sheet = document.createElement('div');
        sheet.className = 'docx-mammoth-sheet';
        sheet.innerHTML = html;
        container.appendChild(sheet);

        if (cancelled) return;
        setState({ loading: false, error: null, mode: 'docx-fallback', pageCount: 0 });
      } catch (e) {
        if (!cancelled) {
          setState({
            loading: false,
            error: e?.message || 'DOCX render error',
            mode: null,
            pageCount: 0,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
      try { pdfDoc?.destroy(); } catch {  }
    };
  }, [pdfUrl, htmlUrl, version]);

  return (
    <div className="pdf-pages-host">
      {state.loading && (
        <div className="px-4 py-12 text-center text-sm text-slate-400">
          Шартнома тайёрланмоқда{state.pageCount ? ` (${state.pageCount} саҳифа)` : ''}…
        </div>
      )}
      {state.error && !state.loading && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-700">
          Шаблонни кўрсатишда хато: {state.error}
        </div>
      )}
      {state.mode === 'docx-fallback' && !state.loading && (
        <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 space-y-1">
          <p>
            <strong>Соддалаштирилган preview</strong> — барча матн жойида, mapping қўшиш ва сақлаш ишлайди.
          </p>
          <p>
            Word каби <strong>саҳифама-саҳифа</strong> ва тўлиқ форматлашган кўриш учун серверга{' '}
            <strong>Microsoft Word</strong> ёки{' '}
            <a
              href="https://www.libreoffice.org/download/download/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline"
            >
              LibreOffice
            </a>{' '}
            ўрнатилган бўлиши керак. Иккиси ҳам топилмади — серверни қайта юклагандан сўнг автоматик ишга
            тушади.
          </p>
        </div>
      )}
      <div
        ref={containerRef}
        className="pdf-pages"
        onMouseUp={onMouseUp}
        style={{ display: state.loading || state.error ? 'none' : 'flex' }}
      />
    </div>
  );
});

