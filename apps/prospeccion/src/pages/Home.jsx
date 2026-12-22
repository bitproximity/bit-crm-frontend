import { useEffect, useMemo, useState } from 'react';
import { Zap, Users, Send, MessageSquareReply, CalendarCheck, Search, Database, Plus, ArrowRight, CheckCircle2, PauseCircle, XCircle } from 'lucide-react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Kpi, PageHeader, Spinner, Avatar, ChannelIcon, CHANNEL_META, BrandDot, Score, leadName, relDay } from '../components/ui';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export default function Home() {
  const { config, brand, brandById, handleError, openLead, setView } = useEngine();
  const [today, setToday] = useState(null);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.today({ brand }).then((r) => setToday(r.items)).catch((e) => { handleError(e); setToday([]); });
    api.stats(30).then(setStats).catch((e) => { handleError(e); setStats({ byBrand: {}, byChannel: {}, byDay: {} }); });
  }, [brand, handleError]);

  const brands = config.brands.filter((b) => !brand || b.id === brand);
  const sum = (keys) => brands.reduce((a, b) => a + keys.reduce((x, k) => x + (stats?.byBrand[b.id]?.[k] || 0), 0), 0);
  const touches30 = useMemo(() => Object.values(stats?.byChannel || {}).reduce((a, b) => a + b, 0), [stats]);
  const firstName = (config.me.name || '').split(' ')[0];
  const ready = today && stats;

  const sourceRows = [
    { id: 'apollo', label: 'Apollo', state: config.sources.apollo ? 'ok' : 'off', note: 'Decisores por cargo · búsqueda gratis' },
    { id: 'lusha', label: 'Lusha', state: config.sources.lusha ? 'ok' : 'off', note: 'Decisores por departamento · cobra créditos' },
    { id: 'ai', label: 'IA (Claude Haiku)', state: config.sources.ai ? 'ok' : 'off', note: 'Redacta email, WhatsApp, LinkedIn y llamada' },
    { id: 'places', label: 'Google Maps', state: config.sources.places ? 'ok' : 'paused', note: config.sources.places ? 'Negocios por ciudad' : 'Pausado: requiere facturación de Google' },
    { id: 'gmail', label: 'Gmail', state: config.gmail.length ? 'ok' : 'off', note: config.gmail.length ? `${config.gmail.length} cuenta(s) para enviar` : 'Conéctalo en Bit CRM → Perfil' },
  ];
  const stateIcon = { ok: <CheckCircle2 className="w-4 h-4 text-emerald-400" />, paused: <PauseCircle className="w-4 h-4 text-amber-400" />, off: <XCircle className="w-4 h-4 text-red-400" /> };

  return (
    <div className="fade-in">
      <PageHeader
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        subtitle={brand ? `Resumen de ${brandById[brand]?.name}` : 'Resumen de las 5 marcas · últimos 30 días'}
        actions={<>
          <button className="btn-secondary" onClick={() => setView('search')}><Search className="w-4 h-4" />Buscar prospectos</button>
          <button className="btn-primary" onClick={() => setView('today')}><Zap className="w-4 h-4" />Trabajar la bandeja</button>
        </>}
      />

      {!ready ? <div className="flex justify-center py-20"><Spinner className="w-6 h-6 text-brand-violet" /></div> : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Kpi label="Toques hoy" value={today.length} hint="según la cadencia" icon={Zap} accent="#E000FF" onClick={() => setView('today')} />
            <Kpi label="Leads activos" value={sum(['nuevo', 'en_secuencia']).toLocaleString('es')} hint={`+${sum(['nuevos_periodo'])} en 30 días`} icon={Users} accent="#8500FF" onClick={() => setView('leads')} />
            <Kpi label="Toques enviados" value={touches30.toLocaleString('es')} hint="últimos 30 días" icon={Send} accent="#00B4FF" />
            <Kpi label="Respondieron" value={sum(['respondio', 'reunion', 'ganado'])} hint={pct(sum(['respondio', 'reunion', 'ganado']), sum(['en_secuencia', 'respondio', 'reunion', 'ganado', 'descartado']))} icon={MessageSquareReply} accent="#F5B400" />
            <Kpi label="Reuniones" value={sum(['reunion', 'ganado'])} hint={`${sum(['ganado'])} ganados`} icon={CalendarCheck} accent="#00D4A0" />
          </div>

          <div className="grid lg:grid-cols-3 gap-5">
            {/* Bandeja */}
            <div className="card lg:col-span-2 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-brand-border">
                <div>
                  <h3 className="font-sora font-semibold">Para hoy</h3>
                  <p className="text-xs text-brand-muted mt-0.5">Los de mejor encaje primero</p>
                </div>
                <button className="btn-ghost text-xs" onClick={() => setView('today')}>Ver todo<ArrowRight className="w-3.5 h-3.5" /></button>
              </div>
              {today.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm text-brand-muted">No hay toques pendientes hoy.</p>
                  <button className="btn-primary mt-4" onClick={() => setView('search')}><Search className="w-4 h-4" />Buscar prospectos nuevos</button>
                </div>
              ) : (
                <div className="divide-y divide-brand-border">
                  {today.slice(0, 7).map((l) => (
                    <button key={l.id} onClick={() => openLead(l.id)} className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-brand-panel2/70 transition-colors">
                      <Avatar lead={l} size={34} />
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm truncate">{leadName(l)}{l.first_name && l.company_name && <span className="font-normal text-brand-muted"> · {l.company_name}</span>}</div>
                        <div className="text-xs text-brand-muted flex items-center gap-1.5 mt-0.5"><BrandDot brand={brandById[l.brand]} size={6} />{brandById[l.brand]?.name} · paso {l.step + 1}/{l.total_steps}</div>
                      </div>
                      <span className="hidden sm:flex items-center gap-1.5 text-xs text-brand-muted w-24"><ChannelIcon channel={l.due_channel} className="w-3.5 h-3.5" />{CHANNEL_META[l.due_channel]?.label}</span>
                      <Score value={l.score} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Fuentes */}
            <div className="card p-5">
              <h3 className="font-sora font-semibold mb-4">Conexiones</h3>
              <div className="space-y-3.5">
                {sourceRows.map((s) => (
                  <div key={s.id} className="flex items-start gap-3">
                    <span className="mt-0.5">{stateIcon[s.state]}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{s.label}</div>
                      <div className="text-xs text-brand-muted">{s.note}</div>
                    </div>
                  </div>
                ))}
              </div>
              {config.sources.places && config.placesUsage && (
                <div className="mt-4 text-xs text-brand-muted">Cupo gratis de Maps: {config.placesUsage.used}/{config.placesUsage.cap} este mes</div>
              )}
            </div>
          </div>

          {/* Embudo por marca */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-sora font-semibold">Embudo por marca</h3>
              <button className="btn-ghost text-xs" onClick={() => setView('stats')}>Métricas<ArrowRight className="w-3.5 h-3.5" /></button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {config.brands.map((b) => {
                const r = stats.byBrand[b.id] || {};
                const total = r.total || 0;
                const steps = [
                  ['Leads', total],
                  ['Contactados', (r.en_secuencia || 0) + (r.respondio || 0) + (r.reunion || 0) + (r.ganado || 0)],
                  ['Respondieron', (r.respondio || 0) + (r.reunion || 0) + (r.ganado || 0)],
                  ['Reunión', (r.reunion || 0) + (r.ganado || 0)],
                ];
                return (
                  <div key={b.id} className={`rounded-xl border border-brand-border bg-brand-bg p-4 ${brand && brand !== b.id ? 'opacity-40' : ''}`}>
                    <div className="flex items-center gap-2 text-sm font-semibold mb-3"><BrandDot brand={b} />{b.name}</div>
                    <div className="space-y-2">
                      {steps.map(([l, v]) => (
                        <div key={l}>
                          <div className="flex justify-between text-[11px] text-brand-muted"><span>{l}</span><span className="font-mono text-brand-white">{v}</span></div>
                          <div className="h-1.5 rounded-full bg-brand-border mt-1 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${total ? Math.max(v ? 4 : 0, (v / total) * 100) : 0}%`, background: b.color }} /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Accesos rápidos */}
          <div className="grid sm:grid-cols-3 gap-3">
            <QuickAction icon={Search} title="Buscar decisores" text="Apollo y Lusha por cargo, país e industria" onClick={() => setView('search')} />
            <QuickAction icon={Database} title="Traer una lista del CRM" text="Trabaja con cadencia contactos que ya tienes" onClick={() => setView('brands')} />
            <QuickAction icon={Plus} title="Agregar un lead a mano" text="Un contacto de una feria, un referido…" onClick={() => setView('leads')} />
          </div>
        </div>
      )}
    </div>
  );
}

function pct(a, b) { return b ? `${Math.round((a / b) * 100)}% de los contactados` : 'aún sin contactados'; }

function QuickAction({ icon: I, title, text, onClick }) {
  return (
    <button onClick={onClick} className="card p-4 text-left flex items-start gap-3 hover:border-brand-violet/60 transition-colors group">
      <span className="w-9 h-9 rounded-lg bg-brand-violet/15 flex items-center justify-center shrink-0"><I className="w-4 h-4 text-brand-violet" /></span>
      <span>
        <span className="block text-sm font-semibold group-hover:text-white">{title}</span>
        <span className="block text-xs text-brand-muted mt-0.5">{text}</span>
      </span>
    </button>
  );
}
