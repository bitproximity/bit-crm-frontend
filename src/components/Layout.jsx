import { useState } from 'react';
import { NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { canAccessPath, firstAllowedPath, isAdmin } from '../lib/permissions';
import NotificationBell from './NotificationBell';
import AssistantWidget from './assistant/AssistantWidget';
import {
  LayoutDashboard, GitBranch, CheckSquare, Users, Building2,
  FolderKanban, Package, BarChart3, Settings as SettingsIcon, LogOut, Clock3, UserCircle,
  Boxes, FileText, Receipt, CircleDollarSign, Handshake, Menu, X, List, Copy, ClipboardList, Zap, PauseCircle,
} from 'lucide-react';

const nav = [
  { to: '/', label: 'Dashboard', end: true, icon: LayoutDashboard },
  { to: '/deals', label: 'Pipeline', icon: CircleDollarSign },
  { to: '/stale-deals', label: 'Tratos estáticos', icon: PauseCircle },
  { to: '/activities', label: 'Actividades', icon: Clock3 },
  { to: '/tasks', label: 'Tareas', icon: CheckSquare },
  { to: '/contacts', label: 'Contactos', icon: Users },
  // «Prospección» (/prospecting) oculta del menú el 21/12/2026: se usa prospeccion.bitproximity.com. La ruta sigue activa.
  { to: '/lists', label: 'Listas', icon: List },
  { to: '/companies', label: 'Empresas', icon: Building2 },
  { to: '/duplicates', label: 'Duplicados', icon: Copy },
  { to: '/automations', label: 'Automatizaciones', icon: Zap },
  { to: '/lead-forms', label: 'Formularios', icon: ClipboardList },
  { to: '/spaces', label: 'Espacios', icon: Boxes },
  { to: '/projects', label: 'Proyectos', icon: FolderKanban },
  { to: '/documents', label: 'Documentos', icon: FileText },
  { to: '/invoicing', label: 'Facturación', icon: Receipt },
  { to: '/b2b-meetings', label: 'Bit Prospect', icon: Handshake },
  { to: '/products', label: 'Productos', icon: Package },
  { to: '/metrics', label: 'Métricas', icon: BarChart3 },
];

const NAV_GROUPS = [
  { title: '', paths: ['/', '/deals', '/stale-deals', '/activities', '/tasks'] },
  { title: 'Clientes', paths: ['/contacts', '/companies', '/lists', '/duplicates'] },
  { title: 'Operación', paths: ['/lead-forms', '/automations', '/projects', '/spaces', '/documents', '/products'] },
  { title: 'Negocio', paths: ['/invoicing', '/b2b-meetings', '/metrics'] },
];

export default function Layout() {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const role = profile?.role;
  const [mobileOpen, setMobileOpen] = useState(false);

  // /automations no sigue la lista fija de roles — su visibilidad depende de un permiso
  // configurable desde Configuración (profile.permissions), no de a qué rol perteneces.
  const visibleNav = nav.filter((item) => {
    if (item.to === '/automations') return profile?.permissions?.automations?.can_view || false;
    return canAccessPath(role, item.to, profile?.blocked_pages);
  });

  // Si acaba de entrar y "/" no le corresponde, lo mandamos directo a su primera sección permitida.
  if (location.pathname === '/' && !canAccessPath(role, '/')) {
    return <Navigate to={firstAllowedPath(role)} replace />;
  }

  const hasAccess = location.pathname.startsWith('/automations')
    ? (profile?.permissions?.automations?.can_view || isAdmin(role))
    : canAccessPath(role, location.pathname, profile?.blocked_pages);

  const navLinkClass = ({ isActive }) =>
    `group flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-manrope transition-colors duration-150 ${
      isActive
        ? 'bg-white/[0.06] text-brand-white font-medium border border-transparent'
        : 'text-brand-muted hover:bg-brand-panel hover:text-brand-white'
    }`;

  const sidebarContent = (
    <>
      <div className="px-5 py-5 border-b border-brand-border flex items-center justify-between">
        <img src="/brand/logo.png" alt="Bit Proximity" className="h-6" />
        <div className="flex items-center gap-3">
          <NotificationBell />
          <button onClick={() => setMobileOpen(false)} className="md:hidden text-brand-muted hover:text-brand-white">
            <X size={20} />
          </button>
        </div>
      </div>
      <nav className="px-3 py-3 overflow-y-auto" aria-label="Principal">
        {NAV_GROUPS.map((g) => {
          const items = visibleNav.filter((i) => g.paths.includes(i.to));
          if (items.length === 0) return null;
          return (
            <div key={g.title || 'main'} className={g.title ? 'mt-4' : ''}>
              {g.title && <div className="px-3 pb-1.5 text-xs font-medium text-brand-muted/70">{g.title}</div>}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMobileOpen(false)} className={navLinkClass}>
                      <Icon size={16} strokeWidth={2} />
                      {item.label}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
        {/* rutas nuevas que no estén en ningún grupo siguen apareciendo */}
        {visibleNav.filter((i) => !NAV_GROUPS.some((g) => g.paths.includes(i.to))).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end} onClick={() => setMobileOpen(false)} className={navLinkClass}>
              <Icon size={16} strokeWidth={2} />{item.label}
            </NavLink>
          );
        })}
      </nav>
      <div className="mt-auto px-3 pb-3 space-y-0.5 flex-shrink-0">
        <NavLink to="/profile" onClick={() => setMobileOpen(false)} className={navLinkClass}>
          <UserCircle size={16} strokeWidth={2} />
          Mi Perfil
        </NavLink>
        {isAdmin(role) && (
          <NavLink to="/settings" onClick={() => setMobileOpen(false)} className={navLinkClass}>
            <SettingsIcon size={16} strokeWidth={2} />
            Configuración
          </NavLink>
        )}
      </div>
      <div className="px-5 py-4 border-t border-brand-border flex items-center gap-2.5 flex-shrink-0">
        <div className="w-8 h-8 rounded-full bg-gradient-to-r from-brand-violet to-brand-magenta flex items-center justify-center text-xs font-tech font-bold flex-shrink-0">
          {profile?.full_name?.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-brand-white font-manrope text-sm truncate">{profile?.full_name}</div>
          <div className="text-brand-muted text-xs capitalize truncate">{profile?.role}</div>
        </div>
        <button onClick={signOut} className="text-brand-muted hover:text-red-400 flex-shrink-0" title="Cerrar sesión">
          <LogOut size={15} />
        </button>
      </div>
    </>
  );

  return (
    <div className="h-screen flex bg-brand-bg text-brand-white overflow-hidden">
      {/* Sidebar fija en desktop (md+) */}
      <aside className="hidden md:flex w-60 flex-shrink-0 border-r border-brand-border flex-col overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Sidebar tipo drawer/overlay en pantallas chicas */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-brand-bg border-r border-brand-border flex flex-col h-full overflow-y-auto">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Barra superior solo visible en pantallas chicas, con botón de menú */}
        <div className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-brand-border flex-shrink-0">
          <button onClick={() => setMobileOpen(true)} className="text-brand-muted hover:text-brand-white">
            <Menu size={22} />
          </button>
          <img src="/brand/logo.png" alt="Bit Proximity" className="h-5" />
        </div>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="page-transition max-w-[1600px] mx-auto">
            {hasAccess ? (
              <Outlet />
            ) : (
              <div className="max-w-md mx-auto mt-20 text-center">
                <p className="font-headline text-lg mb-2">No tienes acceso a esta sección</p>
                <p className="text-brand-muted text-sm mb-4">
                  Tu rol ({role}) no incluye esta parte del CRM. Si crees que deberías tenerlo, pídele a un admin que ajuste tu rol en Configuración.
                </p>
                <NavLink to={firstAllowedPath(role)} className="text-brand-ice hover:underline text-sm">
                  Ir a mi panel
                </NavLink>
              </div>
            )}
          </div>
        </main>
      </div>
      <AssistantWidget role={role} name={profile?.full_name} />
    </div>
  );
}
