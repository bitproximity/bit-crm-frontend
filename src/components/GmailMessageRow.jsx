import { useState } from 'react';
import { ArrowUpRight, ArrowDownLeft, ChevronDown } from 'lucide-react';

function senderInitials(fromEmail) {
  if (!fromEmail) return '?';
  const namePart = fromEmail.split('<')[0].trim().replace(/"/g, '');
  const base = namePart || fromEmail.split('@')[0];
  const words = base.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

function senderName(fromEmail) {
  if (!fromEmail) return 'Desconocido';
  const namePart = fromEmail.split('<')[0].trim().replace(/"/g, '');
  return namePart || fromEmail.split('@')[0];
}

function relativeDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return date.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return date.toLocaleDateString('es', { weekday: 'long' });
  return date.toLocaleDateString('es', { day: 'numeric', month: 'short', year: diffDays > 300 ? 'numeric' : undefined });
}

// Colores estables por remitente (mismo email → mismo color siempre), para poder
// distinguir a simple vista quién escribió qué en una lista larga de correos.
const AVATAR_COLORS = [
  'from-blue-500 to-cyan-400', 'from-brand-violet to-brand-magenta', 'from-green-500 to-emerald-400',
  'from-orange-500 to-amber-400', 'from-pink-500 to-rose-400', 'from-indigo-500 to-blue-400',
];
function avatarColor(fromEmail) {
  if (!fromEmail) return AVATAR_COLORS[0];
  const hash = fromEmail.split('').reduce((h, c) => h + c.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

// «Enviado» si el remitente no es el contacto del trato (lo escribió alguien del equipo).
function isOutgoing(message, contactEmail) {
  if (!contactEmail || !message.from_email) return null;
  return !message.from_email.toLowerCase().includes(contactEmail.toLowerCase());
}

export default function GmailMessageRow({ message, index = 0, animate = true, contactEmail }) {
  const [expanded, setExpanded] = useState(false);
  const hasBody = !!(message.body_html || message.body_text);
  const outgoing = isOutgoing(message, contactEmail);
  const accent = outgoing === null ? 'bg-brand-border' : outgoing ? 'bg-gradient-to-b from-brand-violet to-brand-magenta' : 'bg-sky-400/70';

  return (
    <div
      className={`group relative bg-brand-panel/60 border border-brand-border rounded-2xl overflow-hidden transition-all duration-200 ${animate ? 'stagger-item' : ''} ${expanded ? 'border-brand-violet/40 shadow-lg shadow-brand-violet/5' : ''} ${hasBody ? 'hover:border-brand-violet/40 hover:bg-brand-panel cursor-pointer' : ''}`}
      style={animate ? { animationDelay: `${Math.min(index, 15) * 25}ms` } : undefined}
      onClick={() => hasBody && setExpanded((v) => !v)}
    >
      <span aria-hidden className={`absolute left-0 top-0 bottom-0 w-[3px] ${accent}`} />
      <div className="flex gap-3.5 pl-5 pr-4 py-4">
        <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${avatarColor(message.from_email)} flex items-center justify-center text-xs font-tech font-semibold flex-shrink-0 ring-2 ring-brand-bg`}>
          {senderInitials(message.from_email)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-manrope font-semibold text-brand-white truncate">{senderName(message.from_email)}</span>
              {outgoing !== null && (
                <span className={`inline-flex items-center gap-0.5 flex-shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${outgoing ? 'bg-brand-violet/15 text-violet-200' : 'bg-sky-400/10 text-sky-300'}`}>
                  {outgoing ? <ArrowUpRight size={10} /> : <ArrowDownLeft size={10} />}
                  {outgoing ? 'Enviado' : 'Recibido'}
                </span>
              )}
            </div>
            <span className="text-xs text-brand-muted font-tech flex-shrink-0 tabular-nums">{relativeDate(message.sent_at)}</span>
          </div>
          <div className="text-[15px] font-manrope font-medium text-brand-white mt-1 truncate">{message.subject || '(sin asunto)'}</div>
          {!expanded && message.snippet && <div className="text-[13px] leading-relaxed text-brand-muted line-clamp-2 mt-1 max-w-[70ch]">{message.snippet}</div>}
          {!hasBody && <div className="text-xs text-brand-muted/70 mt-1.5">El cuerpo no se descargó. Pulsa «Sincronizar» para traerlo.</div>}
        </div>
        {hasBody && (
          <ChevronDown size={16} className={`flex-shrink-0 self-center text-brand-muted transition-transform duration-200 ${expanded ? 'rotate-180 text-brand-ice' : 'opacity-0 group-hover:opacity-100'}`} />
        )}
      </div>

      {/* Cuerpo completo del correo. El HTML se renderiza en un iframe aislado
          (sandbox sin scripts) porque es contenido externo, no confiable. */}
      {expanded && hasBody && (
        <div className="border-t border-brand-border bg-brand-bg/40 p-3" onClick={(e) => e.stopPropagation()}>
          {message.body_html ? (
            <iframe
              title={`correo-${message.id || message.gmail_message_id}`}
              sandbox=""
              srcDoc={`<base target="_blank"><style>body{font-family:Manrope,sans-serif;color:#111;background:#fff;margin:0;padding:16px;word-break:break-word;}</style>${message.body_html}`}
              className="w-full bg-white rounded-xl"
              style={{ height: '420px', border: 'none' }}
            />
          ) : (
            <pre className="whitespace-pre-wrap text-[13px] leading-relaxed text-brand-white/90 p-2 max-h-96 overflow-y-auto font-manrope">{message.body_text}</pre>
          )}
        </div>
      )}
    </div>
  );
}
