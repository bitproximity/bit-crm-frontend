import { useEffect, useState } from 'react';
import { Sparkles, Send, Copy, ExternalLink, Check, MessageCircle, Linkedin, Phone } from 'lucide-react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, CHANNEL_META, ChannelIcon } from './ui';

const TONES = ['consultivo, seguro y cálido', 'muy directo y breve', 'cercano y casual', 'formal y corporativo'];

export default function Composer({ lead, defaultChannel, onDone }) {
  const { config, brandById, toast, handleError } = useEngine();
  const brand = brandById[lead.brand];
  const [channel, setChannel] = useState(defaultChannel || 'email');
  const [draft, setDraft] = useState({ subject: '', body: '' });
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tone, setTone] = useState(TONES[0]);
  const [language, setLanguage] = useState('es');
  const [instructions, setInstructions] = useState('');
  const [from, setFrom] = useState(config.gmail[0]?.email || '');
  const [to, setTo] = useState(lead.email || '');
  const [copied, setCopied] = useState(false);

  useEffect(() => { setChannel(defaultChannel || 'email'); setDraft({ subject: '', body: '' }); setMeta(null); setTo(lead.email || ''); }, [lead.id, defaultChannel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Remitente sugerido: la cuenta que coincide con el email de la marca
    const match = config.gmail.find((g) => g.email.toLowerCase() === String(brand?.sender?.email || '').toLowerCase());
    if (match) setFrom(match.email);
  }, [brand, config.gmail]);

  const generate = async () => {
    setLoading(true);
    try {
      const r = await api.generate(lead.id, { channel, tone, language, instructions });
      setDraft({ subject: r.subject || '', body: r.body || '' });
      setMeta(r);
      if (!r.ai) toast(`Plantilla de respaldo (${r.reason || 'IA no disponible'})`, 'error');
    } catch (e) { handleError(e); } finally { setLoading(false); }
  };

  const digits = String(lead.phone || '').replace(/[^\d]/g, '');
  const waUrl = digits.length >= 8 ? `https://wa.me/${digits}?text=${encodeURIComponent(draft.body)}` : null;
  const liUrl = meta?.links?.linkedin || lead.linkedin_url || `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent([lead.first_name, lead.company_name].filter(Boolean).join(' '))}`;
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;

  const copy = async () => {
    await navigator.clipboard.writeText(channel === 'email' ? `${draft.subject}\n\n${draft.body}` : draft.body);
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };

  const markSent = async () => {
    setBusy(true);
    try {
      const r = await api.touch(lead.id, { channel, subject: draft.subject, body: draft.body });
      toast(`${CHANNEL_META[channel].label} registrado · siguiente paso programado`);
      setDraft({ subject: '', body: '' }); setMeta(null);
      onDone?.(r.lead);
    } catch (e) { handleError(e); } finally { setBusy(false); }
  };

  const sendEmail = async () => {
    if (!window.confirm(`¿Enviar este email a ${to} desde ${from}?`)) return;
    setBusy(true);
    try {
      const r = await api.sendEmail(lead.id, { subject: draft.subject, body: draft.body, from, to });
      toast(`Email enviado desde ${r.sent.from}`);
      setDraft({ subject: '', body: '' }); setMeta(null);
      onDone?.(r.lead);
    } catch (e) { handleError(e); } finally { setBusy(false); }
  };

  const hasDraft = draft.body.trim().length > 0;

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-1 mb-4">
        {['email', 'whatsapp', 'linkedin', 'llamada'].map((c) => (
          <button key={c} onClick={() => { setChannel(c); setMeta(null); }} className={`tab flex items-center gap-1.5 ${channel === c ? 'tab-active' : ''}`}>
            <ChannelIcon channel={c} className="w-3.5 h-3.5" />{CHANNEL_META[c].label}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-3 gap-3 mb-3">
        <div><label className="label">Tono</label><select className="input" value={tone} onChange={(e) => setTone(e.target.value)}>{TONES.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label className="label">Idioma</label><select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}><option value="es">Español</option><option value="en">Inglés</option><option value="pt">Portugués</option></select></div>
        <div className="flex items-end"><button className="btn-primary w-full" onClick={generate} disabled={loading}>{loading ? <Spinner /> : <Sparkles className="w-4 h-4" />}{hasDraft ? 'Regenerar' : 'Generar con IA'}</button></div>
      </div>
      <input className="input mb-3" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Indicación extra (opcional): «menciona que abrieron sucursal nueva», «enfócate en las cuñas»…" />

      {channel === 'email' && (
        <div className="grid sm:grid-cols-2 gap-3 mb-3">
          <div><label className="label">Desde</label>
            {config.gmail.length
              ? <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{config.gmail.map((g) => <option key={g.email}>{g.email}</option>)}</select>
              : <div className="text-xs text-amber-300 py-2">Sin Gmail conectado: conéctalo en Bit CRM → Perfil.</div>}
          </div>
          <div><label className="label">Para</label><input className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="email del prospecto" /></div>
          <div className="sm:col-span-2"><label className="label">Asunto</label><input className="input" value={draft.subject} onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))} /></div>
        </div>
      )}

      <label className="label">Mensaje {channel === 'linkedin' && <span className="normal-case">({draft.body.length}/300)</span>}</label>
      <textarea className="input min-h-[180px] leading-relaxed" value={draft.body} onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))} placeholder={loading ? 'Escribiendo…' : 'Genera con IA o escribe tu mensaje.'} />
      {meta?.ai && <div className="text-[11px] font-mono text-brand-muted mt-1">redactado con {meta.model} · revisa antes de enviar</div>}

      <div className="flex flex-wrap gap-2 mt-4">
        {channel === 'email' && <>
          <button className="btn-primary" onClick={sendEmail} disabled={!hasDraft || !to || !from || !draft.subject || busy}>{busy ? <Spinner /> : <Send className="w-4 h-4" />}Enviar por Gmail</button>
          <a className={`btn-secondary ${!hasDraft ? 'pointer-events-none opacity-50' : ''}`} href={gmailUrl} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4" />Abrir en Gmail</a>
        </>}
        {channel === 'whatsapp' && (waUrl
          ? <a className={`btn-primary ${!hasDraft ? 'pointer-events-none opacity-50' : ''}`} href={waUrl} target="_blank" rel="noreferrer"><MessageCircle className="w-4 h-4" />Abrir WhatsApp</a>
          : <span className="text-xs text-amber-300 py-2">Este lead no tiene teléfono: agrégalo en la ficha.</span>)}
        {channel === 'linkedin' && <a className="btn-secondary" href={liUrl} target="_blank" rel="noreferrer"><Linkedin className="w-4 h-4" />{lead.linkedin_url ? 'Abrir perfil' : 'Buscar en LinkedIn'}</a>}
        {channel === 'llamada' && lead.phone && <a className="btn-secondary" href={`tel:${lead.phone}`}><Phone className="w-4 h-4" />Llamar {lead.phone}</a>}
        <button className="btn-secondary" onClick={copy} disabled={!hasDraft}>{copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}Copiar</button>
        {channel !== 'email' && <button className="btn-secondary ml-auto" onClick={markSent} disabled={busy}>{busy ? <Spinner /> : <Check className="w-4 h-4" />}Marcar como {channel === 'llamada' ? 'hecha' : 'enviado'}</button>}
        {channel === 'email' && <button className="btn-ghost ml-auto" onClick={markSent} disabled={!hasDraft || busy} title="Si lo enviaste por fuera (Gmail, Apollo…)">Ya lo envié por fuera</button>}
      </div>
    </div>
  );
}
