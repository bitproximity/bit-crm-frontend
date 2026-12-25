import { useEffect } from 'react';
import { X, Loader2, Mail, MessageCircle, Linkedin, Phone, StickyNote, MapPin, Search, Database } from 'lucide-react';

export const STATUS_META = {
  nuevo: { label: 'Nuevo', color: '#8B87A3' },
  en_secuencia: { label: 'En secuencia', color: '#00B4FF' },
  respondio: { label: 'Respondió', color: '#F5B400' },
  reunion: { label: 'Reunión', color: '#00D4A0' },
  ganado: { label: 'Ganado', color: '#22C55E' },
  descartado: { label: 'Descartado', color: '#5B5670' },
};

export const CHANNEL_META = {
  email: { label: 'Email', icon: Mail, color: '#D9F6FF' },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle, color: '#25D366' },
  linkedin: { label: 'LinkedIn', icon: Linkedin, color: '#0A66C2' },
  llamada: { label: 'Llamada', icon: Phone, color: '#F5B400' },
  nota: { label: 'Nota', icon: StickyNote, color: '#8B87A3' },
};

export const SOURCE_META = {
  places: { label: 'Google Maps', icon: MapPin, color: '#EA4335' },
  apollo: { label: 'Apollo', icon: Search, color: '#F5B400' },
  lusha: { label: 'Lusha', icon: Search, color: '#7B61FF' },
  crm: { label: 'Bit CRM', icon: Database, color: '#8500FF' },
  manual: { label: 'Manual', icon: StickyNote, color: '#8B87A3' },
};

export function Spinner({ className = 'w-4 h-4' }) {
  return <Loader2 className={`${className} animate-spin`} />;
}

export function StatusBadge({ status }) {
  const m = STATUS_META[status] || STATUS_META.nuevo;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold border" style={{ color: m.color, borderColor: `${m.color}55`, background: `${m.color}14` }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: m.color }} />{m.label}
    </span>
  );
}

export function ChannelIcon({ channel, className = 'w-4 h-4' }) {
  const m = CHANNEL_META[channel] || CHANNEL_META.nota;
  const I = m.icon;
  return <I className={className} style={{ color: m.color }} />;
}

export function SourceBadge({ source }) {
  const m = SOURCE_META[source] || SOURCE_META.manual;
  const I = m.icon;
  return <span className="chip"><I className="w-3 h-3" style={{ color: m.color }} />{m.label}</span>;
}

export function BrandDot({ brand, size = 8 }) {
  return <span className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: brand?.color || '#8500FF' }} />;
}

export function Score({ value, reasons }) {
  if (value == null) return null;
  const c = value >= 60 ? '#00D4A0' : value >= 35 ? '#F5B400' : '#8B87A3';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-mono" title={reasons?.length ? `Encaje ${value}/100\n• ${reasons.join('\n• ')}` : 'Encaje con la marca (cargo, seniority, industria y datos de contacto)'}>
      <span className="w-10 h-1.5 rounded-full bg-brand-border overflow-hidden"><span className="block h-full" style={{ width: `${value}%`, background: c }} /></span>
      <span style={{ color: c }}>{value}</span>
    </span>
  );
}

export function Avatar({ lead, size = 36 }) {
  const name = lead.first_name ? `${lead.first_name} ${lead.last_name || ''}` : lead.company_name || '?';
  const initials = name.split(/\s+/).filter((w) => w && !w.includes('*')).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span className="inline-flex items-center justify-center rounded-lg font-sora font-semibold shrink-0 text-white" style={{ width: size, height: size, fontSize: size * 0.36, background: `hsl(${h} 45% 28%)` }}>
      {initials || '?'}
    </span>
  );
}

export function leadName(l) {
  if (l.first_name) return [l.first_name, l.last_name].filter(Boolean).join(' ');
  return l.company_name || 'Sin nombre';
}

export function Drawer({ open, onClose, children, width = 'max-w-3xl' }) {
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className={`relative w-full ${width} h-full bg-brand-bg border-l border-brand-border overflow-y-auto fade-in`}>
        <button onClick={onClose} className="absolute top-4 right-4 btn-ghost p-2 z-10" aria-label="Cerrar"><X className="w-5 h-5" /></button>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon: I, title, text, action }) {
  return (
    <div className="card p-10 text-center">
      {I && <I className="w-8 h-8 mx-auto text-brand-muted mb-3" />}
      <h3 className="font-sora font-semibold text-lg">{title}</h3>
      {text && <p className="text-sm text-brand-muted mt-1 max-w-md mx-auto">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Toasts({ toasts, onDismiss }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div key={t.id} onClick={() => onDismiss(t.id)} className={`card px-4 py-3 text-sm shadow-xl cursor-pointer fade-in border-l-4 ${t.type === 'error' ? 'border-l-red-500' : 'border-l-emerald-400'}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return dt.toLocaleDateString('es', { day: '2-digit', month: 'short' }) + ' ' + dt.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}
export function relDay(d) {
  if (!d) return '—';
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return 'hoy';
  if (days === 1) return 'mañana';
  if (days === -1) return 'ayer';
  return days > 0 ? `en ${days} días` : `hace ${-days} días`;
}

export function Kpi({ label, value, hint, icon: I, accent = '#8500FF', onClick, active }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={`card p-4 text-left transition-colors ${onClick ? 'hover:border-brand-muted/50' : ''} ${active ? '!border-brand-violet' : ''}`}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono uppercase tracking-wider text-brand-muted">{label}</span>
        {I && <span className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${accent}1f` }}><I className="w-3.5 h-3.5" style={{ color: accent }} /></span>}
      </div>
      <div className="font-sora text-[28px] leading-none font-semibold mt-3">{value}</div>
      {hint && <div className="text-xs text-brand-muted mt-2">{hint}</div>}
    </Tag>
  );
}

export function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div className={`flex gap-1 border-b border-brand-border ${className}`}>
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={`relative px-3 py-2.5 text-sm font-medium transition-colors flex items-center gap-1.5 ${value === t.id ? 'text-brand-white' : 'text-brand-muted hover:text-brand-white'}`}>
          {t.icon && <t.icon className="w-4 h-4" />}{t.label}
          {t.count != null && <span className="text-[10px] font-mono px-1.5 rounded bg-brand-panel2 border border-brand-border">{t.count}</span>}
          {value === t.id && <span className="absolute left-2 right-2 -bottom-px h-0.5 rounded-full bg-brand-gradient" />}
        </button>
      ))}
    </div>
  );
}

export function Segmented({ options, value, onChange }) {
  return (
    <div className="inline-flex p-0.5 rounded-lg bg-brand-bg border border-brand-border">
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${value === o.id ? 'bg-brand-panel2 text-brand-white' : 'text-brand-muted hover:text-brand-white'}`}>
          {o.icon && <o.icon className="w-3.5 h-3.5" />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="font-sora text-[26px] leading-tight font-semibold">{title}</h1>
        {subtitle && <p className="text-sm text-brand-muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
