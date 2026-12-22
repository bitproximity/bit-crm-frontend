import { useEffect, useState } from 'react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, BrandDot, ChannelIcon, CHANNEL_META, STATUS_META, SOURCE_META } from '../components/ui';

const FUNNEL = ['total', 'en_secuencia', 'respondio', 'reunion', 'ganado'];
const FUNNEL_LABEL = { total: 'Leads', en_secuencia: 'Contactados', respondio: 'Respondieron', reunion: 'Reunión', ganado: 'Ganados' };
// Embudo acumulado: quien llegó a reunión también respondió y fue contactado.
const REACHED = { total: ['total'], en_secuencia: ['en_secuencia', 'respondio', 'reunion', 'ganado'], respondio: ['respondio', 'reunion', 'ganado'], reunion: ['reunion', 'ganado'], ganado: ['ganado'], nuevos_periodo: ['nuevos_periodo'] };

export default function Stats() {
  const { config, brand, handleError } = useEngine();
  const [days, setDays] = useState(30);
  const [s, setS] = useState(null);
  useEffect(() => { setS(null); api.stats(days).then(setS).catch((e) => { handleError(e); setS({ byBrand: {}, byChannel: {}, byDay: {} }); }); }, [days, handleError]);

  if (!s) return <div className="flex justify-center py-16"><Spinner className="w-6 h-6 text-brand-violet" /></div>;
  const brands = config.brands.filter((b) => !brand || b.id === brand);
  const sum = (k) => brands.reduce((a, b) => a + REACHED[k].reduce((x, kk) => x + (s.byBrand[b.id]?.[kk] || 0), 0), 0);
  const touches = Object.values(s.byChannel).reduce((a, b) => a + b, 0);
  const dayKeys = Array.from({ length: Math.min(days, 60) }, (_, i) => new Date(Date.now() - (Math.min(days, 60) - 1 - i) * 86400000).toISOString().slice(0, 10));
  const maxDay = Math.max(1, ...dayKeys.map((d) => s.byDay[d] || 0));
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-sora text-[26px] leading-tight font-semibold">Métricas</h1>
          <p className="text-sm text-brand-muted mt-1">Embudo del motor y actividad del equipo.{brand ? '' : ' Los toques por canal son de todas las marcas.'}</p>
        </div>
        <div className="flex gap-1">{[7, 30, 90].map((d) => <button key={d} className={`tab ${days === d ? 'tab-active' : ''}`} onClick={() => setDays(d)}>{d} días</button>)}</div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {FUNNEL.map((k, i) => (
          <div key={k} className="card p-4">
            <div className="text-[11px] font-mono uppercase text-brand-muted">{FUNNEL_LABEL[k]}</div>
            <div className="font-sora text-3xl font-semibold mt-1">{sum(k).toLocaleString('es')}</div>
            {i > 0 && <div className="text-xs text-brand-muted mt-1">{pct(sum(k), sum('total'))} del total</div>}
            {i === 0 && <div className="text-xs text-brand-muted mt-1">+{sum('nuevos_periodo')} en {days} días</div>}
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4"><h3 className="font-sora font-semibold">Toques enviados por día</h3><span className="text-sm text-brand-muted">{touches} en {days} días</span></div>
          <div className="flex items-end gap-[3px] h-40">
            {dayKeys.map((d) => {
              const v = s.byDay[d] || 0;
              return <div key={d} className="flex-1 group relative" style={{ height: '100%' }}>
                <div className="absolute bottom-0 inset-x-0 rounded-t bg-brand-violet/80 group-hover:bg-brand-magenta transition-colors" style={{ height: `${(v / maxDay) * 100}%`, minHeight: v ? 3 : 0 }} />
                <div className="hidden group-hover:block absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] font-mono bg-brand-panel2 border border-brand-border rounded px-1.5 py-0.5 whitespace-nowrap z-10">{d.slice(5)}: {v}</div>
              </div>;
            })}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="font-sora font-semibold mb-4">Por canal</h3>
          <div className="space-y-3">
            {['email', 'whatsapp', 'linkedin', 'llamada'].map((c) => (
              <div key={c}>
                <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><ChannelIcon channel={c} />{CHANNEL_META[c].label}</span><span className="font-mono">{s.byChannel[c] || 0}</span></div>
                <div className="h-1.5 rounded-full bg-brand-border mt-1.5 overflow-hidden"><div className="h-full" style={{ width: `${touches ? ((s.byChannel[c] || 0) / touches) * 100 : 0}%`, background: CHANNEL_META[c].color }} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] font-mono uppercase text-brand-muted border-b border-brand-border">
            <th className="px-4 py-3 font-normal">Marca</th>
            {Object.entries(STATUS_META).map(([k, m]) => <th key={k} className="px-3 py-3 font-normal text-right">{m.label}</th>)}
            <th className="px-3 py-3 font-normal text-right">Total</th><th className="px-4 py-3 font-normal">Fuentes</th>
          </tr></thead>
          <tbody className="divide-y divide-brand-border">
            {config.brands.map((b) => {
              const r = s.byBrand[b.id] || {};
              return (
                <tr key={b.id} className={brand && brand !== b.id ? 'opacity-40' : ''}>
                  <td className="px-4 py-3"><span className="flex items-center gap-2 font-semibold"><BrandDot brand={b} />{b.name}</span></td>
                  {Object.keys(STATUS_META).map((k) => <td key={k} className="px-3 text-right font-mono">{r[k] || 0}</td>)}
                  <td className="px-3 text-right font-mono font-semibold">{r.total || 0}</td>
                  <td className="px-4"><div className="flex flex-wrap gap-1">{Object.entries(r.sources || {}).map(([src, n]) => <span key={src} className="chip">{SOURCE_META[src]?.label || src} {n}</span>)}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
