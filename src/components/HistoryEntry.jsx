import { useState } from 'react';
import { StickyNote, Phone, Video, Mail, RefreshCcw, FileText, ArrowRight, MessageCircle, ChevronDown, ListChecks } from 'lucide-react';

const TYPES = {
  nota: { label: 'Nota', icon: StickyNote, tone: 'text-yellow-300 bg-yellow-400/10 border-yellow-400/25' },
  reunion: { label: 'Reunión', icon: Video, tone: 'text-violet-300 bg-violet-400/10 border-violet-400/25' },
  llamada: { label: 'Llamada', icon: Phone, tone: 'text-green-300 bg-green-400/10 border-green-400/25' },
  email: { label: 'Email', icon: Mail, tone: 'text-blue-300 bg-blue-400/10 border-blue-400/25' },
  followup: { label: 'Follow up', icon: RefreshCcw, tone: 'text-cyan-300 bg-cyan-400/10 border-cyan-400/25' },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle, tone: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/25' },
  tarea: { label: 'Tarea', icon: FileText, tone: 'text-orange-300 bg-orange-400/10 border-orange-400/25' },
  cambio: { label: 'Cambio de etapa', icon: ArrowRight, tone: 'text-brand-ice bg-white/[0.05] border-white/10' },
};

const initialsOf = (name) => (name ? name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase() : '·');

// Separa un resumen largo en: texto principal + secciones tipo «Próximos pasos: …».
const SECTION_RE = /\b(Próximos pasos|Proximos pasos|Pasos a seguir|Acuerdos|Pendientes|Compromisos)\s*:\s*/i;
export function parseSummary(text) {
  const raw = String(text || '').trim();
  const m = raw.match(SECTION_RE);
  const main = m ? raw.slice(0, m.index).trim() : raw;
  const rest = m ? raw.slice(m.index + m[0].length).trim() : '';
  const sentences = main.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).filter(Boolean);
  const paragraphs = [];
  for (let i = 0; i < sentences.length; i += 2) paragraphs.push(sentences.slice(i, i + 2).join(' '));
  let items = [];
  if (rest) {
    items = rest.split(/\s*;\s*/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean);
    if (items.length < 2) items = rest.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean);
  }
  return { paragraphs, title: m ? m[1] : '', items };
}

// Resalta montos ($100.000 COP/mes, US$ 50, etc.) para leer rápido las cifras.
function Rich({ text }) {
  const parts = String(text).split(/(\$\s?[\d][\d.,]*(?:\s?(?:COP|USD|MXN|DOP|EUR)(?:\/\w+)?)?(?:\/\w+)?)/g);
  return parts.map((p, i) => (i % 2 ? <b key={i} className="font-semibold text-brand-white whitespace-nowrap">{p}</b> : <span key={i}>{p}</span>));
}

const fmtDate = (d) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('es', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function HistoryEntry({ item, last }) {
  const [open, setOpen] = useState(false);
  const typeKey = item.kind === 'cambio' ? 'cambio' : (TYPES[item.activityType] ? item.activityType : 'nota');
  const T = TYPES[typeKey];
  const Icon = T.icon;
  const isChange = item.kind === 'cambio';
  const parsed = isChange ? null : parseSummary(item.label);
  const long = !isChange && String(item.label || '').length > 320;

  return (
    <li className="relative flex gap-3">
      {!last && <span className="absolute left-[15px] top-9 bottom-[-14px] w-px bg-brand-border" aria-hidden />}
      <div className={`w-8 h-8 rounded-full border flex items-center justify-center flex-shrink-0 text-[11px] font-semibold ${isChange ? 'bg-white/[0.05] border-white/10 text-brand-muted' : 'bg-brand-violet/20 border-brand-violet/30 text-brand-ice'}`} title={item.actor || ''}>
        {isChange ? <ArrowRight size={14} /> : initialsOf(item.actor)}
      </div>

      <div className="flex-1 min-w-0 pb-5">
        <div className="flex items-center gap-2 flex-wrap">
          {item.actor && <span className="text-sm font-medium text-brand-white">{item.actor}</span>}
          <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border ${T.tone}`}><Icon size={11} />{T.label}</span>
          <span className="text-xs text-brand-muted ml-auto whitespace-nowrap" title={new Date(item.date).toLocaleString()}>{fmtDate(item.date)}</span>
        </div>

        {!isChange && item.context && <div className="text-xs text-brand-muted mt-1">En el trato <span className="text-brand-ice">{item.context}</span></div>}

        {isChange ? (
          <div className="flex items-center gap-2 mt-2 text-xs flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-brand-border text-brand-muted">{item.from}</span>
            <ArrowRight size={13} className="text-brand-muted" />
            <span className="px-2.5 py-1 rounded-lg bg-brand-violet/15 border border-brand-violet/30 text-brand-ice">{item.to}</span>
          </div>
        ) : (
          <div className="mt-2 rounded-xl bg-white/[0.03] border border-brand-border px-4 py-3">
            <div className={`relative space-y-2.5 text-sm leading-relaxed text-brand-white/90 ${long && !open ? 'max-h-32 overflow-hidden' : ''}`}>
              {parsed.paragraphs.map((p, i) => <p key={i}><Rich text={p} /></p>)}
              {parsed.items.length > 0 && (
                <div className="pt-2.5 border-t border-brand-border">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-brand-ice mb-1.5"><ListChecks size={13} />{parsed.title}</div>
                  <ul className="space-y-1.5">
                    {parsed.items.map((it, i) => (
                      <li key={i} className="flex gap-2 text-brand-white/85"><span className="mt-2 w-1 h-1 rounded-full bg-brand-violet flex-shrink-0" /><span><Rich text={it} /></span></li>
                    ))}
                  </ul>
                </div>
              )}
              {long && !open && <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#14121f] to-transparent pointer-events-none" />}
            </div>
            {long && (
              <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-2 flex items-center gap-1 text-xs text-brand-ice hover:text-brand-white transition">
                {open ? 'Ver menos' : 'Ver todo'} <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
