import PageTitle from '../components/PageTitle';
import { BarChart3 as TitleIcon } from 'lucide-react';
import { SkeletonPage } from '../components/Skeleton';
import { Fragment, useCallback, useEffect, useState } from 'react';
import FinancePanel from '../components/FinancePanel';
import RevenueBreakdownPanel from '../components/RevenueBreakdownPanel';
import LinesByCountryPanel from '../components/LinesByCountryPanel';
import LiveStatus from '../components/LiveStatus';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Percent, TrendingUp, Filter, Gauge, Package2, ListChecks, Activity, Users, Clock, PieChart, DollarSign, Trophy, Globe, Briefcase } from 'lucide-react';
import { colorForName } from '../lib/avatar';

function Bar({ label, value, max, suffix = '', prefix = '' }) {
  const pct = max ? Math.max(Math.round((value / max) * 100), value > 0 ? 2 : 0) : 0;
  return (
    <div className="mb-3">
      <div className="flex justify-between text-xs text-brand-muted font-tech mb-1">
        <span>{label}</span>
        <span>{prefix}{value.toLocaleString()}{suffix}</span>
      </div>
      <div className="w-full h-2 bg-brand-bg rounded-full overflow-hidden">
        <div className="h-full bg-gradient-to-r from-brand-violet to-brand-magenta" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const ACTION_LABELS = {
  created: 'creó',
  updated: 'actualizó',
  deleted: 'eliminó',
  stage_changed: 'movió de etapa',
  status_changed: 'cambió el estado de',
  assigned: 'asignó',
  imported: 'importó una base a Bit Prospect en',
  merged_duplicates: 'fusionó duplicados en',
};

const ENTITY_LABELS = {
  contact: 'contacto',
  company: 'empresa',
  deal: 'deal',
  task: 'tarea',
  project: 'proyecto',
  b2b_record: 'registro de Bit Prospect',
};

// Sincronizaciones de facturas: no apuntan a un registro, se describen por su resultado
const SYNC_LABELS = { stripe_sync: 'Stripe', alegra_sync: 'Alegra', facturero_movil_sync: 'Facturero Móvil' };
function syncSummary(f) {
  const c = f.changes || {};
  const parts = [];
  if (c.created) parts.push(`${c.created} ${c.created === 1 ? 'factura nueva' : 'facturas nuevas'}`);
  if (c.updated) parts.push(`${c.updated} ${c.updated === 1 ? 'actualizada' : 'actualizadas'}`);
  if (c.failed) parts.push(`${c.failed} sin poder importar`);
  return `Sincronización de ${SYNC_LABELS[f.action] || 'facturas'}${parts.length ? `: ${parts.join(', ')}` : ''}`;
}

export default function Metrics() {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [pipelines, setPipelines] = useState([]);
  const [pipelineId, setPipelineId] = useState(null);
  const [funnel, setFunnel] = useState(null);
  const [velocity, setVelocity] = useState(null);
  const [feed, setFeed] = useState([]);
  const [meetings, setMeetings] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [productMetrics, setProductMetrics] = useState(null);
  const [expandedProduct, setExpandedProduct] = useState(null);

  const [pipelinesLoaded, setPipelinesLoaded] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [financeSignal, setFinanceSignal] = useState(0);

  const setPipelineIdPersist = (id) => {
    setPipelineId(id);
    // Recuerda el pipeline elegido (o "todos") entre navegaciones — antes siempre volvía
    // a caer en el primer pipeline de la lista (WiFi Marketing) al salir y volver a Métricas.
    localStorage.setItem('bitcrm_metrics_pipeline_id', id || 'all');
  };

  useEffect(() => {
    // Guarda contra respuestas "viejas" pisando a las nuevas si este efecto llegara a
    // correr más de una vez (ej. remount) — solo la corrida más reciente puede escribir
    // el estado. Así, si alguna vez SÍ hay una segunda llamada de fondo, ya no se nota
    // como un número que cambia solo.
    let current = true;
    const onErr = (label) => (err) => { if (current) setLoadError((prev) => prev || `${label}: ${err.message}`); };
    api.get('/api/metrics').then((d) => { if (current) setMetrics(d); }).catch(onErr('Métricas'));
    api.get('/api/forecast?months=3').then((d) => { if (current) setForecast(d); }).catch(onErr('Forecast'));
    api.get('/api/insights/feed?limit=30').then((d) => { if (current) setFeed(d); }).catch(onErr('Feed'));
    api.get('/api/metrics/meetings?weeks=8').then((d) => { if (current) setMeetings(d); }).catch(onErr('Reuniones'));
    api.get('/api/metrics/products').then((d) => { if (current) setProductMetrics(d); }).catch(onErr('Productos'));
    api.get('/api/pipelines').then((list) => {
      if (!current) return;
      // Solo los pipelines visibles (las cinco líneas); los viejos por país y WiFi Marketing están ocultos.
      const visible = (list || []).filter((p) => !p.is_hidden);
      setPipelines(visible);
      const stored = localStorage.getItem('bitcrm_metrics_pipeline_id');
      if (stored && visible.some((p) => p.id === stored)) setPipelineId(stored);
      else setPipelineId(null); // por defecto, todo el negocio
      setPipelinesLoaded(true);
    }).catch(onErr('Pipelines'));
    return () => { current = false; };
  }, []);

  useEffect(() => {
    // Espera a que se resuelva el pipeline por defecto antes de pedir el dashboard —
    // si no, se pide dos veces: primero "todos los pipelines" (pipelineId aún null) y
    // después el pipeline real, y se ve como un dato "de paso" que cambia solo.
    if (!pipelinesLoaded) return;
    const qs = pipelineId ? `?pipeline_id=${pipelineId}` : '';
    api.get(`/api/insights/dashboard${qs}`).then(setDashboard).catch(console.error);
    if (pipelineId) {
      api.get(`/api/insights/funnel?pipeline_id=${pipelineId}`).then(setFunnel).catch(console.error);
      api.get(`/api/insights/velocity?pipeline_id=${pipelineId}`).then(setVelocity).catch(console.error);
    } else {
      setFunnel(null);
      setVelocity(null);
    }
  }, [pipelineId, pipelinesLoaded]);

  // En vivo: vuelve a pedir todo cada minuto (con la pestaña a la vista) y al volver a la ventana, sin recargar.
  useEffect(() => { if (metrics && dashboard) setLastUpdated((v) => v ?? Date.now()); }, [metrics, dashboard]);
  const reloadAll = useCallback(() => {
    const qs = pipelineId ? `?pipeline_id=${pipelineId}` : '';
    return Promise.all([
      api.get('/api/metrics').then(setMetrics),
      api.get('/api/forecast?months=3').then(setForecast),
      api.get('/api/insights/feed?limit=30').then(setFeed),
      api.get('/api/metrics/meetings?weeks=8').then(setMeetings),
      api.get('/api/metrics/products').then(setProductMetrics),
      api.get(`/api/insights/dashboard${qs}`).then(setDashboard),
      ...(pipelineId ? [api.get(`/api/insights/funnel?pipeline_id=${pipelineId}`).then(setFunnel), api.get(`/api/insights/velocity?pipeline_id=${pipelineId}`).then(setVelocity)] : []),
    ]).then(() => setLastUpdated(Date.now())).catch(console.error);
  }, [pipelineId]);
  const refreshMetrics = useAutoRefresh(reloadAll, { intervalMs: 60000, enabled: pipelinesLoaded });
  const refreshMetricsNow = async () => { setRefreshing(true); setFinanceSignal((n) => n + 1); await refreshMetrics(); setRefreshing(false); };

  if (loadError) return <div className="text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-4">{loadError}</div>;
  if (!metrics || !forecast) return <SkeletonPage />;

  const maxStageValue = Math.max(...metrics.deals_by_stage.map((s) => s.value), 1);
  const maxTaskCount = Math.max(...Object.values(metrics.tasks_by_status), 1);
  const maxVelocity = velocity ? Math.max(...velocity.velocity.map((v) => v.avg_days), 1) : 1;

  const dealsListUrl = (extraParams) => {
    const qs = new URLSearchParams(extraParams);
    if (pipelineId) qs.set('pipeline_id', pipelineId);
    return `/deals-list?${qs.toString()}`;
  };

  return (
    <div>
      {dashboard?.missing_rates?.length > 0 && (
        <div role="alert" className="mb-4 px-4 py-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-yellow-200 text-xs">
          Falta la tasa de cambio de {dashboard.missing_rates.join(', ')}: los tratos en esa moneda no se suman al USD. Agrégala en Configuración → Tipos de cambio.
        </div>
      )}
      <div className="flex items-center justify-between mb-6">
        <PageTitle icon={TitleIcon}>Métricas</PageTitle>
        <div className="flex flex-wrap items-center gap-2">
          <LiveStatus lastUpdated={lastUpdated} onRefresh={refreshMetricsNow} refreshing={refreshing} />
        </div>
      </div>

      {/* Filtro por línea: cambia TODO lo de abajo (finanzas, tratos, embudo y velocidad) */}
      <div role="tablist" aria-label="Línea de negocio" className="flex flex-wrap gap-1.5 mb-6 p-1 rounded-xl bg-brand-panel border border-brand-border w-fit">
        {[{ id: null, name: 'Todo el negocio' }, ...pipelines].map((p) => {
          const active = (pipelineId || null) === p.id;
          return (
            <button key={p.id || 'all'} role="tab" aria-selected={active} type="button" onClick={() => setPipelineIdPersist(p.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-manrope font-medium transition ${active ? 'bg-gradient-to-r from-brand-violet to-brand-magenta text-white shadow' : 'text-brand-muted hover:text-brand-white hover:bg-brand-bg'}`}>
              {p.name}
            </button>
          );
        })}
      </div>

      <FinancePanel refreshSignal={financeSignal} line={pipelines.find((p) => p.id === pipelineId)?.name || null} />

      {dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
          {/* Insights AI Report — valor de deals creados por mes, apilado por pipeline */}
          <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth lg:col-span-2">
            <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-4">
              <TrendingUp size={15} className="text-brand-muted" /> Valor de tratos creados por mes
            </div>
            {(() => {
              const pipelineNames = dashboard.pipelines.map((p) => p.name);
              const colorByPipeline = Object.fromEntries(pipelineNames.map((n) => [n, colorForName(n)]));
              // FIX "huecos": no tiene sentido mostrar sep-dic vacíos cuando todavía no llegan —
              // son meses futuros del año en curso, no ceros reales. Se recortan del gráfico
              // (si se está viendo un año pasado, sí se muestran los 12 completos).
              const isCurrentYear = dashboard.year === new Date().getFullYear();
              const currentMonthKey = dashboard.deals_by_month.find((x) => x.is_current_month)?.month;
              const visibleMonths = isCurrentYear && currentMonthKey
                ? dashboard.deals_by_month.filter((m) => m.month <= currentMonthKey)
                : dashboard.deals_by_month;
              const max = Math.max(...visibleMonths.map((m) => m.total), 1);
              return (
                <>
                  <div className="flex items-end gap-2 h-48">
                    {visibleMonths.map((m) => (
                      <div
                        key={m.month}
                        onClick={() => m.total > 0 && navigate(dealsListUrl({ status: 'abierto,ganado,perdido', created_month: m.month }))}
                        className={`flex-1 flex flex-col items-center justify-end h-full group relative ${m.total > 0 ? 'cursor-pointer' : ''}`}
                      >
                        {m.total > 0 && (
                          <div className="text-[10px] text-brand-muted font-tech mb-1 group-hover:text-brand-ice transition">${(m.total / 1000).toFixed(1)}K</div>
                        )}
                        <div
                          className={`w-full flex flex-col-reverse rounded-t-md overflow-hidden transition ${m.total > 0 ? 'group-hover:opacity-80' : ''} ${m.is_current_month ? 'outline outline-1 outline-brand-ice/40' : ''}`}
                          style={{ height: `${Math.max((m.total / max) * 100, m.total > 0 ? 3 : 0)}%` }}
                        >
                          {Object.entries(m.by_pipeline).map(([pName, val]) => (
                            <div
                              key={pName}
                              title={`${pName}: $${val.toLocaleString()}`}
                              style={{ height: `${(val / m.total) * 100}%`, backgroundColor: colorByPipeline[pName] }}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between mt-2">
                    {visibleMonths.map((m) => (
                      <div key={m.month} className={`flex-1 text-center text-[10px] font-tech ${m.is_current_month ? 'text-brand-ice' : 'text-brand-muted'}`}>
                        {m.label}{m.is_current_month ? ' •' : ''}
                      </div>
                    ))}
                  </div>
                  {visibleMonths.some((m) => m.is_current_month) && (
                    <div className="text-[10px] text-brand-muted mt-1">• mes en curso, todavía no termina</div>
                  )}
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-4">
                    {pipelineNames.map((n) => (
                      <div key={n} className="flex items-center gap-1.5 text-xs text-brand-muted">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colorByPipeline[n] }} />
                        {n}
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>

          {/* Deal duration */}
          <div
            onClick={() => navigate(dealsListUrl({ status: 'ganado,perdido' }))}
            className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth flex flex-col cursor-pointer hover:border-brand-violet transition"
          >
            <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-4">
              <Clock size={15} className="text-brand-muted" /> Duración de los tratos
            </div>
            <div className="flex-1 flex flex-col items-center justify-center text-center">
              <div className="text-3xl font-headline font-semibold">{dashboard.deal_duration_avg_days} días</div>
              <div className="text-xs text-brand-muted mt-2">Duración promedio (días)</div>
              {/* Desglose ganados vs. perdidos dentro del mismo bloque centrado — antes vivía
                  como hermano DESPUÉS de este flex-1, así que cuando la tarjeta era alta
                  (ej. con "Todos los pipelines", donde el gráfico de al lado crece por la
                  leyenda de 12 pipelines), "229 días" quedaba centrado arriba y el desglose
                  se iba al fondo de la tarjeta, dejando un hueco enorme en el medio. */}
              <div className="grid grid-cols-2 gap-6 pt-4 mt-4 border-t border-brand-border w-full max-w-[220px]">
                <div className="text-center">
                  <div className="text-lg font-headline font-semibold text-green-400">{dashboard.deal_duration_avg_days_won}d</div>
                  <div className="text-[11px] text-brand-muted mt-0.5">Ganados</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-headline font-semibold text-red-400">{dashboard.deal_duration_avg_days_lost}d</div>
                  <div className="text-[11px] text-brand-muted mt-0.5">Perdidos</div>
                </div>
              </div>
            </div>
          </div>

          {/* Deals lost by reasons */}
          <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth lg:col-span-1">
            <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-4">
              <PieChart size={15} className="text-brand-muted" /> Tratos perdidos por motivo
            </div>
            {dashboard.lost_total === 0 ? (
              <div className="text-brand-muted text-sm">Sin tratos perdidos todavía.</div>
            ) : (() => {
              let cumulative = 0;
              const gradientParts = dashboard.deals_lost_by_reason.map((r) => {
                const start = cumulative;
                cumulative += r.pct;
                return `${colorForName(r.reason)} ${start}% ${cumulative}%`;
              });
              return (
                <div className="flex items-center gap-4">
                  <div
                    className="w-28 h-28 rounded-full flex-shrink-0"
                    style={{ background: `conic-gradient(${gradientParts.join(', ')})` }}
                  />
                  <div className="space-y-1.5 min-w-0">
                    {dashboard.deals_lost_by_reason.map((r) => (
                      <div
                        key={r.reason}
                        onClick={() => navigate(dealsListUrl({ status: 'perdido', lost_reason: r.reason }))}
                        className="flex items-center gap-1.5 text-xs cursor-pointer hover:bg-brand-bg rounded px-1 -mx-1 py-0.5 transition"
                      >
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: colorForName(r.reason) }} />
                        <span className="text-brand-muted truncate">{r.reason}</span>
                        <span className="text-brand-white font-tech flex-shrink-0">{r.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            <div className="text-xs text-brand-muted font-tech mt-3">{dashboard.lost_total} tratos perdidos en total</div>
            {dashboard.deals_lost_by_stage?.length > 0 && (
              <div className="mt-5 pt-4 border-t border-brand-border">
                <div className="text-xs text-brand-muted font-tech uppercase mb-3">En qué etapa se pierden</div>
                <div className="space-y-2.5">
                  {dashboard.deals_lost_by_stage.map((st) => (
                    <div key={st.stage}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span>{st.stage}</span>
                        <span className="font-tech text-brand-muted">{st.count} · {st.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-brand-bg overflow-hidden mb-1">
                        <div className="h-full bg-gradient-to-r from-red-500/70 to-brand-magenta rounded-full" style={{ width: `${st.pct}%` }} />
                      </div>
                      <div className="text-[11px] text-brand-muted truncate">
                        {st.top_reasons.map((r) => `${r.reason} (${r.count})`).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Average value of won deals */}
          <div
            onClick={() => navigate(dealsListUrl({ status: 'ganado', closed_year: String(new Date().getFullYear()) }))}
            className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth flex flex-col cursor-pointer hover:border-brand-violet transition"
          >
            <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-4">
              <DollarSign size={15} className="text-brand-muted" /> Valor promedio de tratos ganados
            </div>
            {dashboard.won_avg_value.pct_change !== null && (
              <div className={`text-sm font-tech mb-1 ${dashboard.won_avg_value.pct_change >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {dashboard.won_avg_value.pct_change >= 0 ? '▲' : '▼'} {Math.abs(dashboard.won_avg_value.pct_change)}%
              </div>
            )}
            <div className="text-3xl font-headline font-semibold">${dashboard.won_avg_value.current.toLocaleString()}</div>
            <div className="text-xs text-brand-muted mt-2">{dashboard.won_avg_value.count} tratos ganados este año</div>

            {/* País líder en ventas — llena el hueco que quedaba en esta tarjeta */}
            {dashboard.sales_by_country.length > 0 && (
              <div className="pt-4 mt-4 border-t border-brand-border">
                <div className="flex items-center gap-1.5 text-xs text-brand-muted uppercase tracking-wide mb-3">
                  <Globe size={12} /> Ventas por país (histórico)
                </div>
                <div className="space-y-2">
                  {dashboard.sales_by_country.slice(0, 5).map((c, i) => (
                    <div
                      key={c.name}
                      onClick={() => navigate(dealsListUrl({ status: 'ganado', country: c.name }))}
                      className="cursor-pointer group"
                    >
                      <div className="flex justify-between text-xs mb-1">
                        <span className={`${i === 0 ? 'text-brand-white' : 'text-brand-muted'} group-hover:text-brand-ice transition`}>{i === 0 ? '🏆 ' : ''}{c.name}</span>
                        <span className="text-brand-ice font-tech">${c.value_usd.toLocaleString()}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-brand-bg overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand-violet to-brand-magenta group-hover:opacity-80 transition"
                          style={{ width: `${Math.max((c.value_usd / dashboard.sales_by_country[0].value_usd) * 100, 2)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Ventas por facturación — campo explícito del trato (no inferido), a diferencia
              de "Ventas por país" de arriba. Más confiable porque es la entidad real que
              factura, cargada a mano, no una aproximación por empresa/pipeline. */}
          {dashboard.sales_by_facturacion.length > 0 && (
            <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth lg:col-span-2">
              <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-1">
                <Globe size={15} className="text-brand-muted" /> Ventas por facturación (histórico)
              </div>
              <p className="text-xs text-brand-muted mb-4">Por la entidad que factura el trato, no por el país de la empresa.</p>
              <div className="space-y-2.5">
                {dashboard.sales_by_facturacion.map((c, i) => (
                  <div
                    key={c.name}
                    onClick={() => navigate(dealsListUrl({ status: 'ganado', facturacion: c.name }))}
                    className="cursor-pointer group"
                  >
                    <div className="flex justify-between text-xs mb-1">
                      <span className={`${i === 0 ? 'text-brand-white' : 'text-brand-muted'} group-hover:text-brand-ice transition`}>{i === 0 ? '🏆 ' : ''}{c.name}</span>
                      <span className="text-brand-ice font-tech">${c.value_usd.toLocaleString()}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-brand-bg overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand-violet to-brand-magenta group-hover:opacity-80 transition"
                        style={{ width: `${Math.max((c.value_usd / dashboard.sales_by_facturacion[0].value_usd) * 100, 2)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Deals won over time */}
          <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth lg:col-span-2">
            <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-4">
              <TrendingUp size={15} className="text-brand-muted" /> Tratos ganados a lo largo del tiempo
            </div>
            {(() => {
              const isCurrentYear = dashboard.year === new Date().getFullYear();
              const currentMonthKey = dashboard.deals_won_by_month.find((x) => x.is_current_month)?.month;
              const visibleMonths = isCurrentYear && currentMonthKey
                ? dashboard.deals_won_by_month.filter((m) => m.month <= currentMonthKey)
                : dashboard.deals_won_by_month;
              const max = Math.max(...visibleMonths.map((m) => m.value), 1);
              return (
                <>
                  <div className="flex items-end gap-2 h-40">
                    {visibleMonths.map((m) => (
                      <div
                        key={m.month}
                        onClick={() => m.value > 0 && navigate(dealsListUrl({ status: 'ganado', closed_month: m.month }))}
                        className={`flex-1 flex flex-col items-center justify-end h-full group ${m.value > 0 ? 'cursor-pointer' : ''}`}
                      >
                        {m.value > 0 && <div className="text-[10px] text-brand-muted font-tech mb-1 group-hover:text-brand-ice transition">${(m.value / 1000).toFixed(1)}K</div>}
                        <div
                          className={`w-full bg-gradient-to-t from-brand-violet to-brand-magenta rounded-t-md group-hover:opacity-80 transition ${m.is_current_month ? 'outline outline-1 outline-brand-ice/40' : ''}`}
                          style={{ height: `${Math.max((m.value / max) * 100, m.value > 0 ? 3 : 0)}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between mt-2">
                    {visibleMonths.map((m) => (
                      <div key={m.month} className={`flex-1 text-center text-[10px] font-tech ${m.is_current_month ? 'text-brand-ice' : 'text-brand-muted'}`}>{m.label}</div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      <LinesByCountryPanel year={dashboard?.year} />
      <RevenueBreakdownPanel />

      {/* MRR / ARR — normalizado por frecuencia de facturación de cada producto (mensual
          tal cual, anual /12, único no cuenta). Sin seguimiento de cancelaciones todavía,
          así que "Ganado" es la suma de lo vendido como recurrente asumiendo que sigue
          activo, no un MRR verificado mes a mes. */}
      {dashboard && (
      <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-6">
        <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-1">
          <DollarSign size={15} className="text-brand-muted" /> MRR / ARR
        </div>
        <p className="text-xs text-brand-muted mb-4">
          Ingreso recurrente mensual/anual según la frecuencia de facturación del trato. «Activo» descuenta los clientes que cancelaron (se registra en el trato ganado → «Registrar cancelación»).
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-brand-muted font-tech uppercase mb-2">Activo (ganado sin cancelar)</div>
            <div className="text-2xl font-headline font-semibold text-green-300">${dashboard.mrr_arr.mrr_won.toLocaleString()}<span className="text-sm text-brand-muted font-tech"> MRR</span></div>
            <div className="text-sm text-brand-muted font-tech mt-1">${dashboard.mrr_arr.arr_won.toLocaleString()} ARR</div>
          </div>
          <div>
            <div className="text-xs text-brand-muted font-tech uppercase mb-2">En pipeline (potencial)</div>
            <div className="text-2xl font-headline font-semibold text-brand-ice">${dashboard.mrr_arr.mrr_pipeline.toLocaleString()}<span className="text-sm text-brand-muted font-tech"> MRR</span></div>
            <div className="text-sm text-brand-muted font-tech mt-1">${dashboard.mrr_arr.arr_pipeline.toLocaleString()} ARR</div>
          </div>
          <div>
            <div className="text-xs text-brand-muted font-tech uppercase mb-2">En pipeline (ponderado por probabilidad)</div>
            <div className="text-2xl font-headline font-semibold">${dashboard.mrr_arr.mrr_pipeline_weighted.toLocaleString()}<span className="text-sm text-brand-muted font-tech"> MRR</span></div>
            <div className="text-sm text-brand-muted font-tech mt-1">${dashboard.mrr_arr.arr_pipeline_weighted.toLocaleString()} ARR</div>
          </div>
        </div>
        {dashboard.mrr_arr.churn?.enabled && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5 pt-4 border-t border-brand-border">
            <div>
              <div className="text-xs text-brand-muted font-tech uppercase mb-1">Clientes recurrentes activos</div>
              <div className="text-xl font-headline font-semibold">{dashboard.mrr_arr.churn.active_customers}</div>
            </div>
            <div>
              <div className="text-xs text-brand-muted font-tech uppercase mb-1">MRR perdido este mes</div>
              <div className={`text-xl font-headline font-semibold ${dashboard.mrr_arr.churn.mrr_churned_month > 0 ? 'text-red-300' : ''}`}>
                ${dashboard.mrr_arr.churn.mrr_churned_month.toLocaleString()}
              </div>
              <div className="text-xs text-brand-muted">{dashboard.mrr_arr.churn.churned_month_count} cancelaciones</div>
            </div>
            <div>
              <div className="text-xs text-brand-muted font-tech uppercase mb-1">Churn del mes (MRR)</div>
              <div className={`text-xl font-headline font-semibold ${dashboard.mrr_arr.churn.churn_rate_month_pct >= 3 ? 'text-red-300' : 'text-green-300'}`}>
                {dashboard.mrr_arr.churn.churn_rate_month_pct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-brand-muted font-tech uppercase mb-1">MRR perdido histórico</div>
              <div className="text-xl font-headline font-semibold text-brand-muted">${dashboard.mrr_arr.churn.mrr_churned_total.toLocaleString()}</div>
              <div className="text-xs text-brand-muted">{dashboard.mrr_arr.churn.churned_total_count} clientes</div>
            </div>
          </div>
        )}
        {dashboard.mrr_arr.churn && !dashboard.mrr_arr.churn.enabled && (
          <div className="mt-4 text-xs text-yellow-300">Para medir cancelaciones falta correr la migración 060 en Supabase.</div>
        )}
      </div>
      )}

      {/* Producto — ganado y pipeline abierto por producto. Sale del producto que se eligió en el
          trato (catálogo de Productos) o, si el trato no lo tiene, del embudo cuando este ya dice la
          línea (Bit WiFi, Bit Music, Neomedia). Así los embudos por país (Ecuador, Panamá, México, Perú,
          RD…) también cuentan por producto: Email Marketing, WhatsApp Marketing, Loyalty, SMS, etc. */}
      {dashboard && (dashboard.product_insights || []).length > 0 && (() => {
        const rows = dashboard.product_insights;
        const maxWon = Math.max(1, ...rows.map((r) => r.won_value_usd));
        return (
          <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-6">
            <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-1">
              <Package2 size={15} className="text-brand-muted" /> Ventas por producto
            </div>
            <p className="text-xs text-brand-muted mb-4">
              Ganado y pipeline abierto por producto. Cuenta el producto elegido en cada trato; si no tiene, el que indica su embudo (Bit WiFi, Bit Music, Neomedia).
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-brand-muted text-xs">
                    <th className="py-2 pr-4 font-normal">Producto</th>
                    <th className="py-2 pr-4 font-normal w-1/3 hidden sm:table-cell">Participación (ganado)</th>
                    <th className="py-2 pr-4 font-normal text-right">Ganado</th>
                    <th className="py-2 pr-4 font-normal text-right hidden sm:table-cell"># Ganados</th>
                    <th className="py-2 pr-4 font-normal text-right">Pipeline abierto</th>
                    <th className="py-2 font-normal text-right hidden sm:table-cell"># Abiertos</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.name} className="border-t border-brand-border">
                      <td className="py-2 pr-4">{i === 0 && r.won_value_usd > 0 ? '🏆 ' : ''}{r.name}</td>
                      <td className="py-2 pr-4 hidden sm:table-cell">
                        <div className="h-1.5 rounded-full bg-brand-bg overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-brand-violet to-brand-magenta" style={{ width: `${Math.round((r.won_value_usd / maxWon) * 100)}%` }} />
                        </div>
                      </td>
                      <td className="py-2 pr-4 text-right text-brand-ice font-tech">${r.won_value_usd.toLocaleString()}<span className="sm:hidden block text-[11px] text-brand-muted">{r.won_count} ganados</span></td>
                      <td className="py-2 pr-4 text-right text-brand-muted font-tech hidden sm:table-cell">{r.won_count}</td>
                      <td className="py-2 pr-4 text-right text-brand-muted font-tech">${r.pipeline_value_usd.toLocaleString()}<span className="sm:hidden block text-[11px]">{r.pipeline_count} abiertos</span></td>
                      <td className="py-2 text-right text-brand-muted font-tech hidden sm:table-cell">{r.pipeline_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Hardware — ganado y pipeline abierto por tipo/marca. Con un pipeline puntual
          elegido arriba (ej. Bit WiFi) da el ranking real de qué se vende más; con
          "Todos los pipelines" mezcla hardware de líneas de negocio distintas. */}
      {dashboard && dashboard.hardware_insights.length > 0 && (
      <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-6">
        <div className="flex items-center gap-1.5 text-sm font-manrope font-medium mb-1">
          <Package2 size={15} className="text-brand-muted" /> Hardware
        </div>
        <p className="text-xs text-brand-muted mb-4">
          Ganado y pipeline abierto por tipo de hardware del trato. Elige un pipeline arriba (ej. Bit WiFi) para ver el ranking de marcas real, en vez de mezclar líneas de negocio distintas.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-brand-muted text-xs">
                <th className="py-2 pr-4 font-normal">Hardware</th>
                <th className="py-2 pr-4 font-normal text-right">Ganado</th>
                <th className="py-2 pr-4 font-normal text-right hidden sm:table-cell"># Ganados</th>
                <th className="py-2 pr-4 font-normal text-right">Pipeline abierto</th>
                <th className="py-2 font-normal text-right hidden sm:table-cell"># Abiertos</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.hardware_insights.map((h, i) => (
                <tr
                  key={h.name}
                  onClick={() => navigate(dealsListUrl({ status: 'ganado', hardware_type: h.name }))}
                  className="border-t border-brand-border row-hover cursor-pointer"
                >
                  <td className="py-2 pr-4">
                    {i === 0 && h.won_value_usd > 0 ? '🏆 ' : ''}{h.name}
                  </td>
                  <td className="py-2 pr-4 text-right text-brand-ice font-tech">${h.won_value_usd.toLocaleString()}<span className="sm:hidden block text-[11px] text-brand-muted">{h.won_count} ganados</span></td>
                  <td className="py-2 pr-4 text-right text-brand-muted font-tech hidden sm:table-cell">{h.won_count}</td>
                  <td className="py-2 pr-4 text-right text-brand-muted font-tech">${h.pipeline_value_usd.toLocaleString()}<span className="sm:hidden block text-[11px]">{h.pipeline_count} abiertos</span></td>
                  <td className="py-2 text-right text-brand-muted font-tech hidden sm:table-cell">{h.pipeline_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* MRR/ARR por país de facturación + pipeline — cruza la entidad/país que factura
          con la línea de negocio (pipeline) asociada, para ver de dónde viene el ingreso
          recurrente real, no solo el total mezclado. Grilla de tarjetas en vez de tabla
          plana — más fácil de escanear y con jerarquía visual real para el número que
          importa (MRR ganado). */}
      {dashboard && dashboard.mrr_by_country_pipeline.length > 0 && (
      <div className="bg-gradient-to-br from-brand-panel to-brand-bg border border-brand-border rounded-2xl p-5 panel-depth mb-6">
        <div className="flex items-center gap-1.5 text-sm font-manrope font-semibold tracking-wide uppercase text-brand-muted mb-1">
          <Globe size={15} className="text-brand-magenta" /> MRR / ARR por país de facturación y pipeline
        </div>
        <p className="text-xs text-brand-muted mb-4">
          Por la entidad que factura el trato (no el país de la empresa) cruzada con su pipeline. Solo cuenta lo etiquetado con frecuencia de facturación mensual o anual.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {dashboard.mrr_by_country_pipeline.map((r, i) => {
            const cardPipeline = pipelines.find((p) => p.name === r.pipeline);
            const goToDeals = () => {
              const qs = new URLSearchParams({ status: 'ganado,abierto' });
              if (cardPipeline) qs.set('pipeline_id', cardPipeline.id);
              qs.set('facturacion', r.country === 'Sin especificar' ? '__sin_especificar__' : r.country);
              navigate(`/deals-list?${qs.toString()}`);
            };
            return (
            <div
              key={`${r.country}-${r.pipeline}`}
              onClick={goToDeals}
              className={`relative rounded-xl p-4 border overflow-hidden cursor-pointer hover:border-brand-violet/50 transition ${i === 0 && r.mrr_won > 0 ? 'border-brand-violet/40 bg-brand-violet/[0.06]' : 'border-brand-border bg-brand-bg/60'}`}
            >
              {i === 0 && r.mrr_won > 0 && (
                <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-brand-magenta/20 blur-2xl pointer-events-none" />
              )}
              <div className="flex items-center justify-between mb-3 relative">
                <div className="flex items-center gap-1.5 text-sm font-manrope font-medium">
                  <Briefcase size={13} className="text-brand-muted" /> {r.pipeline}
                </div>
                <div className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border ${r.country === 'Sin especificar' ? 'text-yellow-300 border-yellow-500/30 bg-yellow-500/10' : 'text-brand-muted border-brand-border bg-brand-panel'}`}>
                  <Globe size={10} /> {r.country}
                </div>
              </div>

              <div className="mb-3">
                <div className="text-[10px] uppercase tracking-wide text-brand-muted mb-0.5">MRR ganado</div>
                <div className="font-headline text-2xl font-bold bg-gradient-to-r from-white to-brand-ice bg-clip-text text-transparent">
                  ${r.mrr_won.toLocaleString()}
                </div>
                <div className="text-xs text-brand-muted">${r.arr_won.toLocaleString()} ARR</div>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-brand-border/60 text-xs">
                <span className="text-brand-muted">Pipeline potencial</span>
                <span className="font-tech text-brand-white">${r.mrr_pipeline.toLocaleString()} <span className="text-brand-muted">/ ${r.arr_pipeline.toLocaleString()} ARR</span></span>
              </div>
              {r.country === 'Sin especificar' && (
                <div className="mt-2 text-[11px] text-yellow-300/80">Clic para ver y completar estos tratos →</div>
              )}
            </div>
            );
          })}
        </div>
      </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth">
          <div className="flex items-center gap-1.5 text-brand-muted text-sm mb-1"><Percent size={13} /> Win rate</div>
          <div className="text-2xl font-headline font-semibold bg-gradient-to-r from-brand-violet to-brand-magenta bg-clip-text text-transparent">
            {metrics.win_rate_pct !== null ? `${metrics.win_rate_pct}%` : '—'}
          </div>
          <div className="text-xs text-brand-muted font-tech mt-1">
            {metrics.won_count} ganados / {metrics.lost_count} perdidos
          </div>
        </div>
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth md:col-span-2">
          <div className="flex items-center gap-1.5 text-brand-muted text-sm mb-2"><TrendingUp size={13} /> Forecast (próximos 3 meses, USD)</div>
          <div className="flex gap-4">
            {forecast.months.map((m) => (
              <div key={m.month} className="flex-1">
                <div className="text-xs text-brand-muted font-tech mb-1">{m.month}</div>
                <div className="text-brand-ice font-tech text-sm">${m.weighted_usd.toLocaleString()}</div>
                <div className="text-brand-muted font-tech text-xs">de ${m.unweighted_usd.toLocaleString()} total</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Embudo de conversión */}
      {funnel && (
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-4">
          <div className="font-manrope font-medium mb-1 flex items-center gap-2"><Filter size={15} /> Embudo de conversión</div>
          <div className="text-xs text-brand-muted font-tech mb-4">{funnel.total_deals} deals totales en este pipeline</div>
          <div className="flex items-end gap-2 h-40">
            {funnel.funnel.map((s) => (
              <div key={s.stage_id} className="flex-1 flex flex-col items-center justify-end h-full">
                <div className="text-xs text-brand-ice font-tech mb-1">{s.pct_of_total}%</div>
                <div
                  className="w-full bg-gradient-to-t from-brand-violet to-brand-magenta rounded-t-md"
                  style={{ height: `${Math.max(s.pct_of_total, 3)}%` }}
                />
                <div className="text-xs text-brand-muted mt-2 text-center">{s.stage}</div>
                <div className="text-xs text-brand-muted font-tech">{s.deals_reached}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Velocidad por etapa */}
      {velocity && (
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-4">
          <div className="font-manrope font-medium mb-4 flex items-center gap-2"><Gauge size={15} /> Velocidad por etapa (días promedio)</div>
          {velocity.velocity.map((v) => (
            <Bar key={v.stage_id} label={`${v.stage} (${v.sample_size} deals)`} value={v.avg_days} max={maxVelocity} suffix="d" />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth">
          <div className="font-manrope font-medium mb-4 flex items-center gap-2"><Package2 size={15} /> Pipeline por etapa (valor)</div>
          {metrics.deals_by_stage.map((s) => (
            <Bar key={s.stage} label={s.stage} value={s.value} max={maxStageValue} prefix="$" />
          ))}
          {metrics.deals_by_stage.length === 0 && (
            <div className="text-brand-muted text-sm">Sin deals abiertos.</div>
          )}
        </div>

        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth">
          <div className="font-manrope font-medium mb-4 flex items-center gap-2"><ListChecks size={15} /> Tareas por estado</div>
          {/* Se muestran los 4 estados posibles siempre, no solo los que ya tienen tareas —
              antes con pocos datos (ej. solo "pendiente" y "bloqueada") esta tarjeta quedaba
              con 2 filas junto a "Pipeline por etapa" con 6, dejando un hueco vacío al lado. */}
          {['pendiente', 'en_progreso', 'bloqueada', 'completada'].map((status) => (
            <Bar key={status} label={status} value={metrics.tasks_by_status[status] || 0} max={maxTaskCount} />
          ))}
        </div>
      </div>

      {/* Avance de proyectos activos — ya lo calculaba el backend pero nunca se mostraba */}
      {metrics.project_progress.length > 0 && (
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-4">
          <div className="font-manrope font-medium mb-1 flex items-center gap-2"><Briefcase size={15} /> Avance de proyectos activos</div>
          <p className="text-xs text-brand-muted mb-4">{metrics.project_progress.length} proyectos activos, % de tareas completadas. Los más atrasados primero.</p>
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {[...metrics.project_progress]
              .sort((a, b) => a.progress_pct - b.progress_pct)
              .map((p) => (
                <div key={p.project_id} onClick={() => navigate(`/projects/${p.project_id}`)} className="cursor-pointer group">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-brand-muted truncate group-hover:text-brand-white transition">{p.name}</span>
                    <span className="text-brand-ice font-tech flex-shrink-0 ml-2">{p.completed_tasks}/{p.total_tasks} · {p.progress_pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-brand-bg overflow-hidden">
                    <div
                      className={`h-full rounded-full ${p.progress_pct === 100 ? 'bg-green-400' : p.progress_pct === 0 ? 'bg-red-400/70' : 'bg-gradient-to-r from-brand-violet to-brand-magenta'}`}
                      style={{ width: `${Math.max(p.progress_pct, p.total_tasks > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Reuniones agendadas */}
      {meetings && (
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-4">
          <div className="flex items-center justify-between mb-1">
            <div className="font-manrope font-medium flex items-center gap-2"><Users size={15} /> Reuniones agendadas (últimas 8 semanas)</div>
            <div className="text-2xl font-headline font-semibold bg-gradient-to-r from-brand-violet to-brand-magenta bg-clip-text text-transparent">
              {meetings.total}
            </div>
          </div>
          <p className="text-xs text-brand-muted mb-4">Cruza todas las marcas de Bit Prospect con fecha de reunión cargada.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="text-xs text-brand-muted font-tech mb-2 uppercase">Por semana</div>
              {meetings.by_week.length > 0 ? (
                <div className="flex items-end gap-1.5 h-24">
                  {meetings.by_week.map((w) => {
                    const max = Math.max(...meetings.by_week.map((x) => x.count), 1);
                    const d = new Date(`${w.week}T00:00:00`);
                    return (
                      <div key={w.week} className="flex-1 flex flex-col items-center justify-end h-full group">
                        <div className="text-xs text-brand-ice font-tech mb-1 group-hover:scale-110 transition-transform">{w.count}</div>
                        <div
                          className="w-full bg-gradient-to-t from-brand-violet to-brand-magenta rounded-t group-hover:opacity-80 transition"
                          style={{ height: `${Math.max((w.count / max) * 100, 4)}%` }}
                          title={`Semana del ${d.toLocaleDateString()}`}
                        />
                        <div className="text-[9px] text-brand-muted font-tech mt-1">{d.toLocaleDateString('es', { day: 'numeric', month: 'short' })}</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-brand-muted text-xs py-6">Sin reuniones con fecha en las últimas {8} semanas.</div>
              )}
            </div>
            <div>
              <div className="text-xs text-brand-muted font-tech mb-2 uppercase">Por vendedor</div>
              {meetings.by_owner.length > 0 ? (
                <div className="space-y-2">
                  {meetings.by_owner.map((o) => {
                    const max = Math.max(...meetings.by_owner.map((x) => x.count), 1);
                    return (
                      <div key={o.owner}>
                        <div className="flex justify-between text-xs mb-0.5">
                          <span className="text-brand-muted truncate">{o.owner}</span>
                          <span className="text-brand-ice font-tech flex-shrink-0 ml-2">{o.count}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-brand-bg overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-brand-violet to-brand-magenta rounded-full" style={{ width: `${(o.count / max) * 100}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-brand-muted text-xs py-6">Sin datos todavía.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Producto que más se vende — ingresos reales (tratos ganados), por país e industria */}
      {productMetrics && (
        <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth mb-4">
          <div className="font-manrope font-medium mb-1 flex items-center gap-2"><Trophy size={15} className="text-yellow-400" /> Producto que más se vende</div>
          <div className="text-xs text-brand-muted font-tech mb-4">Ingresos en USD de tratos ganados con productos asociados</div>

          {productMetrics.products.length === 0 ? (
            <div className="text-brand-muted text-sm">Todavía no hay tratos ganados con productos agregados en su detalle.</div>
          ) : (
            <>
              {productMetrics.top && (
                <div className="flex items-center gap-4 mb-5 p-4 rounded-xl bg-gradient-to-r from-brand-violet/15 to-brand-magenta/15 border border-brand-violet/30">
                  <div className="text-3xl">🏆</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-brand-muted uppercase tracking-wide">Top #1</div>
                    <div className="font-headline text-lg font-semibold truncate">{productMetrics.top.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-brand-ice font-tech text-lg">${productMetrics.top.revenue_usd.toLocaleString()}</div>
                    <div className="text-brand-muted text-xs">{productMetrics.top.quantity} unidades</div>
                  </div>
                </div>
              )}

              <table className="w-full text-sm">
                <thead className="bg-brand-panel/80 text-brand-muted text-left">
                  <tr>
                    <th className="py-2 font-manrope font-normal">Producto</th>
                    <th className="py-2 font-manrope font-normal">Unidades</th>
                    <th className="py-2 font-manrope font-normal">Ingresos (USD)</th>
                    <th className="py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {productMetrics.products.map((p, i) => {
                    const isOpen = expandedProduct === p.name;
                    return (
                      <Fragment key={p.product_id || p.name}>
                        <tr
                          onClick={() => setExpandedProduct(isOpen ? null : p.name)}
                          className="border-t border-brand-border cursor-pointer row-hover"
                        >
                          <td className="py-2.5 flex items-center gap-2">
                            {i === 0 && <span className="text-yellow-400 text-xs">🏆</span>}
                            {p.name}
                          </td>
                          <td className="py-2.5 text-brand-muted font-tech">{p.quantity}</td>
                          <td className="py-2.5 text-brand-ice font-tech">${p.revenue_usd.toLocaleString()}</td>
                          <td className="py-2.5 text-brand-muted text-xs text-right">{isOpen ? '▲' : '▼'} país / industria</td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-brand-bg/40">
                            <td colSpan={4} className="py-4 px-2">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                  <div className="flex items-center gap-1.5 text-xs text-brand-muted uppercase tracking-wide mb-2">
                                    <Globe size={12} /> Por país
                                  </div>
                                  <div className="space-y-1.5">
                                    {p.by_country.map((c) => (
                                      <div key={c.name} className="flex justify-between text-xs">
                                        <span className="text-brand-muted">{c.name}</span>
                                        <span className="text-brand-white font-tech">${c.revenue_usd.toLocaleString()} · {c.quantity}u</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5 text-xs text-brand-muted uppercase tracking-wide mb-2">
                                    <Briefcase size={12} /> Por industria
                                  </div>
                                  <div className="space-y-1.5">
                                    {p.by_industry.map((c) => (
                                      <div key={c.name} className="flex justify-between text-xs">
                                        <span className="text-brand-muted">{c.name}</span>
                                        <span className="text-brand-white font-tech">${c.revenue_usd.toLocaleString()} · {c.quantity}u</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}

      {/* Historial / actividad reciente */}
      <div className="bg-brand-panel border border-brand-border rounded-xl p-5 panel-depth">
        <div className="font-manrope font-medium mb-4 flex items-center gap-2"><Activity size={15} /> Actividad reciente</div>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {feed.map((f) => (
            <div key={f.id} className="flex justify-between text-sm border-b border-brand-border/50 pb-2">
              {f.entity_type === 'invoice_sync' ? (
                <div className="text-brand-muted">{syncSummary(f)}</div>
              ) : (
                <div>
                  <span className="text-brand-white">{f.team_members?.full_name || 'Alguien'}</span>{' '}
                  <span className="text-brand-muted">{ACTION_LABELS[f.action] || f.action}</span>{' '}
                  <span className="text-brand-ice">{ENTITY_LABELS[f.entity_type] || f.entity_type}{f.entity_label ? ` "${f.entity_label}"` : ''}</span>
                </div>
              )}
              <div className="text-brand-muted font-tech text-xs whitespace-nowrap ml-3">
                {new Date(f.created_at).toLocaleString()}
              </div>
            </div>
          ))}
          {feed.length === 0 && <div className="text-brand-muted text-sm">Sin actividad todavía.</div>}
        </div>
      </div>
    </div>
  );
}
