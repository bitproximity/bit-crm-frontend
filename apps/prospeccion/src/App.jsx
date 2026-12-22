import { useCallback, useEffect, useMemo, useState, createContext, useContext } from 'react';
import { Inbox, Search, Users, BarChart3, Settings, LogOut, ExternalLink, AlertTriangle, Menu, LayoutGrid, ChevronDown } from 'lucide-react';
import { supabase } from './lib/supabase';
import { api, CRM_URL } from './lib/api';
import { Spinner, Toasts, BrandDot } from './components/ui';
import Login from './pages/Login';
import Home from './pages/Home';
import Today from './pages/Today';
import SearchPage from './pages/SearchPage';
import Leads from './pages/Leads';
import Stats from './pages/Stats';
import Brands from './pages/Brands';
import LeadDrawer from './components/LeadDrawer';

const Ctx = createContext(null);
export const useEngine = () => useContext(Ctx);

const NAV_SECTIONS = [
  { title: 'Trabajo diario', items: [
    { id: 'home', label: 'Inicio', icon: LayoutGrid },
    { id: 'today', label: 'Hoy', icon: Inbox, badge: 'today' },
  ] },
  { title: 'Prospectar', items: [
    { id: 'search', label: 'Buscar prospectos', icon: Search },
    { id: 'leads', label: 'Leads', icon: Users },
  ] },
  { title: 'Análisis', items: [{ id: 'stats', label: 'Métricas', icon: BarChart3 }] },
  { title: 'Configuración', items: [{ id: 'brands', label: 'Marcas y ajustes', icon: Settings }] },
];

export default function App() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <div className="h-full flex items-center justify-center"><Spinner className="w-6 h-6 text-brand-violet" /></div>;
  if (!session) return <Login />;
  return <Shell />;
}

