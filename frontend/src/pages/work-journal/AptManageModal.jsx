import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import api from '../../api';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { floorLabelFor } from '../../components/common/qrLabel';
import { cn } from '../../utils/cn';

function parseAptStart(raw) {
  const str = String(raw == null ? '' : raw).trim();
  if (!str) return { prefix: '', num: 1, suffix: '', padLen: 1 };
  const withSuffix = str.match(/^(\d+)([A-Za-zА-Яа-яЁё]+)$/);
  if (withSuffix) {
    return { prefix: '', num: parseInt(withSuffix[1], 10), suffix: withSuffix[2], padLen: withSuffix[1].length };
  }
  const withPrefix = str.match(/^(.*?)(\d+)$/);
  if (withPrefix) {
    return { prefix: withPrefix[1], num: parseInt(withPrefix[2], 10), suffix: '', padLen: withPrefix[2].length };
  }
  return { prefix: str, num: 1, suffix: '', padLen: 1 };
}

function formatAptNum(parts, n) {
  const pad = Math.max(1, Number(parts?.padLen) || 1);
  return `${parts?.prefix || ''}${String(n).padStart(pad, '0')}${parts?.suffix || ''}`;
}

function sequenceFrom(start, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const parts = parseAptStart(start);
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(formatAptNum(parts, parts.num + i));
  return out;
}

function countsByFloor(apartments) {
  const map = new Map();
  for (const apt of apartments || []) {
    const f = Number(apt.floor);
    const row = map.get(f) || { count: 0, numbers: [] };
    row.count += 1;
    row.numbers.push(apt.number);
    map.set(f, row);
  }
  return map;
}

