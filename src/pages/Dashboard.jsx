import { useEffect, useRef, useState } from 'react';
import { FinanceStrip } from '../components/FinancePanel';
import StaleDealsBanner from '../components/StaleDealsBanner';
import ActivityHealthPanel from '../components/ActivityHealthPanel';
import LiveStatus from '../components/LiveStatus';
import { useNavigate, Link } from 'react-router-dom';
import { TrendingUp, DollarSign, Trophy, AlertCircle, ListTodo, Calendar, MapPin, Video, ExternalLink, PieChart, ListChecks, XCircle, PlusCircle, Crown, Package } from 'lucide-react';
import { api } from '../lib/api';
import { safeUrl } from '../lib/safeUrl';
import { monthLocal } from '../lib/dateOnly';
import { useAuth } from '../hooks/useAuth';

function Card({ icon: Icon, label, value, accent, tone, onClick, index = 0, big, alert }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      style={{ animationDelay: `${index * 50}ms` }}
      className={`card-elevated rounded-2xl group stagger-item text-left w-full ${onClick ? 'cursor-pointer hover:border-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-violet' : ''} ${big ? 'col-span-2 p-5 sm:p-6' : 'p-4 sm:p-5'} ${alert ? 'border-red-500/30' : ''}`}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="text-brand-muted text-sm font-manrope leading-snug pr-2 min-w-0">{label}</div>
        <Icon size={16} className={`flex-shrink-0 mt-0.5 ${alert ? 'text-red-400' : tone || 'text-brand-muted'}`} />
      </div>
      <div className={`${big ? 'text-3xl sm:text-4xl' : 'text-xl sm:text-2xl'} font-headline font-semibold tracking-tight truncate ${accent ? 'bg-gradient-to-r from-brand-violet to-brand-magenta bg-clip-text text-transparent' : alert ? 'text-red-300' : 'text-brand-white'}`}>
        {value}
      </div>
    </Tag>
  );
}

