// Asistente de Bit CRM: botón flotante + panel de chat. Consulta datos, sugiere y prepara acciones;
// lo que cambia algo (crear tarea, mover un trato…) queda en una tarjeta y solo se ejecuta al pulsar «Confirmar».
import { useEffect, useRef, useState } from 'react';
import { Send, X, Trash2, Check, Loader2 } from 'lucide-react';
import { api, clearApiCache } from '../../lib/api';
import BitDrop from './BitDrop';
import MiniMarkdown from './MiniMarkdown';

export const ASSISTANT_ROLES = ['admin', 'operaciones', 'outbound'];
const STORE = 'bit-assistant-chat';

const FIELD_LABELS = {
  title: 'Título', value: 'Valor', currency: 'Moneda', pipeline_name: 'Embudo', stage_name: 'Etapa', deal_id: 'Trato', task_id: 'Tarea',
  company_name: 'Empresa', contact_name: 'Contacto', contact_email: 'Email', contact_phone: 'Teléfono', first_name: 'Nombre', last_name: 'Apellido',
  email: 'Email', phone: 'Teléfono', company: 'Empresa', due_date: 'Fecha límite', priority: 'Prioridad', status: 'Estado', project_id: 'Proyecto',
  assign_to_me: 'Asignar a mí', notes: 'Notas', name: 'Nombre',
};
const fieldLabel = (k) => FIELD_LABELS[k] || (k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' '));
const fieldValue = (v) => {
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  const s = String(v);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(s) ? `…${s.slice(-6)}` : s;
};

function suggestionsFor(role) {
  const base = ['¿Qué tareas tengo pendientes o vencidas?', 'Resúmeme cómo va el pipeline abierto', '¿Qué tratos conviene mover esta semana?'];
  return role === 'admin' ? [...base, '¿Cuánto hemos cobrado y qué producto vende más?'] : base;
}

