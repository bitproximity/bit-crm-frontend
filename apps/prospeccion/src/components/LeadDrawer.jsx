import { useCallback, useEffect, useState } from 'react';
import { Mail, Phone, Linkedin, Globe, MapPin, Star, Eye, Users, Database, Clock, Trash2, Save, ExternalLink, Plus, Send } from 'lucide-react';
import { useEngine } from '../App';
import { api, CRM_URL } from '../lib/api';
import Composer from './Composer';
import BrandCompare from './BrandCompare';
import { Drawer, Spinner, Avatar, Tabs, StatusBadge, Score, SourceBadge, ChannelIcon, BrandDot, STATUS_META, CHANNEL_META, leadName, fmtDate, relDay } from './ui';

export default function LeadDrawer({ leadId, onClose }) {
  const { config, brandById, toast, handleError, refresh } = useEngine();
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState({});
  const [busy, setBusy] = useState('');
  const [dms, setDms] = useState(null);
  const [crmOpts, setCrmOpts] = useState({ pipelineId: '', stageId: '' });
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState('msg');

  const load = useCallback(async () => {
    if (!leadId) return;
    try {
      const r = await api.lead(leadId);
      setData(r);
      setEdit({ email: r.lead.email || '', phone: r.lead.phone || '', linkedin_url: r.lead.linkedin_url || '', title: r.lead.title || '', notes: r.lead.notes || '' });
      setDirty(false);
    } catch (e) { handleError(e); onClose(); }
  }, [leadId, handleError, onClose]);
  useEffect(() => { setData(null); setDms(null); setTab('msg'); if (leadId) load(); }, [leadId, load]);

  const lead = data?.lead;
  const brand = lead ? brandById[lead.brand] : null;
  useEffect(() => {
    if (!brand) return;
    const p = config.pipelines.find((x) => x.id === brand.pipelineId) || config.pipelines.find((x) => x.name.toLowerCase().includes(brand.name.toLowerCase().replace('bit ', ''))) || config.pipelines[0];
    setCrmOpts({ pipelineId: p?.id || '', stageId: brand.stageId || p?.stages?.[0]?.id || '' });
  }, [brand, config.pipelines]);

  const act = async (key, fn, okMsg) => {
    setBusy(key);
    try { const r = await fn(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); await load(); refresh?.(); return r; } catch (e) { handleError(e); return null; } finally { setBusy(''); }
  };

  if (!leadId) return null;
  const cad = brand?.cadence || [];
  const isPerson = !!lead?.first_name;
  const pipeline = config.pipelines.find((p) => p.id === crmOpts.pipelineId);

  return (
    <Drawer open={!!leadId} onClose={onClose}>
      {!data ? <div className="p-10 flex justify-center"><Spinner className="w-6 h-6 text-brand-violet" /></div> : (
        <div className="p-6 space-y-5">
          {/* Cabecera */}
          <div className="flex items-start gap-4 pr-10">
            <Avatar lead={lead} size={52} />
            <div className="min-w-0 flex-1">
              <h2 className="font-sora text-xl font-semibold truncate">{leadName(lead)}</h2>
              <div className="text-sm text-brand-muted">{[lead.title, isPerson ? lead.company_name : lead.industry].filter(Boolean).join(' · ')}</div>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="chip"><BrandDot brand={brand} />{brand?.name}</span>
                <SourceBadge source={lead.source} />
                <Score value={lead.score} />
                {lead.crm_deal_id && <a className="chip !text-brand-white hover:!border-brand-violet" href={`${CRM_URL}/deals/${lead.crm_deal_id}`} target="_blank" rel="noreferrer"><Database className="w-3 h-3 text-brand-violet" />{data.crmDeal ? `CRM: ${data.crmDeal.status === 'abierto' ? data.crmDeal.stage || 'abierto' : data.crmDeal.status}` : 'trato en CRM'}</a>}
              </div>
            </div>
          </div>

          {/* Estado + secuencia */}
          <div className="card p-4">
            <div className="flex flex-wrap items-center gap-2">
              {Object.entries(STATUS_META).map(([k, m]) => (
                <button key={k} onClick={() => k !== lead.status && act('status', () => api.updateLead(lead.id, { status: k }), `Estado: ${m.label}`)} className={`rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${lead.status === k ? '' : 'opacity-50 hover:opacity-100'}`} style={{ color: m.color, borderColor: `${m.color}66`, background: lead.status === k ? `${m.color}22` : 'transparent' }}>{m.label}</button>
              ))}
            </div>
            <div className="flex items-center gap-1 mt-4">
              {cad.map((s, i) => (
                <div key={i} className="flex-1" title={`Día ${s.day} · ${CHANNEL_META[s.channel]?.label}: ${s.goal}`}>
                  <div className={`h-1.5 rounded-full ${i < lead.step ? 'bg-brand-violet' : i === lead.step ? 'bg-brand-magenta/70' : 'bg-brand-border'}`} />
                  <div className="flex items-center justify-center gap-1 mt-1.5 text-[10px] font-mono text-brand-muted"><ChannelIcon channel={s.channel} className="w-3 h-3" />D{s.day}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-brand-muted">
              <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />Próximo toque: <b className="text-brand-white">{lead.next_touch_at ? relDay(lead.next_touch_at) : '—'}</b></span>
              {lead.last_touch_at && <span>Último: {fmtDate(lead.last_touch_at)}</span>}
              {lead.next_touch_at && ['nuevo', 'en_secuencia'].includes(lead.status) && <>
                <button className="hover:text-brand-white underline" onClick={() => act('skip', () => api.skip(lead.id, 1), 'Pospuesto a mañana')}>posponer 1 día</button>
                <button className="hover:text-brand-white underline" onClick={() => act('skip', () => api.skip(lead.id, 7), 'Pospuesto una semana')}>1 semana</button>
              </>}
            </div>
          </div>

          <Tabs value={tab} onChange={setTab} tabs={[
            { id: 'msg', label: 'Mensaje', icon: Send },
            { id: 'data', label: 'Datos', icon: Users },
            { id: 'history', label: 'Historial', icon: Clock, count: data.touches.length },
            { id: 'crm', label: 'CRM', icon: Database },
          ]} />

          {tab === 'msg' && (<>
          {/* Composer */}
          <Composer lead={lead} defaultChannel={cad[Math.min(lead.step, cad.length - 1)]?.channel === 'email' && !lead.email ? (lead.phone ? 'whatsapp' : 'linkedin') : cad[Math.min(lead.step, cad.length - 1)]?.channel} onDone={() => { load(); refresh?.(); }} />
          <BrandCompare key={lead.id} lead={lead} />
          </>)}

          {tab === 'data' && (<>
          {/* Datos de contacto */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-sora font-semibold">Datos</h3>
              <div className="flex gap-2">
                {isPerson && config.canSpend && (!lead.email || !lead.phone) && <>
                  <button className="btn-secondary !py-1.5 text-xs" title="1 crédito de Apollo si encuentra el email" disabled={!!busy || !config.sources.apollo} onClick={() => act('reveal', () => api.reveal(lead.id, 'apollo'), (r) => (r.found.email || r.found.phone ? 'Datos revelados con Apollo' : 'Apollo no tenía email'))}>{busy === 'reveal' ? <Spinner /> : <Eye className="w-3.5 h-3.5" />}Apollo: email</button>
                  {!lead.phone && <button className="btn-secondary !py-1.5 text-xs" title="Email (1 crédito) + móvil (8 créditos si lo encuentra). El teléfono llega en unos minutos." disabled={!!busy || !config.sources.apollo} onClick={() => act('revealp', () => api.reveal(lead.id, 'apollo', true), (r) => (r.found.phonePending ? `${r.found.email ? 'Email revelado. ' : ''}El teléfono llega en unos minutos (Apollo lo busca aparte).` : 'Datos revelados con Apollo'))}>{busy === 'revealp' ? <Spinner /> : <Phone className="w-3.5 h-3.5" />}+ teléfono</button>}
                  <button className="btn-secondary !py-1.5 text-xs" disabled={!!busy || !config.sources.lusha} onClick={() => act('reveal2', () => api.reveal(lead.id, 'lusha'), (r) => (r.found.email || r.found.phone ? 'Datos revelados con Lusha' : 'Lusha no tenía email/teléfono'))}>{busy === 'reveal2' ? <Spinner /> : <Eye className="w-3.5 h-3.5" />}Lusha</button>
                </>}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[['email', 'Email', Mail], ['phone', 'Teléfono / WhatsApp', Phone], ['linkedin_url', 'LinkedIn', Linkedin], ['title', 'Cargo', Users]].map(([k, l, I]) => (
                <div key={k}><label className="label flex items-center gap-1"><I className="w-3 h-3" />{l}</label>
                  <input className="input" value={edit[k] || ''} onChange={(e) => { setEdit((x) => ({ ...x, [k]: e.target.value })); setDirty(true); }} /></div>
              ))}
              <div className="sm:col-span-2"><label className="label">Notas</label><textarea className="input min-h-[70px]" value={edit.notes || ''} onChange={(e) => { setEdit((x) => ({ ...x, notes: e.target.value })); setDirty(true); }} placeholder="Contexto para la IA y el equipo" /></div>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-brand-muted">
              {lead.website && <a href={lead.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-brand-ice hover:underline"><Globe className="w-3 h-3" />{lead.company_domain || lead.website}</a>}
              {(lead.address || lead.city) && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{lead.address || [lead.city, lead.country].filter(Boolean).join(', ')}</span>}
              {lead.rating != null && <span className="flex items-center gap-1 text-amber-300"><Star className="w-3 h-3" />{lead.rating} ({lead.reviews})</span>}
              {lead.maps_url && <a href={lead.maps_url} target="_blank" rel="noreferrer" className="hover:text-brand-white">Google Maps</a>}
            </div>
            {dirty && <button className="btn-primary mt-3" disabled={busy === 'save'} onClick={() => act('save', () => api.updateLead(lead.id, edit), 'Guardado')}>{busy === 'save' ? <Spinner /> : <Save className="w-4 h-4" />}Guardar cambios</button>}
          </div>

          {/* Decisores (negocios de Maps) */}
          {!isPerson && (
            <div className="card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-sora font-semibold">Decisores de este negocio</h3>
                  <p className="text-xs text-brand-muted mt-0.5">Busca en Apollo a las personas de {lead.company_domain || 'la empresa'} con los cargos de {brand?.name}.</p>
                </div>
                <button className="btn-secondary" disabled={!lead.company_domain || !config.sources.apollo || busy === 'dm'} onClick={async () => { setBusy('dm'); try { setDms((await api.decisionMakers(lead.id)).candidates); } catch (e) { handleError(e); } finally { setBusy(''); } }}>{busy === 'dm' ? <Spinner /> : <Users className="w-4 h-4" />}Buscar</button>
              </div>
              {dms && (dms.length === 0 ? <p className="text-sm text-brand-muted mt-3">Apollo no encontró personas con esos cargos.</p> : (
                <div className="mt-3 divide-y divide-brand-border">
                  {dms.map((c) => (
                    <div key={c.source_key} className="flex items-center gap-3 py-2">
                      <div className="flex-1 min-w-0 text-sm"><b>{c.first_name} {c.last_name}</b> <span className="text-brand-muted">· {c.title}</span></div>
                      {c.linkedin_url && <a href={c.linkedin_url} target="_blank" rel="noreferrer"><Linkedin className="w-4 h-4 text-[#4c9be8]" /></a>}
                      {c.in_engine ? <span className="chip">en el motor</span> : (
                        <button className="btn-ghost !py-1 text-xs" onClick={() => act('adddm', () => api.addLeads(lead.brand, [{ ...c, phone: c.phone || lead.phone }]), 'Decisor agregado').then(() => setDms((d) => d.map((x) => (x.source_key === c.source_key ? { ...x, in_engine: { status: 'nuevo' } } : x))))}><Plus className="w-3.5 h-3.5" />Agregar</button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
          </>)}

          {tab === 'history' && (
          <div className="card p-4">
            <h3 className="font-sora font-semibold mb-3">Historial</h3>
            {data.touches.length === 0 ? <p className="text-sm text-brand-muted">Sin toques todavía.</p> : (
              <ol className="space-y-3">
                {data.touches.map((t) => (
                  <li key={t.id} className={`flex gap-3 ${t.kind === 'reply' ? 'rounded-lg border p-2.5 ' + (t.meta?.bounce ? 'border-red-500/40 bg-red-500/5' : 'border-amber-400/50 bg-amber-400/5') : ''}`}>
                    <span className="mt-0.5"><ChannelIcon channel={t.channel} /></span>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-brand-muted">{t.kind === 'reply' && <b className={t.meta?.bounce ? 'text-red-400' : 'text-amber-300'}>{t.meta?.bounce ? 'Rebote · ' : 'Respuesta · '}</b>}{fmtDate(t.meta?.at || t.created_at)} · {CHANNEL_META[t.channel]?.label}{t.step != null && t.kind === 'sent' ? ` · paso ${t.step + 1}` : ''}{t.meta?.from ? ` · ${t.kind === 'reply' ? 'de' : 'desde'} ${t.meta.from}` : ''}</div>
                      {t.subject && <div className="text-sm font-semibold mt-0.5">{t.subject}</div>}
                      {t.body && <div className="text-sm text-brand-white/85 whitespace-pre-wrap mt-0.5 line-clamp-4">{t.body}</div>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
          )}

          {tab === 'crm' && (<>
          {/* CRM */}
          <div className="card p-4">
            <h3 className="font-sora font-semibold">Pasar a Bit CRM</h3>
            <p className="text-xs text-brand-muted mt-0.5 mb-3">Crea (o reutiliza) empresa, contacto y un trato. Los toques siguientes quedan como actividad en el CRM.</p>
            {lead.crm_deal_id ? (
              <div className="flex flex-wrap items-center gap-3">
                {data.crmDeal && <div className="text-sm">
                  <div><span className="text-brand-muted">Embudo:</span> <b>{data.crmDeal.pipeline || '—'}</b> · <span className="text-brand-muted">Etapa:</span> <b>{data.crmDeal.stage || '—'}</b></div>
                  <div className="text-xs text-brand-muted mt-0.5">Estado del trato: <b className={data.crmDeal.status === 'ganado' ? 'text-emerald-300' : data.crmDeal.status === 'perdido' ? 'text-red-400' : 'text-brand-white'}>{data.crmDeal.status}</b>{data.crmDeal.value ? ` · ${Number(data.crmDeal.value).toLocaleString('es')} ${data.crmDeal.currency || 'USD'}` : ''} · se sincroniza solo con el motor</div>
                </div>}
                <a className="btn-secondary ml-auto" href={`${CRM_URL}/deals/${lead.crm_deal_id}`} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4" />Ver trato en el CRM</a>
              </div>
            ) : (
              <div className="grid sm:grid-cols-3 gap-3">
                <select className="input" value={crmOpts.pipelineId} onChange={(e) => setCrmOpts({ pipelineId: e.target.value, stageId: config.pipelines.find((p) => p.id === e.target.value)?.stages?.[0]?.id || '' })}>
                  {config.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select className="input" value={crmOpts.stageId} onChange={(e) => setCrmOpts((o) => ({ ...o, stageId: e.target.value }))}>
                  {(pipeline?.stages || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <button className="btn-primary" disabled={busy === 'crm' || !crmOpts.pipelineId} onClick={() => act('crm', () => api.pushCrm(lead.id, crmOpts), (r) => `En el CRM: ${r.created.length ? r.created.join(', ') + ' creado(s)' : 'ya existía'}`)}>{busy === 'crm' ? <Spinner /> : <Database className="w-4 h-4" />}Crear trato</button>
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <button className="btn-ghost text-red-400" onClick={async () => {
              if (!window.confirm('¿Eliminar este lead del motor? (No toca el CRM)')) return;
              try { await api.deleteLead(lead.id); toast('Lead eliminado'); refresh?.(); onClose(); } catch (e) { handleError(e); }
            }}><Trash2 className="w-4 h-4" />Eliminar del motor</button>
          </div>
          </>)}
        </div>
      )}
    </Drawer>
  );
}