function Shell() {
  const [config, setConfig] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState(() => localStorage.getItem('motor:view') || 'home');
  const [brand, setBrand] = useState(() => localStorage.getItem('motor:brand') || '');
  const [openLead, setOpenLead] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [todayCount, setTodayCount] = useState(null);
  const [brandMenu, setBrandMenu] = useState(false);

  const toast = useCallback((text, type = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, text, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 7000 : 3500);
  }, []);
  const handleError = useCallback((e) => {
    if (e?.code === 'MIGRATION_MISSING') setMigrationMissing(true);
    else toast(e?.message || 'Algo falló', 'error');
  }, [toast]);

  const loadConfig = useCallback(() => api.config().then(setConfig).catch((e) => setError(e.message)), []);
  useEffect(() => { loadConfig(); }, [loadConfig]);
  useEffect(() => { localStorage.setItem('motor:view', view); }, [view]);
  useEffect(() => { localStorage.setItem('motor:brand', brand); }, [brand]);
  useEffect(() => { api.today({ brand }).then((r) => setTodayCount(r.items.length)).catch(() => setTodayCount(null)); }, [brand, refreshKey]);

  const brandById = useMemo(() => Object.fromEntries((config?.brands || []).map((b) => [b.id, b])), [config]);
  const value = useMemo(() => ({
    config, brand, setBrand, brandById, toast, handleError, openLead: setOpenLead,
    refresh: () => setRefreshKey((k) => k + 1), refreshKey, reloadConfig: loadConfig, setView,
  }), [config, brand, brandById, toast, handleError, refreshKey, loadConfig]);

  if (error) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="card p-8 max-w-md text-center">
          <AlertTriangle className="w-8 h-8 mx-auto text-amber-400 mb-3" />
          <h2 className="font-sora text-lg font-semibold">No pude cargar el motor</h2>
          <p className="text-sm text-brand-muted mt-2">{error}</p>
          <div className="flex gap-2 justify-center mt-5">
            <button className="btn-secondary" onClick={() => { setError(null); loadConfig(); }}>Reintentar</button>
            <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
          </div>
        </div>
      </div>
    );
  }
  if (!config) return <div className="h-full flex items-center justify-center"><Spinner className="w-6 h-6 text-brand-violet" /></div>;

  const Page = { home: Home, today: Today, search: SearchPage, leads: Leads, stats: Stats, brands: Brands }[view] || Home;
  const current = brand ? brandById[brand] : null;

  return (
    <Ctx.Provider value={value}>
      <div className="h-full flex">
        {/* Barra lateral */}
        <aside className={`${menuOpen ? 'flex' : 'hidden'} md:flex fixed md:static inset-y-0 left-0 z-30 w-60 flex-col bg-brand-panel border-r border-brand-border`}>
          <div className="px-5 pt-5 pb-4 border-b border-brand-border">
            <img src="/brand/logo-on-black.png" alt="Bit" className="h-6" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <div className="mt-2 font-sora font-semibold text-sm">Motor de Prospección</div>
            <div className="text-[11px] font-mono text-brand-muted">generación de leads · 5 marcas</div>
          </div>
          <nav className="p-3 flex-1 overflow-y-auto">
            {NAV_SECTIONS.map((sec) => (
              <div key={sec.title} className="mb-4">
                <div className="px-3 mb-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-brand-muted/80">{sec.title}</div>
                <div className="space-y-0.5">
                  {sec.items.map((n) => (
                    <button key={n.id} onClick={() => { setView(n.id); setMenuOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${view === n.id ? 'bg-brand-panel2 text-brand-white border border-brand-border' : 'text-brand-muted hover:text-brand-white border border-transparent'}`}>
                      <n.icon className={`w-4 h-4 ${view === n.id ? 'text-brand-violet' : ''}`} />
                      <span className="flex-1 text-left">{n.label}</span>
                      {n.badge === 'today' && todayCount > 0 && <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-brand-violet/25 text-brand-white">{todayCount}</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className="p-3 border-t border-brand-border space-y-1">
            <a href={CRM_URL} target="_blank" rel="noreferrer" className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-brand-muted hover:text-brand-white"><ExternalLink className="w-4 h-4" />Abrir Bit CRM</a>
            <button onClick={() => supabase.auth.signOut()} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-brand-muted hover:text-brand-white"><LogOut className="w-4 h-4" />Salir</button>
            <div className="px-3 pt-2 text-[11px] text-brand-muted truncate">{config.me.name} · {config.me.role}</div>
          </div>
        </aside>
        {menuOpen && <div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={() => setMenuOpen(false)} />}

        <main className="flex-1 min-w-0 overflow-y-auto">
          {/* Barra superior: selector de marca */}
          <header className="sticky top-0 z-10 bg-brand-bg/95 backdrop-blur border-b border-brand-border px-4 md:px-8 py-3 flex items-center gap-3">
            <button className="md:hidden btn-ghost p-2" onClick={() => setMenuOpen(true)} aria-label="Menú"><Menu className="w-5 h-5" /></button>
            <div className="relative">
              <button onClick={() => setBrandMenu((o) => !o)} className="btn-secondary !py-1.5">
                {current ? <BrandDot brand={current} /> : <span className="w-2 h-2 rounded-full bg-brand-gradient" />}
                {current ? current.name : 'Todas las marcas'}<ChevronDown className="w-4 h-4 text-brand-muted" />
              </button>
              {brandMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setBrandMenu(false)} />
                  <div className="absolute left-0 mt-1 w-56 z-20 card p-1 shadow-2xl fade-in">
                    {[{ id: '', name: 'Todas las marcas' }, ...config.brands].map((b) => (
                      <button key={b.id || 'all'} onClick={() => { setBrand(b.id); setBrandMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-left hover:bg-brand-panel2 ${brand === b.id ? 'text-brand-white bg-brand-panel2' : 'text-brand-muted'}`}>
                        {b.id ? <BrandDot brand={b} /> : <span className="w-2 h-2 rounded-full bg-brand-gradient" />}{b.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="hidden lg:flex gap-1 ml-2">
              {config.brands.map((b) => (
                <button key={b.id} onClick={() => setBrand(brand === b.id ? '' : b.id)} className={`chip !py-1 hover:border-brand-muted/60 ${brand === b.id ? '!text-brand-white !border-brand-violet' : ''}`}>
                  <BrandDot brand={b} size={6} />{b.name.replace('Bit ', '')}
                </button>
              ))}
            </div>
            <div className="ml-auto text-xs text-brand-muted hidden md:block">{new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          </header>

          {migrationMissing && (
            <div className="mx-4 md:mx-8 mt-4 card border-amber-500/50 p-4 flex gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm">
                <b>Falta un paso de instalación:</b> corre <code className="font-mono text-brand-ice">migrations/083_motor_prospeccion.sql</code> (repo bit-crm-backend) en el SQL Editor del Supabase del CRM. Sin eso el motor no puede guardar leads.
              </div>
            </div>
          )}

          <div className="px-4 md:px-8 py-7 max-w-[1400px] mx-auto">
            <Page key={`${view}-${refreshKey}`} />
          </div>
        </main>
      </div>
      <LeadDrawer leadId={openLead} onClose={() => setOpenLead(null)} />
      <Toasts toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </Ctx.Provider>
  );
}
