import { useEffect, useState } from 'react';
import { Users, Search, Plus, Download, Database, X, Table2, Columns3, CheckSquare, Square, Trash2, Mail, Phone, Linkedin, Eye, Send } from 'lucide-react';
import BulkSend from '../components/BulkSend';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, Empty, Avatar, StatusBadge, Score, SourceBadge, BrandDot, STATUS_META, leadName, relDay, PageHeader, Segmented } from '../components/ui';

function csvCell(v) { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
const BOARD = ['nuevo', 'en_secuencia', 'respondio', 'reunion', 'ganado', 'descartado'];

export default function Leads() {
  const { brand, brandById, handleError, openLead, toast, config } = useEngine();
  const [bulkSend, setBulkSend] = useState(null);
  const [view, setView] = useState(() => localStorage.getItem('motor:leadsView') || 'table');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [data, setData] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => { localStorage.setItem('motor:leadsView', view); }, [view]);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    setData(null); setSelected(new Set());
    api.leads({ brand, status: view === 'board' ? '' : status, source, q: debounced, limit: 500 })
      .then(setData).catch((e) => { handleError(e); setData({ leads: [], total: 0 }); });
  }, [brand, status, source, debounced, view, reload, handleError]);

  const leads = data?.leads || [];
  const allOn = leads.length > 0 && leads.every((l) => selected.has(l.id));
  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const exportCsv = (rows) => {
    const cols = ['brand', 'status', 'first_name', 'last_name', 'title', 'company_name', 'email', 'phone', 'linkedin_url', 'website', 'industry', 'city', 'country', 'source', 'score', 'step', 'next_touch_at'];
    const out = [cols.join(','), ...rows.map((l) => cols.map((c) => csvCell(l[c])).join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`\uFEFF${out.join('\n')}`], { type: 'text/csv;charset=utf-8' }));
    a.download = `leads-${brand || 'todas'}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const bulk = async (fn, okMsg) => {
    const ids = [...selected];
    setBusy(true);
    try {
      for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(fn));
      toast(okMsg(ids.length));
      setReload((r) => r + 1);
    } catch (e) { handleError(e); } finally { setBusy(false); }
  };

  // Revelar email/teléfono en lote (gasta créditos: se confirma antes con el costo estimado)
  const revealSelected = async () => {
    const pick = leads.filter((l) => selected.has(l.id) && l.first_name && (!l.email || !l.phone));
    if (!pick.length) { toast('Los seleccionados ya tienen datos o son negocios (no personas).', 'error'); return; }
    const ap = pick.filter((l) => l.source !== 'lusha').length;
    const lu = pick.length - ap;
    const lp = config.lushaUsage;
    const msg = [`Revelar email/teléfono de ${pick.length} lead${pick.length === 1 ? '' : 's'}:`,
      ap ? `• ${ap} con Apollo (~1 crédito por email revelado${config.apolloUsage ? ` · este mes vas en ~${config.apolloUsage.credits}` : ''})` : null,
      lu ? `• ${lu} con Lusha (${lp?.email ? `${lp.email.credits} crédito(s) por email` : 'según tarifa'}${lp?.phone ? `, ${lp.phone.credits} por teléfono` : ''}${lp?.remaining != null ? ` · saldo ${lp.remaining}` : ''})` : null,
      'Solo se cobra lo que se encuentra. ¿Continuar?'].filter(Boolean).join('\n');
    if (!window.confirm(msg)) return;
    const withPhone = ap > 0 && window.confirm(`¿Pedir también el teléfono móvil a Apollo para los ${ap} de Apollo?\nCuesta 8 créditos por teléfono encontrado y llega en unos minutos.\n(Aceptar = sí · Cancelar = solo email)`);
    setBusy(true);
    try {
      let emails = 0; let phones = 0; let failed = 0; let pending = 0;
      for (let i = 0; i < pick.length; i += 25) {
        const r = await api.revealBulk(pick.slice(i, i + 25).map((l) => l.id), undefined, withPhone);
        emails += r.summary.emails; phones += r.summary.phones; failed += r.summary.failed; pending += r.summary.phonesPending || 0;
      }
      toast(`Revelados: ${emails} emails · ${phones} teléfonos${pending ? ` · ${pending} teléfonos en camino` : ''}${failed ? ` · ${failed} sin datos` : ''}`);
      setReload((x) => x + 1);
    } catch (e) { handleError(e); } finally { setBusy(false); }
  };

  const moveTo = async (id, st) => {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.status === st) return;
    setData((d) => ({ ...d, leads: d.leads.map((l) => (l.id === id ? { ...l, status: st } : l)) }));
    try { await api.updateLead(id, { status: st }); toast(`${leadName(lead)} → ${STATUS_META[st].label}`); } catch (e) { handleError(e); setReload((r) => r + 1); }
  };

  return (
    <div className="fade-in">
      <PageHeader
        title="Leads"
        subtitle={data ? `${data.total.toLocaleString('es')} prospectos${brand ? ` en ${brandById[brand]?.name}` : ' en las 5 marcas'}` : 'Cargando…'}
        actions={<>
          <Segmented value={view} onChange={setView} options={[{ id: 'table', label: 'Tabla', icon: Table2 }, { id: 'board', label: 'Tablero', icon: Columns3 }]} />
          <button className="btn-secondary" disabled={!leads.length} onClick={() => exportCsv(leads)}><Download className="w-4 h-4" />CSV</button>
          <button className="btn-primary" onClick={() => setShowAdd(true)}><Plus className="w-4 h-4" />Agregar lead</button>
        </>}
      />

      <div className="card p-3 mb-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-muted" />
          <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por empresa, nombre, email o ciudad" />
        </div>
        {view === 'table' && (
          <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos los estados</option>
            {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        )}
        <select className="input !w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Todas las fuentes</option><option value="apollo">Apollo</option><option value="lusha">Lusha</option><option value="places">Google Maps</option><option value="crm">Bit CRM</option><option value="manual">Manual</option>
        </select>
      </div>

      {selected.size > 0 && view === 'table' && (
        <div className="sticky top-16 z-[5] mb-3 card !border-brand-violet/60 px-4 py-2.5 flex flex-wrap items-center gap-2 fade-in shadow-xl">
          <span className="text-sm font-semibold mr-2">{selected.size} seleccionados</span>
          <select className="input !w-auto !py-1.5" value="" disabled={busy} onChange={(e) => { const st = e.target.value; if (st) bulk((id) => api.updateLead(id, { status: st }), (n) => `${n} leads → ${STATUS_META[st].label}`); }}>
            <option value="">Cambiar estado…</option>
            {Object.entries(STATUS_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
          <button className="btn-primary !py-1.5" disabled={busy} onClick={() => setBulkSend(leads.filter((l) => selected.has(l.id)))}><Send className="w-4 h-4" />Enviar email ({leads.filter((l) => selected.has(l.id) && l.email).length})</button>
          {config.canSpend && <button className="btn-secondary !py-1.5" disabled={busy} onClick={() => revealSelected()}><Eye className="w-4 h-4" />Revelar datos</button>}
          <button className="btn-secondary !py-1.5" disabled={busy} onClick={() => exportCsv(leads.filter((l) => selected.has(l.id)))}><Download className="w-4 h-4" />Exportar</button>
          <button className="btn-ghost !py-1.5 text-red-400" disabled={busy} onClick={() => window.confirm(`¿Eliminar ${selected.size} leads del motor? (No toca el CRM)`) && bulk((id) => api.deleteLead(id), (n) => `${n} leads eliminados`)}><Trash2 className="w-4 h-4" />Eliminar</button>
          {busy && <Spinner className="w-4 h-4 text-brand-violet" />}
          <button className="btn-ghost !py-1.5 ml-auto" onClick={() => setSelected(new Set())}><X className="w-4 h-4" />Quitar selección</button>
        </div>
      )}

      {!data ? <div className="flex justify-center py-16"><Spinner className="w-6 h-6 text-brand-violet" /></div> : leads.length === 0 ? (
        <Empty icon={Users} title="Sin leads" text="Agrega prospectos desde Buscar, a mano, o trae una lista del CRM en Marcas y ajustes." action={<button className="btn-primary" onClick={() => setShowAdd(true)}><Plus className="w-4 h-4" />Agregar lead</button>} />
      ) : view === 'board' ? (
        <>
          <div className="flex gap-3 overflow-x-auto pb-4 -mx-1 px-1">
            {BOARD.map((st) => {
              const m = STATUS_META[st];
              const col = leads.filter((l) => l.status === st);
              return (
                <div key={st}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(st); }}
                  onDragLeave={() => setDragOver((d) => (d === st ? null : d))}
                  onDrop={(e) => { e.preventDefault(); setDragOver(null); moveTo(e.dataTransfer.getData('text/plain'), st); }}
                  className={`w-64 shrink-0 rounded-xl border bg-brand-panel/60 transition-colors ${dragOver === st ? 'border-brand-violet bg-brand-violet/5' : 'border-brand-border'}`}>
                  <div className="flex items-center justify-between px-3 py-2.5 border-b border-brand-border">
                    <span className="flex items-center gap-2 text-sm font-semibold"><span className="w-2 h-2 rounded-full" style={{ background: m.color }} />{m.label}</span>
                    <span className="text-xs font-mono text-brand-muted">{col.length}</span>
                  </div>
                  <div className="p-2 space-y-2 max-h-[65vh] overflow-y-auto min-h-[80px]">
                    {col.map((l) => (
                      <div key={l.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)} onClick={() => openLead(l.id)}
                        className="rounded-lg border border-brand-border bg-brand-bg p-3 cursor-pointer hover:border-brand-muted/60">
                        <div className="flex items-start gap-2.5">
                          <Avatar lead={l} size={28} />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold truncate">{leadName(l)}</div>
                            <div className="text-[11px] text-brand-muted truncate">{[l.title, l.first_name ? l.company_name : l.city].filter(Boolean).join(' · ')}</div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-2.5">
                          <span className="flex items-center gap-1 text-[11px] text-brand-muted"><BrandDot brand={brandById[l.brand]} size={6} />{brandById[l.brand]?.name.replace('Bit ', '')}</span>
                          <span className="flex gap-1.5 text-brand-muted">{l.email && <Mail className="w-3 h-3" />}{l.phone && <Phone className="w-3 h-3" />}{l.linkedin_url && <Linkedin className="w-3 h-3" />}</span>
                          <Score value={l.score} />
                        </div>
                      </div>
                    ))}
                    {col.length === 0 && <div className="text-xs text-brand-muted/70 text-center py-6">Arrastra leads aquí</div>}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-brand-muted">Arrastra una tarjeta a otra columna para cambiar su estado.</p>
        </>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] font-mono uppercase text-brand-muted border-b border-brand-border">
              <th className="pl-4 py-3 w-8"><button onClick={() => setSelected(allOn ? new Set() : new Set(leads.map((l) => l.id)))} aria-label="Seleccionar todos">{allOn ? <CheckSquare className="w-4 h-4 text-brand-violet" /> : <Square className="w-4 h-4" />}</button></th>
              <th className="px-3 py-3 font-normal">Prospecto</th><th className="px-3 py-3 font-normal">Marca</th><th className="px-3 py-3 font-normal">Estado</th>
              <th className="px-3 py-3 font-normal">Contacto</th><th className="px-3 py-3 font-normal">Fuente</th><th className="px-3 py-3 font-normal">Paso</th><th className="px-3 py-3 font-normal">Próximo</th><th className="px-3 py-3 font-normal">Encaje</th>
            </tr></thead>
            <tbody className="divide-y divide-brand-border">
              {leads.map((l) => (
                <tr key={l.id} onClick={() => openLead(l.id)} className={`cursor-pointer hover:bg-brand-panel2/70 ${selected.has(l.id) ? 'bg-brand-violet/5' : ''}`}>
                  <td className="pl-4" onClick={(e) => { e.stopPropagation(); toggle(l.id); }}>{selected.has(l.id) ? <CheckSquare className="w-4 h-4 text-brand-violet" /> : <Square className="w-4 h-4 text-brand-muted" />}</td>
                  <td className="px-3 py-2.5"><div className="flex items-center gap-3"><Avatar lead={l} size={32} /><div className="min-w-0">
                    <div className="font-semibold truncate max-w-[260px] flex items-center gap-1.5">{leadName(l)}{l.crm_deal_id && <Database className="w-3 h-3 text-brand-violet" />}</div>
                    <div className="text-xs text-brand-muted truncate max-w-[260px]">{[l.title, l.first_name ? l.company_name : l.city].filter(Boolean).join(' · ')}</div>
                  </div></div></td>
                  <td className="px-3"><span className="flex items-center gap-1.5 text-xs whitespace-nowrap"><BrandDot brand={brandById[l.brand]} />{brandById[l.brand]?.name}</span></td>
                  <td className="px-3"><StatusBadge status={l.status} /></td>
                  <td className="px-3"><span className="flex gap-2 text-brand-muted">
                    <Mail className={`w-3.5 h-3.5 ${l.email ? 'text-brand-ice' : 'opacity-25'}`} /><Phone className={`w-3.5 h-3.5 ${l.phone ? 'text-emerald-300' : 'opacity-25'}`} /><Linkedin className={`w-3.5 h-3.5 ${l.linkedin_url ? 'text-[#4c9be8]' : 'opacity-25'}`} />
                  </span></td>
                  <td className="px-3"><SourceBadge source={l.source} /></td>
                  <td className="px-3 text-xs font-mono text-brand-muted">{l.step}/{(brandById[l.brand]?.cadence || []).length}</td>
                  <td className="px-3 text-xs text-brand-muted whitespace-nowrap">{l.next_touch_at ? relDay(l.next_touch_at) : '—'}</td>
                  <td className="px-3"><Score value={l.score} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {bulkSend && <BulkSend leads={bulkSend} onClose={() => setBulkSend(null)} onDone={() => setReload((r) => r + 1)} />}
      {showAdd && <AddManual onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); setReload((r) => r + 1); }} />}
    </div>
  );
}

function AddManual({ onClose, onSaved }) {
  const { config, brand, handleError, toast } = useEngine();
  const [f, setF] = useState({ brand: brand || config.brands[0].id, first_name: '', last_name: '', title: '', company_name: '', email: '', phone: '', linkedin_url: '', website: '', city: '', country: '', industry: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try { const r = await api.addLeads(f.brand, [{ ...f, source: 'manual' }]); toast(r.added ? 'Lead agregado' : 'Ese lead ya existía en la marca'); onSaved(); } catch (err) { handleError(err); } finally { setSaving(false); }
  };
  const field = (k, l, type = 'text') => <div><label className="label">{l}</label><input className="input" type={type} value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} /></div>;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <form onSubmit={save} className="relative card p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto fade-in">
        <button type="button" onClick={onClose} className="absolute top-4 right-4 btn-ghost p-1.5"><X className="w-4 h-4" /></button>
        <h2 className="font-sora text-lg font-semibold mb-4">Agregar lead a mano</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="label">Marca</label><select className="input" value={f.brand} onChange={(e) => setF((x) => ({ ...x, brand: e.target.value }))}>{config.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
          {field('company_name', 'Empresa')}{field('first_name', 'Nombre')}{field('last_name', 'Apellido')}{field('title', 'Cargo')}{field('email', 'Email', 'email')}
          {field('phone', 'Teléfono / WhatsApp (con código de país)')}{field('linkedin_url', 'LinkedIn')}{field('website', 'Web')}{field('industry', 'Industria')}{field('city', 'Ciudad')}{field('country', 'País')}
          <div className="sm:col-span-2"><label className="label">Notas</label><textarea className="input" value={f.notes} onChange={(e) => setF((x) => ({ ...x, notes: e.target.value }))} /></div>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={saving || (!f.company_name && !f.first_name)}>{saving ? <Spinner /> : <Plus className="w-4 h-4" />}Agregar</button>
        </div>
      </form>
    </div>
  );
}
