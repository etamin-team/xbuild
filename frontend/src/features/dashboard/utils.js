import { MONTHS_UZ, SMETA_CAT_KEYS } from './constants';

export function fmtChartDate(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  if (days <= 30) return `${d.getDate()} ${MONTHS_UZ[d.getMonth()]}`;
  if (days <= 90) return `${d.getDate()}/${d.getMonth() + 1}`;
  return `${MONTHS_UZ[d.getMonth()]} '${d.getFullYear().toString().slice(2)}`;
}

export function aggregateSeries(dailySeries, days, dailyPlannedAvg) {
  if (!dailySeries?.length) return [];

  if (days <= 30) {
    return dailySeries.map(d => ({ ...d, planned: dailyPlannedAvg || 0, label: d.date }));
  }

  const groups = {};
  dailySeries.forEach(d => {
    const date = new Date(d.date + 'T00:00:00');
    let key, label;
    if (days <= 90) {
      const dow = date.getDay();
      const monday = new Date(date);
      monday.setDate(date.getDate() - (dow === 0 ? 6 : dow - 1));
      key = monday.toISOString().slice(0, 10);
      const dd = monday.getDate(), mm = MONTHS_UZ[monday.getMonth()];
      label = `${dd} ${mm}`;
    } else {
      key = d.date.slice(0, 7);
      label = `${MONTHS_UZ[date.getMonth()]} '${date.getFullYear().toString().slice(2)}`;
    }
    if (!groups[key]) {
      groups[key] = { date: key, label, total: 0, daysCount: 0 };
      SMETA_CAT_KEYS.forEach(c => { groups[key][c] = 0; });
    }
    groups[key].total += d.total || 0;
    groups[key].daysCount += 1;
    SMETA_CAT_KEYS.forEach(c => { groups[key][c] += d[c] || 0; });
  });

  return Object.values(groups)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(g => ({ ...g, planned: (dailyPlannedAvg || 0) * g.daysCount }));
}

export function fmtM(v) {
  if (v >= 1e12) return `${(v / 1e12).toFixed(1)} трлн`;
  if (v >= 1e9)  return `${(v / 1e9).toFixed(1)} млрд`;
  if (v >= 1e6)  return `${(v / 1e6).toFixed(0)} млн`;
  if (v >= 1e3)  return `${(v / 1e3).toFixed(0)} минг`;
  return String(Math.round(v));
}

export function todayStr() { return new Date().toISOString().slice(0, 10); }

export function daysAgoStr(n) {
  const d = new Date(); d.setDate(d.getDate() - n + 1);
  return d.toISOString().slice(0, 10);
}
