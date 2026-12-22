import { useEffect, useState } from 'react';
import { Save, Plus, Trash2, CheckCircle2, XCircle, Database, Mail, ExternalLink } from 'lucide-react';
import { useEngine } from '../App';
import { api, CRM_URL } from '../lib/api';
import { Spinner, BrandDot, CHANNEL_META } from '../components/ui';

const lines = (arr) => (arr || []).join('\n');
const unlines = (s) => String(s || '').split('\n'); // se limpia al guardar (si no, Enter no crea línea nueva)
const csv = (arr) => (arr || []).join(', ');
const uncsv = (s) => String(s || '').split(',').map((x) => x.trimStart()); // se limpia al guardar
const LIST_KEYS = ['mechanism', 'proof', 'pains', 'titles', 'departments', 'industries', 'placesQueries'];
const clean = (b) => ({ ...b, ...Object.fromEntries(LIST_KEYS.map((k) => [k, (b[k] || []).map((x) => String(x).trim()).filter(Boolean)])) });

export default function Brands() {
  const { config, brand: globalBrand, toast, handleError, reloadConfig } = useEngine();
  const [id, setId] = useState(globalBrand || config.brands[0].id);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (globalBrand) setId(globalBrand); }, [globalBrand]);
  useEffect(() => { setDraft(JSON.parse(JSON.stringify(config.brands.find((b) => b.id === id)))); }, [id, config.brands]);

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const save = async () => {
    setSaving(true);
    try {
      const brands = config.brands.map((b) => (b.id === id ? clean(draft) : b));
      await api.saveBrands(brands);
      await reloadConfig();
      toast(`${draft.name} guardada`);
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };
  const pipeline = config.pipelines.find((p) => p.id === draft?.pipelineId);

  return (
    <div className="space-y-5 fade-in">
      <div>
        <h1 className="font-sora text-[26px] leading-tight font-semibold">Marcas y ajustes</h1>
        <p className="text-sm text-brand-muted mt-1">Lo que la IA sabe de cada marca, la cadencia de toques y a qué embudo del CRM van los leads.</p>
      </div>

      <div className="grid md:grid-cols-4 gap-3">
        {[['Apollo', config.sources.apollo], ['Lusha', config.sources.lusha], ['Google Maps', config.sources.places], ['IA (Claude Haiku)', config.sources.ai]].map(([l, okk]) => (
          <div key={l} className="card p-3 flex items-center gap-2 text-sm">{okk ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <XCircle className="w-4 h-4 text-amber-400" />}{l}<span className="ml-auto text-xs text-brand-muted">{okk ? 'conectado' : 'falta clave'}</span></div>
        ))}
        <div className="card p-3 md:col-span-4 flex flex-wrap items-center gap-2 text-sm">
          <Mail className="w-4 h-4 text-brand-ice" />Gmail para enviar:
          {config.gmail.length ? config.gmail.map((g) => <span key={g.email} className="chip">{g.email}</span>) : <span className="text-amber-300">ninguno</span>}
          <a href={`${CRM_URL}/profile`} target="_blank" rel="noreferrer" className="ml-auto text-xs text-brand-violet hover:underline flex items-center gap-1">Conectar / reconectar en el CRM<ExternalLink className="w-3 h-3" /></a>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto">
        {config.brands.map((b) => <button key={b.id} onClick={() => setId(b.id)} className={`tab flex items-center gap-2 ${id === b.id ? 'tab-active' : ''}`}><BrandDot brand={b} />{b.name}</button>)}
      </div>

      {draft && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="card p-5 space-y-4">
            <h3 className="font-sora font-semibold">Mensaje</h3>
            <div><label className="label">Qué es (1-2 frases)</label><textarea className="input min-h-[70px]" value={draft.pitch} onChange={(e) => set('pitch', e.target.value)} /></div>
            <div><label className="label">Cómo resuelve — mecanismos (uno por línea)</label><textarea className="input min-h-[120px]" value={lines(draft.mechanism)} onChange={(e) => set('mechanism', unlines(e.target.value))} /></div>
            <div><label className="label">Pruebas y casos (la IA solo usa estas cifras)</label><textarea className="input min-h-[90px]" value={lines(draft.proof)} onChange={(e) => set('proof', unlines(e.target.value))} /></div>
            <div><label className="label">Dolores del cliente</label><textarea className="input min-h-[80px]" value={lines(draft.pains)} onChange={(e) => set('pains', unlines(e.target.value))} /></div>
            <div><label className="label">Pedido de cierre</label><input className="input" value={draft.cta} onChange={(e) => set('cta', e.target.value)} /></div>
          </div>

          <div className="space-y-5">
            <div className="card p-5 space-y-4">
              <h3 className="font-sora font-semibold">Remitente</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {[['name', 'Nombre'], ['title', 'Cargo'], ['company', 'Firma como'], ['email', 'Email preferido']].map(([k, l]) => (
                  <div key={k}><label className="label">{l}</label><input className="input" value={draft.sender?.[k] || ''} onChange={(e) => set('sender', { ...draft.sender, [k]: e.target.value })} /></div>
                ))}
              </div>
            </div>
            <div className="card p-5 space-y-4">
              <h3 className="font-sora font-semibold">A quién buscar</h3>
              <div><label className="label">Cargos (Apollo)</label><input className="input" value={csv(draft.titles)} onChange={(e) => set('titles', uncsv(e.target.value))} /></div>
              <div><label className="label">Departamentos (Lusha, en inglés)</label><input className="input" value={csv(draft.departments)} onChange={(e) => set('departments', uncsv(e.target.value))} /></div>
              <div><label className="label">Industrias</label><input className="input" value={csv(draft.industries)} onChange={(e) => set('industries', uncsv(e.target.value))} /></div>
              <div><label className="label">Búsquedas rápidas en Google Maps</label><input className="input" value={csv(draft.placesQueries)} onChange={(e) => set('placesQueries', uncsv(e.target.value))} /></div>
            </div>
            <div className="card p-5 space-y-3">
              <h3 className="font-sora font-semibold">Embudo del CRM por defecto</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <select className="input" value={draft.pipelineId || ''} onChange={(e) => set('pipelineId', e.target.value || undefined)}>
                  <option value="">Elegir al pasar cada lead</option>
                  {config.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select className="input" value={draft.stageId || ''} onChange={(e) => set('stageId', e.target.value || undefined)} disabled={!pipeline}>
                  <option value="">Primera etapa</option>
                  {(pipeline?.stages || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="card p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-3"><h3 className="font-sora font-semibold">Cadencia de toques</h3>
              <button className="btn-ghost text-xs" onClick={() => set('cadence', [...draft.cadence, { day: (draft.cadence.at(-1)?.day || 0) + 3, channel: 'email', goal: '' }])}><Plus className="w-3.5 h-3.5" />Paso</button></div>
            <div className="space-y-2">
              {draft.cadence.map((s, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-1 text-xs font-mono text-brand-muted">#{i + 1}</span>
                  <div className="col-span-2 flex items-center gap-1"><span className="text-xs text-brand-muted">día</span><input className="input !py-1.5" type="number" min="0" value={s.day} onChange={(e) => set('cadence', draft.cadence.map((x, j) => (j === i ? { ...x, day: Number(e.target.value) } : x)))} /></div>
                  <select className="input !py-1.5 col-span-2" value={s.channel} onChange={(e) => set('cadence', draft.cadence.map((x, j) => (j === i ? { ...x, channel: e.target.value } : x)))}>
                    {['email', 'whatsapp', 'linkedin', 'llamada'].map((c) => <option key={c} value={c}>{CHANNEL_META[c].label}</option>)}
                  </select>
                  <input className="input !py-1.5 col-span-6" value={s.goal} placeholder="Objetivo del mensaje (guía a la IA)" onChange={(e) => set('cadence', draft.cadence.map((x, j) => (j === i ? { ...x, goal: e.target.value } : x)))} />
                  <button className="btn-ghost col-span-1 !p-1.5" disabled={draft.cadence.length <= 1} onClick={() => set('cadence', draft.cadence.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 flex justify-end">
            <button className="btn-primary" onClick={save} disabled={saving || !config.canSpend} title={!config.canSpend ? 'Solo un admin puede guardar' : ''}>{saving ? <Spinner /> : <Save className="w-4 h-4" />}Guardar {draft.name}</button>
          </div>
        </div>
      )}

      <ImportCrm brandId={id} />
    </div>
  );
}

function ImportCrm({ brandId }) {
  const { brandById, toast, handleError } = useEngine();
  const [lists, setLists] = useState(null);
  const [tagId, setTagId] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.crmLists().then((r) => setLists(r.lists)).catch(() => setLists([])); }, []);
  return (
    <div className="card p-5">
      <h3 className="font-sora font-semibold flex items-center gap-2"><Database className="w-4 h-4 text-brand-violet" />Traer una lista de Bit CRM</h3>
      <p className="text-xs text-brand-muted mt-0.5 mb-3">Los contactos de la lista entran a {brandById[brandId]?.name} como leads nuevos, vinculados a su contacto del CRM (no se duplican).</p>
      <div className="flex flex-wrap gap-2">
        <select className="input !w-auto min-w-[240px]" value={tagId} onChange={(e) => setTagId(e.target.value)}>
          <option value="">{lists ? 'Elegir lista…' : 'Cargando…'}</option>
          {(lists || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button className="btn-secondary" disabled={!tagId || busy} onClick={async () => { setBusy(true); try { const r = await api.importCrm(brandId, tagId); toast(`${r.added} importados · ${r.skipped} ya estaban`); } catch (e) { handleError(e); } finally { setBusy(false); } }}>{busy ? <Spinner /> : null}Importar</button>
      </div>
    </div>
  );
}