function load() {
  try { const v = JSON.parse(sessionStorage.getItem(STORE) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

function PendingCard({ p, onConfirm, onDismiss }) {
  const entries = Object.entries(p.args || {}).filter(([, v]) => v !== '' && v != null);
  return (
    <div className="mt-2 rounded-xl border border-brand-violet/40 bg-brand-violet/10 p-3">
      <div className="text-xs font-medium text-brand-ice mb-1.5">Acción lista para confirmar</div>
      <div className="font-headline text-sm mb-1.5">{p.label}</div>
      {entries.length > 0 && (
        <dl className="text-xs space-y-0.5 mb-2.5">
          {entries.map(([k, v]) => (
            <div key={k} className="flex gap-2"><dt className="text-brand-muted w-24 flex-shrink-0">{fieldLabel(k)}</dt><dd className="min-w-0 break-words">{fieldValue(v)}</dd></div>
          ))}
        </dl>
      )}
      {p.status === 'done' && <div className="flex items-center gap-1.5 text-xs text-emerald-300"><Check size={14} /> {p.message || 'Hecho'}</div>}
      {p.status === 'dismissed' && <div className="text-xs text-brand-muted">Descartada</div>}
      {p.status === 'error' && <div className="text-xs text-red-300 mb-2">{p.message}</div>}
      {(!p.status || p.status === 'error' || p.status === 'running') && (
        <div className="flex gap-2">
          <button disabled={p.status === 'running'} onClick={onConfirm} className="btn-glow bg-gradient-to-r from-brand-violet to-brand-magenta text-white px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-60 flex items-center gap-1.5">
            {p.status === 'running' ? <><Loader2 size={13} className="animate-spin" /> Ejecutando…</> : 'Confirmar'}
          </button>
          <button disabled={p.status === 'running'} onClick={onDismiss} className="px-3 py-1.5 rounded-lg text-xs text-brand-muted hover:text-brand-white hover:bg-white/5">Descartar</button>
        </div>
      )}
    </div>
  );
}

export default function AssistantWidget({ role, name }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState(load);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { try { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-40))); } catch { /* sin almacenamiento */ } }, [msgs]);
  useEffect(() => { if (open) endRef.current?.scrollIntoView?.({ block: "end" }); }, [msgs, busy, open]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 50); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!ASSISTANT_ROLES.includes(role)) return null;

  const send = async (raw) => {
    const content = (raw ?? text).trim();
    if (!content || busy) return;
    const next = [...msgs, { role: 'user', content }];
    setMsgs(next); setText(''); setBusy(true);
    try {
      const history = next.map((m) => ({ role: m.role, content: m.content || '(acción preparada)' }));
      const out = await api.post('/api/assistant/chat', { messages: history });
      setMsgs([...next, { role: 'assistant', content: out.reply || '', pending: (out.pending || []).map((p) => ({ ...p })) }]);
    } catch (err) {
      setMsgs([...next, { role: 'assistant', content: err.message || 'No pude responder ahora. Intenta de nuevo.', error: true }]);
    } finally { setBusy(false); }
  };

  const patchPending = (mi, token, patch) => setMsgs((cur) => cur.map((m, i) => (i !== mi ? m : { ...m, pending: m.pending.map((p) => (p.token === token ? { ...p, ...patch } : p)) })));
  const confirm = async (mi, p) => {
    patchPending(mi, p.token, { status: 'running' });
    try {
      const out = await api.post('/api/assistant/confirm', { token: p.token });
      clearApiCache();
      patchPending(mi, p.token, { status: 'done', message: 'Hecho. Ya está en el CRM.', result: out?.result || null });
    } catch (err) {
      patchPending(mi, p.token, { status: 'error', message: err.message || 'No se pudo ejecutar.' });
    }
  };

  return (
    <>
      {open && (
        <section aria-label="Bit" className="fixed z-[60] bottom-28 right-4 md:right-6 w-[420px] max-w-[calc(100vw-2rem)] h-[620px] max-h-[calc(100vh-9rem)] flex flex-col rounded-2xl border border-brand-border bg-brand-panel shadow-2xl shadow-black/50 overflow-hidden">
          <header className="flex items-center gap-3 px-4 py-3 border-b border-brand-border flex-shrink-0">
            <BitDrop size={36} animated />
            <div className="min-w-0 flex-1">
              <div className="font-headline text-sm">Bit</div>
              <div className="text-xs text-brand-muted truncate">Tu asistente en el CRM</div>
            </div>
            {msgs.length > 0 && (
              <button onClick={() => setMsgs([])} title="Nueva conversación" aria-label="Nueva conversación" className="text-brand-muted hover:text-brand-white p-1.5 rounded-lg hover:bg-white/5"><Trash2 size={15} /></button>
            )}
            <button onClick={() => setOpen(false)} title="Cerrar" aria-label="Cerrar Bit" className="text-brand-muted hover:text-brand-white p-1.5 rounded-lg hover:bg-white/5"><X size={17} /></button>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {msgs.length === 0 && (
              <div className="pt-2">
                <div className="flex justify-center mb-3"><BitDrop size={72} animated /></div>
                <p className="text-center font-headline text-base mb-1">Hola{name ? `, ${name.split(' ')[0]}` : ''}, soy Bit</p>
                <p className="text-center text-sm text-brand-muted mb-5">Pregúntame por tus tratos, tareas y métricas, o pídeme que deje algo listo. Antes de cambiar algo en el CRM, te pido confirmación.</p>
                <div className="space-y-2">
                  {suggestionsFor(role).map((s) => (
                    <button key={s} onClick={() => send(s)} className="w-full text-left text-sm px-3.5 py-2.5 rounded-xl border border-brand-border hover:border-brand-violet/60 hover:bg-white/[0.03] transition-colors">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              m.role === 'user' ? (
                <div key={i} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm font-manrope bg-gradient-to-r from-brand-violet to-brand-magenta text-white whitespace-pre-wrap break-words">{m.content}</div></div>
              ) : (
                <div key={i} className="flex gap-2.5">
                  <div className="flex-shrink-0 mt-0.5"><BitDrop size={24} /></div>
                  <div className="min-w-0 flex-1">
                    {m.content && (m.error ? <p className="text-sm text-red-300">{m.content}</p> : <MiniMarkdown text={m.content} />)}
                    {(m.pending || []).map((p) => (
                      <PendingCard key={p.token} p={p} onConfirm={() => confirm(i, p)} onDismiss={() => patchPending(i, p.token, { status: 'dismissed' })} />
                    ))}
                  </div>
                </div>
              )
            ))}
            {busy && (
              <div className="flex gap-2.5 items-center" aria-live="polite">
                <BitDrop size={26} animated thinking />
                <span className="flex gap-1" aria-label="Pensando"><i className="w-1.5 h-1.5 rounded-full bg-brand-muted animate-bounce" /><i className="w-1.5 h-1.5 rounded-full bg-brand-muted animate-bounce [animation-delay:120ms]" /><i className="w-1.5 h-1.5 rounded-full bg-brand-muted animate-bounce [animation-delay:240ms]" /></span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 p-3 border-t border-brand-border flex-shrink-0">
            <textarea
              ref={inputRef} value={text} rows={1} maxLength={4000} placeholder="Escribe tu pregunta o lo que necesitas…"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              className="flex-1 resize-none max-h-32 rounded-xl bg-brand-bg border border-brand-border px-3 py-2 text-sm font-manrope outline-none focus:border-brand-violet placeholder:text-brand-muted"
            />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Enviar" className="btn-glow bg-gradient-to-r from-brand-violet to-brand-magenta text-white w-10 h-10 rounded-xl flex items-center justify-center disabled:opacity-50 flex-shrink-0"><Send size={16} /></button>
          </form>
        </section>
      )}

      <button
        onClick={() => setOpen((o) => !o)} aria-label={open ? 'Cerrar Bit' : 'Abrir Bit'} title="Bit"
        style={{ borderRadius: '9999px', background: open ? undefined : 'transparent', border: open ? undefined : 'none', boxShadow: open ? undefined : 'none' }}
        className={`bit-fab fixed z-[60] bottom-5 right-4 md:right-6 w-[76px] h-[76px] flex items-center justify-center ${open ? 'bg-brand-panel border border-brand-border' : 'bit-fab-idle'}`}
      >
        {open ? <X size={26} /> : <BitDrop size={66} animated glow />}
      </button>
    </>
  );
}
