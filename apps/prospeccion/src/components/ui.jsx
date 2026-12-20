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

export function Score({ value }) {
  if (value == null) return null;
  const c = value >= 60 ? '#00D4A0' : value >= 35 ? '#F5B400' : '#8B87A3';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-mono" title="Encaje con la marca (datos de contacto, cargo e industria)">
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
