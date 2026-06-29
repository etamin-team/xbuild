import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import { Clock, MoreHorizontal } from 'lucide-react';

const STATUS_ORDER = ['new', 'interested', 'meeting', 'reserved', 'sold', 'lost'];
const STATUS_LABELS = {
  new:        'Янги',
  interested: 'Қизиқяпти',
  meeting:    'Учрашув',
  reserved:   'Банд',
  sold:       'Сотиб олган',
  lost:       'Йўқотилган',
};
const STATUS_COLORS = {
  new:        { soft: '#F8FAFC', hard: '#475569', border: 'rgba(148,163,184,0.18)' },
  interested: { soft: '#FEF3C7', hard: '#92400E', border: 'rgba(245,158,11,0.30)' },
  meeting:    { soft: '#EDE9FE', hard: '#5B21B6', border: 'rgba(139,92,246,0.28)' },
  reserved:   { soft: '#FFEDD5', hard: '#9A3412', border: 'rgba(249,115,22,0.28)' },
  sold:       { soft: '#D1FAE5', hard: '#065F46', border: 'rgba(16,185,129,0.30)' },
  lost:       { soft: '#F8FAFC', hard: '#94A3B8', border: 'rgba(148,163,184,0.18)' },
};
const SOURCE_LABELS = {
  website:   'Сайт',
  referral:  'Тавсия',
  instagram: 'Instagram',
  telegram:  'Telegram',
  call:      'Қўнғироқ',
  walk_in:   'Бевосита',
  other:     'Бошқа',
};

