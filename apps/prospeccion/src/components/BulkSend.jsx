import { useEffect, useState } from 'react';
import { X, Send, Sparkles, CheckSquare, Square, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, Avatar, BrandDot, leadName } from './ui';

// Envío en lote del email que toca a cada lead: la IA redacta, tú revisas y apruebas uno por uno,
// y solo salen los aprobados (desde tu Gmail conectado).
export default function BulkSend({ leads, onClose, onDone }) {
  const { config, brandById, toast, handleError } = useEngine();
  const withEmail = leads.filter((l) => l.email);
  const skipped = leads.length - withEmail.length;
  const [items, setItems] = useState(() => withEmail.map((l) => ({ lead: l, status: 'pending', subject: '', body: '', approved: false, error: '' })));
  const [from, setFrom] = useState(config.gmail[0]?.email || '');
  const [sending, setSending] = useState(false);

  const patch = (id, p) => setItems((list) => list.map((it) => (it.lead.id === id ? { ...it, ...p } : it)));

  const draft = async (lead) => {
    patch(lead.id, { status: 'drafting', error: '' });
    try {
      const r = await api.generate(lead.id, { channel: 'email' });
      patch(lead.id, { status: 'ready', subject: r.subject || '', body: r.body || '', ai: r.ai });
    } catch (e) { patch(lead.id, { status: 'error', error: e.message }); }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const queue = [...withEmail];
      const worker = async () => { while (alive && queue.length) await draft(queue.shift()); };
      await Promise.all([worker(), worker(), worker()]);
    })();
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = items.filter((i) => i.status === 'ready');
  const approved = ready.filter((i) => i.approved && i.subject.trim() && i.body.trim());
  const sent = items.filter((i) => i.status === 'sent').length;

  const sendApproved = async () => {
    setSending(true);
    let ok = 0;
    for (const it of approved) {
      patch(it.lead.id, { status: 'sending' });
      try {
        await api.sendEmail(it.lead.id, { subject: it.subject, body: it.body, from });
        patch(it.lead.id, { status: 'sent' }); ok++;
      } catch (e) {
        patch(it.lead.id, { status: 'ready', approved: false, error: e.message });
        if (e.status === 412) { handleError(e); break; } // Gmail sin permiso: no seguir
      }
    }
    setSending(false);
    if (ok) { toast(`${ok} email${ok === 1 ? '' : 's'} enviado${ok === 1 ? '' : 's'} desde ${from}`); onDone?.(); }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={() => !sending && onClose()} />
      <div className="relative card w-full max-w-4xl max-h-[92vh] flex flex-col fade-in">
        <div className="flex items-start gap-3 p-5 border-b border-brand-border">
          <div className="flex-1">
            <h2 className="font-sora text-lg font-semibold">Enviar emails en lote</h2>
            <p className="text-xs text-brand-muted mt-1">La IA redacta el email que toca a cada lead. Revisa, edita y aprueba uno por uno: solo salen los aprobados.
              {skipped > 0 && <span className="text-amber-300"> {skipped} sin email quedaron fuera.</span>}</p>
          </div>
          <button className="btn-ghost p-1.5" disabled={sending} onClick={onClose}><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {!config.gmail.length && <div className="card p-3 border-amber-500/50 text-sm flex gap-2"><AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />Conecta tu Gmail en Bit CRM → Perfil para poder enviar.</div>}
          {items.length === 0 && <p className="text-sm text-brand-muted">Ninguno de los seleccionados tiene email. Revela sus datos primero.</p>}
          {items.map((it) => {
            const b = brandById[it.lead.brand];
            return (
              <div key={it.lead.id} className={`rounded-xl border p-4 ${it.approved ? 'border-brand-violet/70 bg-brand-violet/5' : 'border-brand-border'} ${it.status === 'sent' ? 'opacity-60' : ''}`}>
                <div className="flex items-center gap-3">
                  <Avatar lead={it.lead} size={30} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{leadName(it.lead)} <span className="font-normal text-brand-muted">· {it.lead.company_name}</span></div>
                    <div className="text-xs text-brand-muted flex items-center gap-1.5"><BrandDot brand={b} size={6} />{b?.name} · {it.lead.email} · paso {it.lead.step + 1}</div>
                  </div>
                  {it.status === 'drafting' && <span className="text-xs text-brand-muted flex items-center gap-1.5"><Spinner className="w-3.5 h-3.5" />redactando…</span>}
                  {it.status === 'sending' && <span className="text-xs text-brand-muted flex items-center gap-1.5"><Spinner className="w-3.5 h-3.5" />enviando…</span>}
                  {it.status === 'sent' && <span className="chip !text-emerald-300 !border-emerald-500/40"><Check className="w-3 h-3" />enviado</span>}
                  {it.status === 'ready' && (
                    <button className={`btn-secondary !py-1 text-xs ${it.approved ? '!border-brand-violet !text-brand-white' : ''}`} onClick={() => patch(it.lead.id, { approved: !it.approved })}>
                      {it.approved ? <CheckSquare className="w-3.5 h-3.5 text-brand-violet" /> : <Square className="w-3.5 h-3.5" />}Aprobado
                    </button>
                  )}
                  {(it.status === 'ready' || it.status === 'error') && !sending && (
                    <button className="btn-ghost !p-1.5" title="Redactar de nuevo" onClick={() => draft(it.lead)}><RefreshCw className="w-3.5 h-3.5" /></button>
                  )}
                </div>
                {it.error && <p className="text-xs text-red-400 mt-2">{it.error}</p>}
                {(it.status === 'ready' || it.status === 'sending' || it.status === 'sent') && (
                  <div className="mt-3 space-y-2">
                    <input className="input !py-1.5 text-sm font-semibold" value={it.subject} disabled={it.status !== 'ready'} onChange={(e) => patch(it.lead.id, { subject: e.target.value, approved: false })} placeholder="Asunto" />
                    <textarea className="input text-sm min-h-[130px]" value={it.body} disabled={it.status !== 'ready'} onChange={(e) => patch(it.lead.id, { body: e.target.value, approved: false })} />
                    {it.ai === false && <p className="text-[11px] text-amber-300">La IA no respondió: es una plantilla de respaldo, revísala bien.</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 p-4 border-t border-brand-border">
          <label className="text-xs text-brand-muted flex items-center gap-2">Desde
            <select className="input !w-auto !py-1.5" value={from} onChange={(e) => setFrom(e.target.value)}>
              {config.gmail.map((g) => <option key={g.email} value={g.email}>{g.email}</option>)}
            </select>
          </label>
          <button className="btn-ghost text-xs" disabled={!ready.length || sending} onClick={() => setItems((l) => l.map((i) => (i.status === 'ready' && i.subject.trim() && i.body.trim() ? { ...i, approved: true } : i)))}><Sparkles className="w-3.5 h-3.5" />Aprobar todos los listos</button>
          <span className="text-xs text-brand-muted">{approved.length} aprobados · {sent} enviados · {items.filter((i) => i.status === 'drafting' || i.status === 'pending').length} redactando</span>
          <button className="btn-primary ml-auto" disabled={!approved.length || sending || !from} onClick={sendApproved}>{sending ? <Spinner /> : <Send className="w-4 h-4" />}Enviar {approved.length || ''} aprobados</button>
        </div>
      </div>
    </div>
  );
}
