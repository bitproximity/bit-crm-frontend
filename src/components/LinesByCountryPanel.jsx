// Tablero línea × país × mes (pipeline): ganado, abierto o perdido, en USD a la tasa del día.
// Las líneas son los cinco pipelines (Bit Proximity, Bit Music, Bit WiFi, Bit Signage, Neomedia);
// el país es el de la empresa del trato.
import { useEffect, useMemo, useState } from 'react';
import { Globe } from 'lucide-react';
import { api } from '../lib/api';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmt = (n) => (n ? `${Math.round(n).toLocaleString('es')}` : '—');

export function pivotLines(rows, { status, month }) {
  const pick = (rows || []).filter((r) => r.status === status && (status === 'abierto' || !month || r.month === month));
  const countries = new Map();
  const lines = new Map();
  for (const r of pick) {
    countries.set(r.country, (countries.get(r.country) || 0) + r.usd);
    if (!lines.has(r.line)) lines.set(r.line, { line: r.line, total: 0, count: 0, by: {} });
    const l = lines.get(r.line);
    l.total += r.usd; l.count += r.count; l.by[r.country] = (l.by[r.country] || 0) + r.usd;
  }
  const cols = [...countries.entries()].sort((a, b) => (a[0] === 'Sin especificar') - (b[0] === 'Sin especificar') || b[1] - a[1]).map(([c]) => c);
  return { cols, rows: [...lines.values()].sort((a, b) => b.total - a.total), colTotals: Object.fromEntries(countries) };
}

export default function LinesByCountryPanel({ year }) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('ganado');
  const [month, setMonth] = useState('');
  useEffect(() => {
    api.get(`/api/insights/lines${year ? `?year=${year}` : ''}`).then(setData).catch(() => setData(null));
  }, [year]);
  const piv = useMemo(() => pivotLines(data?.rows, { status, month }), [data, status, month]);
  if (!data) return null;
  const grand = piv.rows.reduce((a, r) => a + r.total, 0);
  return (
    <div className="bg-gradient-to-br from-brand-panel to-brand-bg border border-brand-border rounded-2xl p-5 panel-depth mb-6">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Globe size={16} className="text-brand-ice" />
          <h2 className="font-headline font-semibold">Por línea y país</h2>
          <span className="text-xs text-brand-muted">USD · {data.year}</span>
        </div>
        <div className="flex items-center gap-2">
          <select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-1.5 rounded-full text-xs border border-brand-border bg-brand-bg">
            <option value="ganado">Ganado</option>
            <option value="abierto">Pipeline abierto</option>
            <option value="perdido">Perdido</option>
          </select>
          {status !== 'abierto' && (
            <select aria-label="Mes" value={month} onChange={(e) => setMonth(e.target.value)} className="px-3 py-1.5 rounded-full text-xs border border-brand-border bg-brand-bg">
              <option value="">Todo el año</option>
              {MONTHS.map((m, i) => <option key={m} value={`${data.year}-${String(i + 1).padStart(2, '0')}`}>{m}</option>)}
            </select>
          )}
        </div>
      </div>
      {piv.rows.length === 0 ? (
        <div className="text-xs text-brand-muted py-6 text-center">Sin tratos para este filtro.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-brand-muted">
                <th className="text-left font-normal py-1.5 pr-3">Línea</th>
                {piv.cols.map((c) => <th key={c} className="text-right font-normal py-1.5 px-2 whitespace-nowrap">{c}</th>)}
                <th className="text-right font-normal py-1.5 pl-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {piv.rows.map((r) => (
                <tr key={r.line} className="border-t border-brand-border/60">
                  <td className={`py-1.5 pr-3 whitespace-nowrap ${r.line === 'Sin línea' ? 'text-brand-muted italic' : ''}`}>{r.line} <span className="text-brand-muted">({r.count})</span></td>
                  {piv.cols.map((c) => <td key={c} className="text-right py-1.5 px-2 font-tech">{fmt(r.by[c])}</td>)}
                  <td className="text-right py-1.5 pl-3 font-tech font-semibold">{fmt(r.total)}</td>
                </tr>
              ))}
              <tr className="border-t border-brand-border">
                <td className="py-1.5 pr-3 font-semibold">Total</td>
                {piv.cols.map((c) => <td key={c} className="text-right py-1.5 px-2 font-tech">{fmt(piv.colTotals[c])}</td>)}
                <td className="text-right py-1.5 pl-3 font-tech font-semibold">{fmt(grand)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {data.missing_rates?.length > 0 && <p className="text-[11px] text-yellow-200 mt-2">Falta la tasa de {data.missing_rates.join(', ')}: esos tratos no suman.</p>}
    </div>
  );
}
