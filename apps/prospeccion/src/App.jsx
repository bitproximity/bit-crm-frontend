import { useCallback, useEffect, useMemo, useState, createContext, useContext } from 'react';
import { Inbox, Search, Users, BarChart3, Settings, LogOut, ExternalLink, AlertTriangle, Menu } from 'lucide-react';
import { supabase } from './lib/supabase';
import { api, CRM_URL } from './lib/api';
import { Spinner, Toasts, BrandDot } from './components/ui';
import Login from './pages/Login';
import Today from './pages/Today';
import SearchPage from './pages/SearchPage';
import Leads from './pages/Leads';
import Stats from './pages/Stats';
import Brands from './pages/Brands';
import LeadDrawer from './components/LeadDrawer';

const Ctx = createContext(null);
export const useEngine = () => useContext(Ctx);

const NAV = [
  { id: 'today', label: 'Hoy', icon: Inbox },
  { id: 'search', label: 'Buscar', icon: Search },
  { id: 'leads', label: 'Leads', icon: Users },
  { id: 'stats', label: 'Métricas', icon: BarChart3 },
  { id: 'brands', label: 'Marcas y ajustes', icon: Settings },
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
  const [view, setView] = useState(() => localStorage.getItem('motor:view') || 'today');
  const [brand, setBrand] = useState(() => localStorage.getItem('motor:brand') || '');
  const [openLead, setOpenLead] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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

  const Page = { today: Today, search: SearchPage, leads: Leads, stats: Stats, brands: Brands }[view] || Today;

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
          <nav className="p-3 flex-1 space-y-1">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => { setView(n.id); setMenuOpen(false); }} className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${view === n.id ? 'bg-brand-panel2 text-brand-white border border-brand-border' : 'text-brand-muted hover:text-brand-white'}`}>
                <n.icon className="w-4 h-4" />{n.label}
              </button>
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
            <div className="flex gap-1 overflow-x-auto">
              <button onClick={() => setBrand('')} className={`tab ${!brand ? 'tab-active' : ''}`}>Todas</button>
              {config.brands.map((b) => (
                <button key={b.id} onClick={() => setBrand(b.id)} className={`tab flex items-center gap-2 ${brand === b.id ? 'tab-active' : ''}`}>
                  <BrandDot brand={b} />{b.name}
                </button>
              ))}
            </div>
          </header>

          {migrationMissing && (
            <div className="mx-4 md:mx-8 mt-4 card border-amber-500/50 p-4 flex gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm">
                <b>Falta un paso de instalación:</b> corre <code className="font-mono text-brand-ice">migrations/083_motor_prospeccion.sql</code> (repo bit-crm-backend) en el SQL Editor del Supabase del CRM. Sin eso el motor no puede guardar leads.
              </div>
            </div>
          )}

          <div className="px-4 md:px-8 py-6 max-w-[1400px]">
            <Page key={`${view}-${refreshKey}`} />
          </div>
        </main>
      </div>
      <LeadDrawer leadId={openLead} onClose={() => setOpenLead(null)} />
      <Toasts toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </Ctx.Provider>
  );
}