export function AptManageModal({
  isOpen,
  onClose,
  projectId,
  project,
  apartments,
  floorNumbers,
  onSaved,
}) {
  const [tab, setTab] = useState('add');
  const [mode, setMode] = useState('all');
  const [countPerFloor, setCountPerFloor] = useState('6');
  const [start, setStart] = useState('1');
  const [floorRows, setFloorRows] = useState({});
  const [renumFrom, setRenumFrom] = useState('1');
  const [renumTo, setRenumTo] = useState(String(project?.floors || 1));
  const [renumDelta, setRenumDelta] = useState('20');
  const [renumStart, setRenumStart] = useState('');

  const floors = floorNumbers.length ? floorNumbers : [1];
  const existing = countsByFloor(apartments);

  const previewAdd = useMemo(() => {
    if (mode === 'all') {
      const count = Math.max(0, Math.floor(Number(countPerFloor) || 0));
      const parts = parseAptStart(start || '1');
      let n = parts.num;
      return floors.map((floor) => {
        const numbers = [];
        for (let i = 0; i < count; i += 1) numbers.push(formatAptNum(parts, n++));
        return { floor, numbers };
      }).filter((row) => row.numbers.length);
    }
    return floors.map((floor) => {
      const row = floorRows[String(floor)] || {};
      const count = Math.max(0, Math.floor(Number(row.count) || 0));
      if (!count) return null;
      return { floor, numbers: sequenceFrom(row.start || '1', count) };
    }).filter(Boolean);
  }, [mode, countPerFloor, start, floorRows, floors]);

  const addMut = useMutation({
    mutationFn: () => api.post('/work-journal/apartments', {
      projectId,
      mode,
      countPerFloor: Number(countPerFloor) || 0,
      start: start || '1',
      floors: floors.map((floor) => ({
        floor,
        count: Number(floorRows[String(floor)]?.count) || 0,
        start: floorRows[String(floor)]?.start || '1',
      })),
    }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Хонадонлар қўшилди');
      onSaved?.();
      onClose();
    },
    onError: (e) => toast.error(e?.message || 'Қўшиб бўлмади'),
  });

  const renumMut = useMutation({
    mutationFn: () => api.post('/work-journal/apartments/renumber', {
      projectId,
      floorFrom: Number(renumFrom),
      floorTo: Number(renumTo),
      ...(renumStart.trim()
        ? { start: renumStart.trim() }
        : { delta: Number(renumDelta) }),
    }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Рақамлар ўзгарди');
      onSaved?.();
      onClose();
    },
    onError: (e) => toast.error(e?.message || 'Рақам ўзгармади'),
  });

  const totalNew = previewAdd.reduce((s, row) => s + row.numbers.length, 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Хонадонлар"
      size="md"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Бекор</Button>
          {tab === 'add' ? (
            <Button
              type="button"
              loading={addMut.isPending}
              disabled={!totalNew}
              onClick={() => addMut.mutate()}
            >
              Қўшиш{totalNew ? ` (${totalNew})` : ''}
            </Button>
          ) : (
            <Button
              type="button"
              loading={renumMut.isPending}
              onClick={() => renumMut.mutate()}
            >
              Рақамни ўзгартириш
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={cn(
              'rounded-lg border px-3 py-2 text-sm font-semibold',
              tab === 'add' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600',
            )}
            onClick={() => setTab('add')}
          >
            Қўшиш
          </button>
          <button
            type="button"
            className={cn(
              'rounded-lg border px-3 py-2 text-sm font-semibold',
              tab === 'renum' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600',
            )}
            onClick={() => setTab('renum')}
          >
            Рақам
          </button>
        </div>

        {tab === 'add' ? (
          <>
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                className={cn(
                  'flex-1 rounded-md px-2 py-1.5 text-xs font-semibold',
                  mode === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50',
                )}
                onClick={() => setMode('all')}
              >
                Бутун блок
              </button>
              <button
                type="button"
                className={cn(
                  'flex-1 rounded-md px-2 py-1.5 text-xs font-semibold',
                  mode === 'floors' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50',
                )}
                onClick={() => setMode('floors')}
              >
                Қават бўйича
              </button>
            </div>

            {mode === 'all' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Қаватда нечта</label>
                    <input
                      className="input"
                      type="number"
                      min="1"
                      max="50"
                      value={countPerFloor}
                      onChange={(e) => setCountPerFloor(e.target.value)}
                      placeholder="6"
                    />
                  </div>
                  <div>
                    <label className="label">Рақам бошланиши</label>
                    <input
                      className="input"
                      value={start}
                      onChange={(e) => setStart(e.target.value)}
                      placeholder="1 ёки 12b"
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  {floors.map((floor) => {
                    const have = existing.get(floor);
                    return `${floorLabelFor(project, floor)}: ${have ? `${have.count} бор` : 'бўш'}`;
                  }).join(' · ')}
                </p>
              </>
            ) : (
              <div className="space-y-2">
                {floors.map((floor) => {
                  const row = floorRows[String(floor)] || { count: '', start: '' };
                  const have = existing.get(floor);
                  return (
                    <div key={floor} className="grid grid-cols-[7rem_1fr_1fr] items-end gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-700">{floorLabelFor(project, floor)}</p>
                        <p className="text-[10px] text-slate-400">{have ? `${have.count} бор` : 'бўш'}</p>
                      </div>
                      <div>
                        <label className="label">Нечта</label>
                        <input
                          className="input"
                          type="number"
                          min="0"
                          max="50"
                          value={row.count}
                          onChange={(e) => setFloorRows((s) => ({
                            ...s,
                            [String(floor)]: { ...row, count: e.target.value },
                          }))}
                          placeholder="10"
                        />
                      </div>
                      <div>
                        <label className="label">Бошланиши</label>
                        <input
                          className="input"
                          value={row.start}
                          onChange={(e) => setFloorRows((s) => ({
                            ...s,
                            [String(floor)]: { ...row, start: e.target.value },
                          }))}
                          placeholder="1"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {previewAdd.length > 0 && (
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 space-y-1">
                {previewAdd.map((row) => (
                  <p key={row.floor}>
                    <b>{floorLabelFor(project, row.floor)}</b>
                    {' · '}
                    {row.numbers.slice(0, 8).join(', ')}
                    {row.numbers.length > 8 ? ` … ${row.numbers[row.numbers.length - 1]}` : ''}
                    {' '}({row.numbers.length})
                  </p>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Кадастр келганда рақамни силжитиш: 1–5 ва +20 → 21, 22, 23. Ёки қаватни янги бошланишдан қайта ёзиш: 12b, 13b.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Қаватдан</label>
                <input className="input" value={renumFrom} onChange={(e) => setRenumFrom(e.target.value)} />
              </div>
              <div>
                <label className="label">Қаватгача</label>
                <input className="input" value={renumTo} onChange={(e) => setRenumTo(e.target.value)} />
              </div>
              <div>
                <label className="label">Силжиш (+20)</label>
                <input
                  className="input"
                  value={renumDelta}
                  onChange={(e) => { setRenumDelta(e.target.value); if (e.target.value) setRenumStart(''); }}
                  placeholder="+20"
                  disabled={Boolean(renumStart.trim())}
                />
              </div>
              <div>
                <label className="label">Ёки бошланиши</label>
                <input
                  className="input"
                  value={renumStart}
                  onChange={(e) => setRenumStart(e.target.value)}
                  placeholder="12b"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Бошланиш тўлдирилса силжиш ишламайди — мавжуд хонадонлар шу рақамдан қайта ёзилади.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
