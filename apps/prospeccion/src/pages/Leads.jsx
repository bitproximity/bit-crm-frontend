import { useEffect, useState } from 'react';
import { Users, Search, Plus, Download, Database, X } from 'lucide-react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, Empty, Avatar, StatusBadge, Score, SourceBadge, BrandDot, STATUS_META, leadName, relDay } from '../components/ui';

function csvCell(v) { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }

export default function Leads() {
  const { config, brand, brandById, handleError, openLead, toast, refresh } = useEngine();
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [data, setData] = useState(null);
  const [showAdd, setShowAdd] = useState(false);

  useEffect(() => { const t = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    setData(null);
    api.leads({ brand, status, source, q: debounced, limit: 500 }).then(setData).catch((e) => { handleError(e); setData({ leads: [], total: 0 }); });
  }, [brand, status, source, debounced, handleError]);

  const exportCsv = () => {
    const cols = ['brand', 'status', 'first_name', 'last_name', 'title', 'company_name', 'email', 'phone', 'linkedin_url', 'website', 'industry', 'city', 'country', 'source', 'score', 'step', 'next_touch_at'];
    const rows = [cols.join(','), ...data.leads.map((l) => cols.map((c) => csvCell(l[c])).join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' }));
    a.download = `leads-${brand || 'todas'}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-sora text-2xl font-semibold">Leads</h1>
          <p className="text-sm text-brand-muted mt-1">{data ? `${data.total.toLocaleString('es')} prospectos` : 'Cargando…'}{brand ? ` en ${brandById[brand]?.name}` : ' en todas las marcas'}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={() => setShowAdd(true)}><Plus className="w-4 h-4" />Agregar a mano</button>
          <button className="btn-secondary" disabled={!data?.leads.length} onClick={exportCsv}><Download className="w-4 h-4" />CSV</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-muted" />
          <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por empresa, nombre, email o ciudad" />
        </div>
        <div className="flex gap-1 overflow-x-auto">
          <button className={`tab ${!status ? 'tab-active' : ''}`} onClick={() => setStatus('')}>Todos</button>
          {Object.entries(STATUS_META).map(([k, m]) => <button key={k} className={`tab ${status === k ? 'tab-active' : ''}`} onClick={() => setStatus(k)}>{m.label}</button>)}
        </div>
        <select className="input !w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Todas las fuentes</option><option value="places">Google Maps</option><option value="apollo">Apollo</option><option value="lusha">Lusha</option><option value="crm">Bit CRM</option><option value="manual">Manual</option>
        </select>
      </div>

      {!data ? <div className="flex justify-center py-16"><Spinner className="w-6 h-6 text-brand-violet" /></div> : data.leads.length === 0 ? (
        <Empty icon={Users} title="Sin leads" text="Agrega prospectos desde Buscar, a mano, o importa una lista del CRM en Marcas y ajustes." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] font-mono uppercase text-brand-muted border-b border-brand-border">
              <th className="px-4 py-3 font-normal">Prospecto</th><th className="px-3 py-3 font-normal">Marca</th><th className="px-3 py-3 font-normal">Estado</th>
              <th className="px-3 py-3 font-normal">Contacto</th><th className="px-3 py-3 font-normal">Fuente</th><th className="px-3 py-3 font-normal">Paso</th><th className="px-3 py-3 font-normal">Próximo</th><th className="px-3 py-3 font-normal">Encaje</th>
            </tr></thead>
            <tbody className="divide-y divide-brand-border">
              {data.leads.map((l) => (
                <tr key={l.id} onClick={() => openLead(l.id)} className="cursor-pointer hover:bg-brand-panel2/70">
                  <td className="px-4 py-2.5"><div className="flex items-center gap-3"><Avatar lead={l} size={32} /><div className="min-w-0">
                    <div className="font-semibold truncate max-w-[260px] flex items-center gap-1.5">{leadName(l)}{l.crm_deal_id && <Database className="w-3 h-3 text-brand-violet" />}</div>
                    <div className="text-xs text-brand-muted truncate max-w-[260px]">{[l.title, l.first_name ? l.company_name : l.city].filter(Boolean).join(' · ')}</div>
                  </div></div></td>
                  <td className="px-3"><span className="flex items-center gap-1.5 text-xs whitespace-nowrap"><BrandDot brand={brandById[l.brand]} />{brandById[l.brand]?.name}</span></td>
                  <td className="px-3"><StatusBadge status={l.status} /></td>
                  <td className="px-3 text-xs text-brand-muted whitespace-nowrap">{[l.email && '✉', l.phone && '☎', l.linkedin_url && 'in'].filter(Boolean).join('  ') || '—'}</td>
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
      {showAdd && <AddManual onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); refresh(); }} />}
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
