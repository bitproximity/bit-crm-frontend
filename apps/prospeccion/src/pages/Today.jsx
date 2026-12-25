import { useEffect, useMemo, useState } from 'react';
import { Inbox, Search, Zap, Clock, MailCheck } from 'lucide-react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, Empty, Avatar, ChannelIcon, CHANNEL_META, BrandDot, Score, leadName, relDay } from '../components/ui';

export default function Today() {
  const { brand, brandById, handleError, openLead, setView, config, toast } = useEngine();
  const [checking, setChecking] = useState(false);
  const [reload, setReload] = useState(0);
  const checkReplies = async (silent) => {
    setChecking(true);
    try {
      const r = await api.checkReplies();
      if (r.replies || r.bounces) { toast(`${r.replies} respuesta${r.replies === 1 ? '' : 's'} nueva${r.replies === 1 ? '' : 's'}${r.toCrm ? ` · ${r.toCrm} pasada${r.toCrm === 1 ? '' : 's'} al CRM` : ''}${r.bounces ? ` · ${r.bounces} rebote${r.bounces === 1 ? '' : 's'}` : ''}`); setReload((x) => x + 1); }
      else if (!silent) toast(`Sin respuestas nuevas (${r.checked} hilos revisados)`);
    } catch (e) { if (!silent) handleError(e); } finally { setChecking(false); }
  };
  useEffect(() => { checkReplies(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [items, setItems] = useState(null);
  const [mine, setMine] = useState(false);
  const [channel, setChannel] = useState('');

  useEffect(() => {
    api.today({ brand, owner: mine ? 'me' : '' }).then((r) => setItems(r.items)).catch((e) => { handleError(e); setItems([]); });
  }, [brand, mine, handleError, reload]);

  const counts = useMemo(() => (items || []).reduce((a, i) => ({ ...a, [i.due_channel]: (a[i.due_channel] || 0) + 1 }), {}), [items]);
  const list = (items || []).filter((i) => !channel || i.due_channel === channel);

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-sora text-[26px] leading-tight font-semibold">Hoy</h1>
          <p className="text-sm text-brand-muted mt-1">Toques que tocan hoy según la cadencia de cada marca, ordenados por encaje.</p>
        </div>
        <div className="flex items-center gap-3">
        <button className="btn-secondary" disabled={checking} onClick={() => checkReplies(false)} title="Busca en Gmail respuestas y rebotes de tus emails en frío (también corre solo cada 15 min)">{checking ? <Spinner /> : <MailCheck className="w-4 h-4" />}Revisar respuestas</button>
        <label className="flex items-center gap-2 text-sm text-brand-muted cursor-pointer select-none">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="accent-[#8500FF]" />Solo mis leads
        </label>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <button onClick={() => setChannel('')} className={`card p-4 text-left ${!channel ? '!border-brand-violet' : ''}`}>
          <div className="text-[11px] font-mono uppercase text-brand-muted flex items-center gap-1.5"><Zap className="w-3.5 h-3.5" />Pendientes</div>
          <div className="font-sora text-3xl font-semibold mt-1">{items ? items.length : '—'}</div>
        </button>
        {['email', 'whatsapp', 'linkedin', 'llamada'].map((c) => (
          <button key={c} onClick={() => setChannel(channel === c ? '' : c)} className={`card p-4 text-left ${channel === c ? '!border-brand-violet' : ''}`}>
            <div className="text-[11px] font-mono uppercase text-brand-muted flex items-center gap-1.5"><ChannelIcon channel={c} className="w-3.5 h-3.5" />{CHANNEL_META[c].label}</div>
            <div className="font-sora text-3xl font-semibold mt-1">{counts[c] || 0}</div>
          </button>
        ))}
      </div>

      {!items ? <div className="flex justify-center py-16"><Spinner className="w-6 h-6 text-brand-violet" /></div> : list.length === 0 ? (
        <Empty icon={Inbox} title="Bandeja al día" text={items.length ? 'No hay toques de este canal hoy.' : 'No hay toques pendientes. Busca prospectos nuevos para llenar la cadencia.'}
          action={<button className="btn-primary" onClick={() => setView('search')}><Search className="w-4 h-4" />Buscar prospectos</button>} />
      ) : (
        <div className="card divide-y divide-brand-border overflow-hidden">
          {list.map((l) => {
            const b = brandById[l.brand];
            return (
              <button key={l.id} onClick={() => openLead(l.id)} className="w-full flex items-center gap-4 px-4 py-3 text-left hover:bg-brand-panel2/70 transition-colors">
                <Avatar lead={l} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 font-semibold truncate">{leadName(l)}{l.first_name && l.company_name && <span className="font-normal text-brand-muted truncate">· {l.company_name}</span>}</div>
                  <div className="text-xs text-brand-muted truncate mt-0.5">{l.due_goal}</div>
                </div>
                <span className="hidden md:inline-flex chip"><BrandDot brand={b} />{b?.name}</span>
                <span className="hidden sm:flex items-center gap-1.5 text-xs text-brand-muted w-28"><ChannelIcon channel={l.due_channel} />{CHANNEL_META[l.due_channel]?.label} · {l.step + 1}/{l.total_steps}</span>
                <span className="hidden lg:flex items-center gap-1 text-xs text-brand-muted w-24"><Clock className="w-3 h-3" />{relDay(l.next_touch_at)}</span>
                <Score value={l.score} />
              </button>
            );
          })}
        </div>
      )}
      {!config.gmail.length && <p className="text-xs text-amber-300">Para enviar emails desde el motor conecta tu Gmail en Bit CRM → Perfil (con permiso de envío).</p>}
    </div>
  );
}