function Section({ title, action, children, className = '' }) {
  return (
    <section className={className}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-headline text-sm font-semibold text-brand-white/90">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Panel({ icon: Icon, title, action, children }) {
  return (
    <div className="bg-brand-panel border border-brand-border rounded-2xl overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-brand-border">
        <div className="flex items-center gap-2 min-w-0">
          <Icon size={15} className="text-brand-muted flex-shrink-0" />
          <h3 className="font-headline font-semibold text-sm truncate">{title}</h3>
        </div>
        {action}
      </div>
      <div className="p-5 flex-1">{children}</div>
    </div>
  );
}

const Empty = ({ children }) => <div className="text-brand-muted text-sm py-4 text-center">{children}</div>;

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function CardSkeleton() {
  return (
    <div className="bg-brand-panel border border-brand-border rounded-2xl p-5 animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="h-3 w-20 bg-brand-border rounded" />
        <div className="w-8 h-8 rounded-lg bg-brand-border" />
      </div>
      <div className="h-7 w-16 bg-brand-border rounded" />
    </div>
  );
}

function EventTime(startStr) {
  const d = new Date(startStr);
  if (isNaN(d)) return startStr; // fecha "todo el día", viene como YYYY-MM-DD
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  const dateLabel = isToday ? 'Hoy' : d.toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${dateLabel} · ${d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [events, setEvents] = useState(null);
  const [eventsError, setEventsError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const reloadRef = useRef(() => {});
  const [financeSignal, setFinanceSignal] = useState(0);
  const navigate = useNavigate();
  const { profile } = useAuth();

  useEffect(() => {
    // Entrar a la pantalla dispara además "focus" y "visibilitychange": sin este freno el mismo
    // dashboard se pedía 3 veces seguidas (≈3 s de trabajo del servidor para lo mismo). Ahora no se
    // vuelve a pedir mientras hay uno en curso ni en los 5 s siguientes.
    let running = false;
    let lastAt = 0;
    const loadDashboard = () => {
      if (running || Date.now() - lastAt < 5000) return;
      running = true;
      api.get('/api/dashboard')
        .then((d) => { lastAt = Date.now(); setData(d); setLastUpdated(Date.now()); })
        .catch(console.error)
        .finally(() => { running = false; });
    };
    reloadRef.current = () => { lastAt = 0; loadDashboard(); };
    loadDashboard();
    api.get('/api/gmail/calendar/events?days=7')
      .then(setEvents)
      .catch((err) => setEventsError(err.message || 'No se pudo cargar tu calendario'));

    // "Sincronizar en tiempo real" sin necesitar websockets: se refresca solo al volver
    // a esta pestaña (ej. terminaste algo en otra pestaña o app y regresas acá) y cada
    // 60s mientras la pantalla está visible y abierta — así los números nunca quedan
    // pegados en lo que había al momento de entrar.
    const onVisible = () => { if (document.visibilityState === 'visible') loadDashboard(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', loadDashboard);
    const interval = setInterval(() => { if (document.visibilityState === 'visible') loadDashboard(); }, 60000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', loadDashboard);
      clearInterval(interval);
    };
  }, []);

  const fmt = (n) => `$${Number(n || 0).toLocaleString()}`;
  const today = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  const seeAll = (to, text = 'Ver todo') => <Link to={to} className="text-xs text-brand-muted hover:text-brand-white transition whitespace-nowrap">{text}</Link>;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-brand-muted text-sm capitalize mb-1">{today}</p>
          <h1 className="font-headline text-2xl sm:text-3xl font-semibold tracking-tight">
            {greeting()}{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}
          </h1>
          <p className="text-brand-muted text-sm mt-1">Esto es lo que está pasando en Bit Proximity hoy.</p>
        </div>
        <LiveStatus lastUpdated={lastUpdated} onRefresh={() => { reloadRef.current(); setFinanceSignal((n) => n + 1); }} />
      </header>

      <div className="space-y-4 empty:hidden">
        <StaleDealsBanner />
        <ActivityHealthPanel />
      </div>

      <FinanceStrip refreshSignal={financeSignal} />

      <Section title="Pipeline y ventas">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {!data ? (
            Array.from({ length: 5 }).map((_, i) => <CardSkeleton key={i} />)
          ) : (
            <>
              <Card icon={DollarSign} label="Pipeline abierto (USD)" value={fmt(data.open_pipeline_value_usd)} accent onClick={() => navigate('/deals-list?status=abierto')} index={0} big />
              <Card icon={TrendingUp} label="Deals abiertos" value={data.open_deals} tone="text-blue-300" onClick={() => navigate('/deals-list?status=abierto')} index={1} />
              <Card icon={Trophy} label="Ganados este mes" value={data.won_this_month} tone="text-green-300" onClick={() => navigate('/deals-list?status=ganado&period=this_month')} index={2} />
              <Card icon={PlusCircle} label="Deals nuevos (este mes)" value={data.new_deals_this_month} tone="text-violet-300" onClick={() => navigate(`/deals-list?status=abierto,ganado,perdido&created_month=${monthLocal()}`)} index={3} />
              <Card icon={XCircle} label="Tratos perdidos (este mes)" value={data.lost_this_month} tone="text-red-300" onClick={() => navigate('/deals-list?status=perdido&period=this_month')} index={4} />
            </>
          )}
        </div>
      </Section>

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-x-6 gap-y-8">
          <Section title="Tareas" className="lg:col-span-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card icon={AlertCircle} label="Tareas vencidas" value={data.overdue_tasks} alert={data.overdue_tasks > 0} tone="text-brand-muted" onClick={() => navigate('/tasks')} index={5} />
              <Card icon={ListTodo} label="Mis tareas pendientes" value={data.my_open_tasks} tone="text-yellow-300" onClick={() => navigate('/tasks')} index={6} />
              <Card icon={ListChecks} label="Tareas pendientes (equipo)" value={data.team_pending_tasks} tone="text-cyan-300" onClick={() => navigate('/tasks')} index={7} />
            </div>
          </Section>
          <Section title="Líderes" className="lg:col-span-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card
                icon={Crown}
                label={data.top_pipeline_by_sales ? `Pipeline líder (${fmt(data.top_pipeline_by_sales.value_usd)})` : 'Pipeline líder en ventas'}
                value={data.top_pipeline_by_sales?.name || 'Sin datos'}
                tone="text-amber-300"
                onClick={data.top_pipeline_by_sales ? () => navigate(`/deals?pipeline_id=${data.top_pipeline_by_sales.id}`) : undefined}
                index={8}
              />
              <Card
                icon={Package}
                label={data.top_product_by_sales ? `Producto líder (${fmt(data.top_product_by_sales.revenue_usd)})` : 'Producto/servicio líder'}
                value={data.top_product_by_sales?.name || 'Sin datos'}
                tone="text-emerald-300"
                onClick={() => navigate('/products')}
                index={9}
              />
            </div>
          </Section>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Panel icon={PieChart} title="Pipeline abierto por embudo" action={seeAll('/deals', 'Ver embudos')}>
          {!data ? (
            <Empty>Cargando...</Empty>
          ) : data.pipeline_breakdown.length === 0 ? (
            <Empty>Sin tratos abiertos todavía.</Empty>
          ) : (
            <div className="space-y-4">
              {data.pipeline_breakdown.map((p) => {
                const max = Math.max(...data.pipeline_breakdown.map((x) => x.value_usd), 1);
                return (
                  <div key={p.name}>
                    <div className="flex justify-between items-baseline gap-3 text-sm mb-1.5">
                      <span className="text-brand-white truncate">{p.name}</span>
                      <span className="text-brand-muted flex-shrink-0 text-xs"><b className="text-brand-white font-semibold text-sm">{fmt(p.value_usd)}</b> · {p.count} {p.count === 1 ? 'trato' : 'tratos'}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div className="h-full bg-brand-violet rounded-full" style={{ width: `${(p.value_usd / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel icon={Calendar} title="Próximos eventos (7 días)" action={seeAll('/activities', 'Actividades')}>
          {eventsError ? (
            <div className="text-brand-muted text-sm">
              {eventsError.includes('conectado') ? (
                <>No tienes tu Google conectado. <Link to="/profile" className="text-brand-ice hover:underline">Conéctalo en Mi Perfil</Link>.</>
              ) : eventsError}
            </div>
          ) : !events ? (
            <Empty>Cargando...</Empty>
          ) : events.length === 0 ? (
            <Empty>Sin eventos programados en los próximos 7 días.</Empty>
          ) : (
            <ul className="divide-y divide-brand-border -my-2 max-h-72 overflow-y-auto">
              {events.slice(0, 8).map((e) => (
                <li key={e.id} className="py-3">
                  <div className="text-sm text-brand-white truncate">{e.title || '(sin título)'}</div>
                  <div className="text-xs text-brand-muted mt-0.5">{EventTime(e.start)}</div>
                  {(e.location || e.meetLink) && (
                    <div className="flex items-center gap-3 mt-1.5">
                      {e.location && <span className="flex items-center gap-1 text-xs text-brand-muted truncate"><MapPin size={11} /> {e.location}</span>}
                      {e.meetLink && (
                        <a href={safeUrl(e.meetLink)} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()} className="flex items-center gap-1 text-xs text-brand-ice hover:underline flex-shrink-0">
                          <Video size={11} /> Meet
                        </a>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel icon={Trophy} title="Últimos tratos ganados" action={seeAll('/deals-list?status=ganado', 'Ver ganados')}>
          {!data ? (
            <Empty>Cargando...</Empty>
          ) : data.recent_wins.length === 0 ? (
            <Empty>Sin tratos ganados todavía.</Empty>
          ) : (
            <ul className="divide-y divide-brand-border -my-2">
              {data.recent_wins.map((w, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="text-sm text-brand-white truncate">{w.title}</div>
                    {w.company && <div className="text-xs text-brand-muted truncate">{w.company}</div>}
                  </div>
                  <span className="text-green-300 font-semibold text-sm flex-shrink-0">{fmt(w.value_usd)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