function buildColumns(clients) {
  const map = {};
  STATUS_ORDER.forEach((s) => { map[s] = []; });
  (clients || []).forEach((c) => {
    const s = STATUS_ORDER.includes(c.status) ? c.status : 'new';
    map[s].push(c);
  });
  return map;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function renderInPortal(child, isDragging) {
  if (!isDragging) return child;
  return createPortal(child, document.body);
}

function CardSpinner() {
  return (
    <span
      className="mt-0.5 shrink-0 block h-3.5 w-3.5 rounded-full border-2 border-amber-200 border-t-amber-500"
      style={{ animation: 'spin 0.7s linear infinite' }}
    />
  );
}

export default function QuoteBoard({ clients = [], onReorder, onEdit }) {
  const [columns,    setColumns]    = useState(() => buildColumns(clients));
  const [colOrder,   setColOrder]   = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('kanban_col_order'));
      if (Array.isArray(saved) && saved.length === STATUS_ORDER.length && saved.every(s => STATUS_ORDER.includes(s))) {
        return saved;
      }
    } catch {}
    return [...STATUS_ORDER];
  });
  const [loadingIds, setLoadingIds] = useState(new Set());
  const dragging   = useRef(false);
  const scrollRefs = useRef({});
  const boardRef   = useRef(null);
  const mouse      = useRef({ x: 0, y: 0 });
  const rafId      = useRef(null);

  useEffect(() => {
    const onMove = (e) => { mouse.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  const stopScroll = () => {
    if (rafId.current) { cancelAnimationFrame(rafId.current); rafId.current = null; }
  };

  const startGlobalScroll = () => {
    const V_THRESHOLD = 80;
    const H_THRESHOLD = 120;
    const MAX_SPEED   = 16;

    const speed = (dist, threshold) =>
      dist > 0 && dist < threshold ? Math.ceil(MAX_SPEED * (1 - dist / threshold)) : 0;

    const tick = () => {
      const { x, y } = mouse.current;

      for (const el of Object.values(scrollRefs.current)) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (x < r.left || x > r.right) continue;
        const up   = speed(y - r.top,    V_THRESHOLD);
        const down = speed(r.bottom - y, V_THRESHOLD);
        if (up)   el.scrollTop -= up;
        if (down) el.scrollTop += down;
      }

      const board = boardRef.current;
      if (board) {
        const r    = board.getBoundingClientRect();
        const left  = speed(x - r.left,  H_THRESHOLD);
        const right = speed(r.right - x, H_THRESHOLD);
        if (left)  board.scrollLeft -= left;
        if (right) board.scrollLeft += right;
      }

      rafId.current = requestAnimationFrame(tick);
    };
    rafId.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    if (!dragging.current) setColumns(buildColumns(clients));
  }, [clients]);

  const onDragStart = () => {
    dragging.current = true;
    startGlobalScroll();
  };

  const onDragEnd = (result) => {
    dragging.current = false;
    stopScroll();
    if (!result.destination) return;
    const { source, destination, type } = result;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    if (type === 'COLUMN') {
      const next = [...colOrder];
      const [col] = next.splice(source.index, 1);
      next.splice(destination.index, 0, col);
      setColOrder(next);
      localStorage.setItem('kanban_col_order', JSON.stringify(next));
      return;
    }

    const srcStatus  = source.droppableId;
    const destStatus = destination.droppableId;
    const isSameCol  = srcStatus === destStatus;

    const srcList = [...(columns[srcStatus] || [])];
    const [moved] = srcList.splice(source.index, 1);

    let destList;
    if (isSameCol) {
      srcList.splice(destination.index, 0, moved);
      destList = srcList;
    } else {
      destList = [...(columns[destStatus] || [])];
      destList.splice(destination.index, 0, { ...moved, status: destStatus });
    }

    setColumns((prev) =>
      isSameCol
        ? { ...prev, [srcStatus]: destList }
        : { ...prev, [srcStatus]: srcList, [destStatus]: destList }
    );

    const updates = [];
    (isSameCol ? destList : srcList).forEach((c, i) =>
      updates.push({ _id: c._id, status: srcStatus, kanbanOrder: i })
    );
    if (!isSameCol) {
      destList.forEach((c, i) =>
        updates.push({ _id: c._id, status: destStatus, kanbanOrder: i })
      );
    }
    if (!onReorder) return;
    setLoadingIds(new Set([moved._id]));
    Promise.resolve(onReorder(updates)).finally(() => setLoadingIds(new Set()));
  };

  return (
    <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <Droppable droppableId="board" direction="horizontal" type="COLUMN">
        {(boardProvided) => (
          <div ref={boardRef} className="overflow-x-auto pb-4">
            <div
              ref={boardProvided.innerRef}
              {...boardProvided.droppableProps}
              className="inline-flex min-w-full items-start gap-3 px-0.5 pt-1"
            >
              {colOrder.map((status, colIndex) => {
                const cards = columns[status] || [];
                const color = STATUS_COLORS[status];

                return (
                  <Draggable key={status} draggableId={`col-${status}`} index={colIndex}>
                    {(colProvided, colSnapshot) =>
                      renderInPortal(
                        <div
                          ref={colProvided.innerRef}
                          {...colProvided.draggableProps}
                          className="w-[255px] shrink-0 rounded-2xl p-2.5 transition-shadow duration-200"
                          style={{
                            ...colProvided.draggableProps.style,
                            zIndex: colSnapshot.isDragging ? 9998 : 'auto',
                            border: `1.5px solid ${color.border}`,
                            backgroundColor: color.soft + '22',
                            boxShadow: colSnapshot.isDragging
                              ? `0 20px 48px rgba(15,23,42,0.16), 0 0 0 1.5px ${color.border}`
                              : 'none',
                            opacity: colSnapshot.isDragging ? 0.96 : 1,
                          }}
                        >
                          <div
                            {...colProvided.dragHandleProps}
                            className="mb-3 flex cursor-grab items-center gap-2 px-0.5 active:cursor-grabbing"
                          >
                            <span
                              className="rounded-full px-3 py-1 text-xs font-semibold select-none"
                              style={{ backgroundColor: color.soft === '#F8FAFC' ? '#F1F5F9' : color.soft, color: color.hard }}
                            >
                              {STATUS_LABELS[status]}
                            </span>
                            <span className="text-sm font-medium text-slate-400 select-none">
                              {cards.length}
                            </span>
                          </div>

                          <Droppable droppableId={status} type="CARD">
                            {(provided, snapshot) => (
                              <div
                                ref={(el) => { provided.innerRef(el); scrollRefs.current[status] = el; }}
                                {...provided.droppableProps}
                                className="min-h-[700px] max-h-150 overflow-y-auto rounded-xl transition-all duration-150 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent hover:scrollbar-thumb-slate-300"
                                style={{
                                  backgroundColor: snapshot.isDraggingOver ? color.soft + 'bb' : 'transparent',
                                  outline: snapshot.isDraggingOver ? `1.5px dashed ${color.border}` : '1.5px dashed transparent',
                                  padding: '2px',
                                }}
                              >
                                {cards.map((client, index) => (
                                  <Draggable key={client._id} draggableId={client._id} index={index}>
                                    {(dragProvided, dragSnapshot) => {
                                      const card = (
                                        <div
                                          ref={dragProvided.innerRef}
                                          {...dragProvided.draggableProps}
                                          {...dragProvided.dragHandleProps}
                                          className="mb-2 select-none"
                                          style={{
                                            ...dragProvided.draggableProps.style,
                                            zIndex: dragSnapshot.isDragging ? 9999 : 'auto',
                                          }}
                                        >
                                          <div
                                            className="rounded-xl bg-white p-3 transition-shadow duration-150 hover:shadow-md"
                                            style={{
                                              border: `1.5px solid ${dragSnapshot.isDragging ? color.hard + '44' : color.border}`,
                                              boxShadow: dragSnapshot.isDragging
                                                ? `0 16px 40px rgba(15,23,42,0.18), 0 0 0 1.5px ${color.border}`
                                                : '0 1px 3px rgba(15,23,42,0.06)',
                                              transform: dragSnapshot.isDragging ? 'rotate(1.5deg) scale(1.02)' : 'none',
                                            }}
                                          >
                                            <div className="flex items-start justify-between gap-2">
                                              <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900 leading-snug">
                                                  {client.firstName} {client.lastName}
                                                </p>
                                                <p className="mt-0.5 text-xs text-slate-500">
                                                  {client.phone || '-'}
                                                </p>
                                              </div>
                                              {loadingIds.has(client._id)
                                                ? <CardSpinner />
                                                : (
                                                  <button
                                                    type="button"
                                                    onPointerDown={(e) => e.stopPropagation()}
                                                    onClick={(e) => { e.stopPropagation(); onEdit?.(client); }}
                                                    className="mt-0.5 shrink-0 rounded-md p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
                                                  >
                                                    <MoreHorizontal size={14} />
                                                  </button>
                                                )}
                                            </div>

                                            <p className="mt-2 text-xs font-medium text-slate-600">
                                              {SOURCE_LABELS[client.source] || client.source || '-'}
                                            </p>
                                            <p className="text-xs text-slate-400 leading-snug">
                                              {client.notes ? client.notes.slice(0, 50) : '-'}
                                            </p>

                                            <div className="mt-2 flex items-center gap-1 text-[11px] text-emerald-600">
                                              <Clock size={10} />
                                              <span>{formatDate(client.createdAt)}</span>
                                            </div>

                                            {Number(client.purchasedApartments || 0) > 0 && (
                                              <div className="mt-2">
                                                <span
                                                  className="inline-block rounded-lg px-2 py-0.5 text-[11px] font-medium"
                                                  style={{ backgroundColor: color.soft === '#F8FAFC' ? '#D1FAE5' : color.soft, color: color.soft === '#F8FAFC' ? '#065F46' : color.hard, border: `1px solid ${color.soft === '#F8FAFC' ? 'rgba(16,185,129,0.25)' : color.border}` }}
                                                >
                                                  {client.purchasedApartments} та квартира сотиб олган
                                                </span>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                      return renderInPortal(card, dragSnapshot.isDragging);
                                    }}
                                  </Draggable>
                                ))}
                                {provided.placeholder}
                              </div>
                            )}
                          </Droppable>
                        </div>,
                        colSnapshot.isDragging
                      )
                    }
                  </Draggable>
                );
              })}
              {boardProvided.placeholder}
            </div>
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}
