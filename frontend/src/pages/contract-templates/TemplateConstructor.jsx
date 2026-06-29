import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  X, Save, RotateCcw, Plus, Trash2, MousePointerClick,
  Search, ChevronDown, ChevronUp, Info,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { useAuthStore } from '../../store/authStore';
import { PdfPagesViewer } from './PdfPagesViewer';
import api from '../../api';

export function TemplateConstructor({ template, onClose }) {
  const qc = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const previewRef = useRef(null);

  const [mappings, setMappings] = useState(() =>
    Array.isArray(template?.mappings) ? template.mappings.map((m) => ({ ...m })) : [],
  );
  const [selectedText, setSelectedText] = useState('');
  const [pickedPlaceholder, setPickedPlaceholder] = useState(null);
  const [search, setSearch] = useState('');
  const [groupOpen, setGroupOpen] = useState({});

  const [previewBust, setPreviewBust] = useState(0);

  const { data: catalog = [] } = useQuery({
    queryKey: ['contract-template-placeholders'],
    queryFn: () => api.get('/sales-department/contracts/_meta/placeholders'),
    select: (r) => r?.data || [],
    staleTime: 5 * 60 * 1000,
  });

  const pdfUrl = `/api/v1/sales-department/contracts/templates/${template._id}/preview-pdf`;
  const htmlUrl = `/api/v1/sales-department/contracts/templates/${template._id}/preview`;
  const fetchHeaders = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};

  const saveMut = useMutation({
    mutationFn: (newMappings) =>
      api.put(`/sales-department/contracts/templates/${template._id}/mappings`, {
        mappings: newMappings,
      }),
    onSuccess: () => {
      toast.success('Шаблон сақланди');
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      setPreviewBust((n) => n + 1);
    },
    onError: (e) => toast.error(e?.message || 'Сақлашда хато'),
  });

  const resetMut = useMutation({
    mutationFn: () => api.post(`/sales-department/contracts/templates/${template._id}/reset`),
    onSuccess: () => {
      toast.success('Шаблон асл ҳолатига қайтарилди');
      setMappings([]);
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      setPreviewBust((n) => n + 1);
    },
    onError: (e) => toast.error(e?.message || 'Хато'),
  });

  const readPreviewSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return null;
    const previewEl = previewRef.current;
    if (!previewEl) return null;
    if (!previewEl.contains(sel.anchorNode) || !previewEl.contains(sel.focusNode)) return null;
    let text = sel.toString().replace(/\s+/g, ' ').trim();
    if (!text || text.length > 500) return null;
    return text;
  };

  const handlePreviewMouseUp = () => {
    const text = readPreviewSelection();
    if (text) setSelectedText(text);
  };

  const captureSelection = () => {
    const text = readPreviewSelection();
    if (!text) {
      toast.error('Аввал шартномадан матнни белгиланг (сичқонча билан)');
      return;
    }
    setSelectedText(text);
  };

  const addMapping = () => {
    const sText = selectedText.trim();
    if (!sText) return toast.error('Шартнома матнидан танланг');
    if (!pickedPlaceholder) return toast.error('Placeholder танланг');
    setMappings((prev) => [...prev, { search: sText, placeholder: pickedPlaceholder }]);
    setPickedPlaceholder(null);
    window.getSelection?.()?.removeAllRanges?.();
  };

  const removeMapping = (idx) => {
    setMappings((prev) => prev.filter((_, i) => i !== idx));
  };

  const save = () => {
    saveMut.mutate(mappings);
  };

  const dirty = useMemo(() => {
    const saved = Array.isArray(template?.mappings) ? template.mappings : [];
    if (saved.length !== mappings.length) return true;
    return saved.some(
      (m, i) => mappings[i]?.search !== m.search || mappings[i]?.placeholder !== m.placeholder,
    );
  }, [mappings, template?.mappings]);

  const occurrenceIndex = useMemo(() => {
    const counts = {};
    return mappings.map((m) => {
      counts[m.search] = (counts[m.search] || 0) + 1;
      return counts[m.search];
    });
  }, [mappings]);

  const occurrenceTotal = useMemo(() => {
    const totals = {};
    for (const m of mappings) totals[m.search] = (totals[m.search] || 0) + 1;
    return totals;
  }, [mappings]);

  const matchCount = useMemo(() => {
    if (!selectedText) return 0;
    const container = previewRef.current;
    if (!container) return 0;
    const flat = (container.textContent || '').replace(/\s+/g, ' ');
    const needle = selectedText.replace(/\s+/g, ' ');
    if (!needle) return 0;
    let n = 0;
    let pos = 0;
    while (true) {
      const idx = flat.indexOf(needle, pos);
      if (idx === -1) break;
      n += 1;
      pos = idx + needle.length;
      if (n > 999) break;
    }
    return n;
  }, [selectedText, previewBust]);

  const consumedForCurrent = useMemo(() => {
    if (!selectedText) return 0;
    return mappings.filter((m) => m.search === selectedText).length;
  }, [selectedText, mappings]);

  const grouped = useMemo(() => {
    const groups = {};
    for (const item of catalog) {
      if (!groups[item.group]) groups[item.group] = [];
      groups[item.group].push(item);
    }
    return groups;
  }, [catalog]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return grouped;
    const out = {};
    for (const [g, items] of Object.entries(grouped)) {
      const matched = items.filter(
        (i) =>
          i.key.toLowerCase().includes(q) ||
          i.label.toLowerCase().includes(q) ||
          (i.example || '').toLowerCase().includes(q),
      );
      if (matched.length) out[g] = matched;
    }
    return out;
  }, [grouped, search]);

  const groupLabels = {
    client: 'Mijoz / Сотиб олувчи',
    apartment: 'Kvartira',
    project: 'Loyiha',
    contract: 'Shartnoma',
    money: 'Pul / Молия',
    mixed: 'Aralash to`lov',
    manager: 'Sotuv menejeri',
    meta: 'Generatsiya',
  };

  useEffect(() => {
    if (search) {
      const all = {};
      for (const k of Object.keys(filteredGroups)) all[k] = true;
      setGroupOpen(all);
    } else if (Object.keys(groupOpen).length === 0) {
      setGroupOpen({ client: true, apartment: true });
    }
  }, [search]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex flex-col">
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex items-center gap-4 shrink-0">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-slate-400">Шаблон конструктори</p>
          <h2 className="font-bold text-slate-900 text-base truncate">{template.name}</h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            icon={RotateCcw}
            onClick={() => {
              if (window.confirm('Барча placeholder’ларни ўчириб, шаблонни асл ҳолатига қайтаришни тасдиқлайсизми?')) {
                resetMut.mutate();
              }
            }}
            loading={resetMut.isPending}
          >
            Reset
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Save}
            onClick={save}
            loading={saveMut.isPending}
            disabled={!dirty}
          >
            {dirty ? `Сақлаш (${mappings.length})` : 'Сақланди'}
          </Button>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            title="Ёпиш"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-0">
        <div className="bg-slate-100 overflow-y-auto">
          <div className="max-w-3xl mx-auto p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <MousePointerClick size={12} />
                Сичқонча билан матнни белгиланг — ўнг тарафда автоматик кўринади
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={captureSelection}
                title="Танловни қайта олиш"
              >
                Қайта олиш
              </Button>
            </div>

            <PdfPagesViewer
              ref={previewRef}
              pdfUrl={pdfUrl}
              htmlUrl={htmlUrl}
              fetchHeaders={fetchHeaders}
              onMouseUp={handlePreviewMouseUp}
              version={previewBust}
            />
          </div>
        </div>

        <div className="bg-white border-l border-slate-200 overflow-y-auto flex flex-col">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 sticky top-0 z-10">
            <p className="text-xs font-semibold text-slate-700 mb-2">Янги mapping қўшиш</p>

            <label className="text-[11px] text-slate-500 block mb-1">1. Шартномадан матн</label>
            <div className="flex gap-2 mb-1.5">
              <input
                value={selectedText}
                onChange={(e) => setSelectedText(e.target.value)}
                placeholder="Чап тарафдан матнни белгиланг..."
                className="input text-xs flex-1"
              />
            </div>
            {selectedText && (() => {
              const willReplaceAll = consumedForCurrent === 0 && matchCount >= 1;
              const remaining = Math.max(0, matchCount - consumedForCurrent);
              return (
                <div
                  className={`text-[10px] mb-2 px-2 py-1 rounded ${
                    matchCount === 0
                      ? 'bg-rose-50 text-rose-700'
                      : willReplaceAll
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {matchCount === 0
                    ? 'Топилмади — танловни текширинг'
                    : willReplaceAll
                      ? matchCount === 1
                        ? 'Топилди: 1 та — алмаштирилади'
                        : `Топилди: ${matchCount} та — барчаси {{${pickedPlaceholder || '...'}}} билан алмаштирилади`
                      : `Топилди: ${matchCount} та, қолгани: ${remaining}. Кетма-кет mapping қўшсангиз — ҳар бирига алоҳида placeholder қўйиш мумкин.`}
                </div>
              );
            })()}

            <label className="text-[11px] text-slate-500 block mb-1">
              2. Placeholder
              {pickedPlaceholder && (
                <span className="ml-1 font-mono text-blue-600">{`{{${pickedPlaceholder}}}`}</span>
              )}
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs">
                {pickedPlaceholder ? (
                  <span className="font-mono text-slate-700">{`{{${pickedPlaceholder}}}`}</span>
                ) : (
                  <span className="text-slate-400">Пастдан танланг</span>
                )}
              </div>
              <Button size="sm" icon={Plus} onClick={addMapping} disabled={!selectedText || !pickedPlaceholder}>
                Қўшиш
              </Button>
            </div>

            <div className="mt-3 p-2.5 rounded-lg bg-blue-50 border border-blue-100 flex items-start gap-1.5">
              <Info size={12} className="text-blue-600 mt-0.5 shrink-0" />
              <div className="text-[10px] text-blue-800 leading-relaxed space-y-1">
                <p>
                  <strong>Бир хил қиймат (масалан, шартнома №21/9/Д)</strong> — битта mapping қўшсангиз,
                  ҳужжатдаги ҳамма жойда автоматик алмаштирилади.
                </p>
                <p>
                  <strong>Бўш жойлар (_____)</strong> — бир хил матн учун бир нечта mapping қўшсангиз,
                  ҳар бири кетма-кет навбатдаги жойни эгаллайди (юқоридан пастга).
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 border-b border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-700">
                Жорий mapping’лар ({mappings.length})
              </p>
              {mappings.length > 0 && (
                <button
                  onClick={() => {
                    if (window.confirm('Барчасини ўчиришни тасдиқлайсизми?')) setMappings([]);
                  }}
                  className="text-[11px] text-rose-600 hover:underline"
                >
                  Ҳаммасини ўчириш
                </button>
              )}
            </div>
            {mappings.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic">Ҳозирча placeholder’лар йўқ</p>
            ) : (
              <ul className="space-y-1.5">
                {mappings.map((m, idx) => {
                  const total = occurrenceTotal[m.search] || 1;
                  const idxOf = occurrenceIndex[idx];
                  const showBadge = total > 1;
                  return (
                    <li
                      key={idx}
                      className="flex items-start gap-2 p-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <div className="flex flex-col items-center justify-start gap-0.5 shrink-0 pt-0.5">
                        <span className="text-[9px] font-mono text-slate-400 leading-none">{idx + 1}</span>
                        {showBadge && (
                          <span
                            className="text-[9px] font-bold text-amber-700 bg-amber-100 rounded px-1 leading-tight"
                            title={`Бу матн ${total} мартта учрайди — навбатдаги (#${idxOf})`}
                          >
                            #{idxOf}/{total}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-700 truncate" title={m.search}>
                          “{m.search}”
                        </p>
                        <p className="font-mono text-blue-600 text-[11px] mt-0.5">
                          → {`{{${m.placeholder}}}`}
                        </p>
                      </div>
                      <button
                        onClick={() => removeMapping(idx)}
                        className="p-1 rounded text-rose-500 hover:bg-rose-50 shrink-0"
                        title="Ўчириш"
                      >
                        <Trash2 size={12} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="p-4 flex-1">
            <p className="text-xs font-semibold text-slate-700 mb-2">Placeholder каталоги</p>
            <div className="relative mb-3">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ном, label ёки мисол бўйича қидириш..."
                className="input text-xs pl-7"
              />
            </div>

            <div className="space-y-2">
              {Object.entries(filteredGroups).map(([gid, items]) => {
                const isOpen = !!groupOpen[gid];
                return (
                  <div key={gid} className="border border-slate-200 rounded-lg overflow-hidden">
                    <button
                      onClick={() => setGroupOpen((p) => ({ ...p, [gid]: !p[gid] }))}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span>
                        {groupLabels[gid] || gid}{' '}
                        <span className="text-slate-400 font-normal">({items.length})</span>
                      </span>
                      {isOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                    {isOpen && (
                      <div className="divide-y divide-slate-100">
                        {items.map((item) => {
                          const active = pickedPlaceholder === item.key;
                          return (
                            <button
                              key={item.key}
                              onClick={() => setPickedPlaceholder(item.key)}
                              className={`w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors ${active ? 'bg-blue-50' : ''}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] text-blue-700">{`{{${item.key}}}`}</span>
                                {active && <span className="text-[10px] font-bold text-blue-700">✓</span>}
                              </div>
                              <p className="text-[11px] text-slate-600 mt-0.5">{item.label}</p>
                              {item.example && (
                                <p className="text-[10px] text-slate-400 italic mt-0.5 truncate">
                                  {item.example}
                                </p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {Object.keys(filteredGroups).length === 0 && (
                <p className="text-[11px] text-slate-400 italic text-center py-6">Ҳеч нарса топилмади</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
