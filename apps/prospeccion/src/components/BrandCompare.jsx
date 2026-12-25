import { useState } from 'react';
import { Layers, Copy, Plus, Check } from 'lucide-react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, BrandDot, Score } from './ui';

// Mismo prospecto, mensaje de cada marca lado a lado: para decidir con cuál entrar primero.
export default function BrandCompare({ lead }) {
  const { config, brandById, toast, handleError } = useEngine();
  const [picked, setPicked] = useState(() => config.brands.map((b) => b.id).filter((id) => id !== lead.brand).slice(0, 2).concat(lead.brand));
  const [channel, setChannel] = useState(lead.email ? 'email' : lead.phone ? 'whatsapp' : 'linkedin');
  const [previews, setPreviews] = useState(null);
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState({});

  const run = async () => {
    setLoading(true);
    try { setPreviews((await api.previewBrands(lead.id, { brands: picked, channel })).previews); } catch (e) { handleError(e); } finally { setLoading(false); }
  };
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const addTo = async (brandId) => {
    try {
      const r = await api.addLeads(brandId, [{ ...lead, source: lead.source, source_key: lead.source_key }]);
      setAdded((a) => ({ ...a, [brandId]: true }));
      toast(r.added ? `Agregado también a ${brandById[brandId].name}` : `Ya estaba en ${brandById[brandId].name}`);
    } catch (e) { handleError(e); }
  };

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-sora font-semibold flex items-center gap-2 mr-2"><Layers className="w-4 h-4 text-brand-violet" />Comparar marcas</h3>
        {config.brands.map((b) => (
          <button key={b.id} onClick={() => toggle(b.id)} className={`chip !py-1 ${picked.includes(b.id) ? '!text-brand-white !border-brand-violet bg-brand-violet/15' : ''}`}><BrandDot brand={b} size={6} />{b.name.replace('Bit ', '')}</button>
        ))}
        <select className="input !w-auto !py-1 text-xs" value={channel} onChange={(e) => setChannel(e.target.value)}>
          <option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="linkedin">LinkedIn</option>
        </select>
        <button className="btn-secondary !py-1.5 ml-auto" disabled={loading || !picked.length} onClick={run}>{loading ? <Spinner /> : <Layers className="w-4 h-4" />}{previews ? 'Regenerar' : 'Ver mensajes'}</button>
      </div>
      <p className="text-xs text-brand-muted mt-1.5">Genera el primer mensaje de cada marca para este mismo prospecto. No envía nada.</p>
      {previews && (
        <div className="grid md:grid-cols-2 gap-3 mt-4">
          {previews.map((p) => {
            const b = brandById[p.brand];
            const own = p.brand === lead.brand;
            return (
              <div key={p.brand} className="rounded-xl border border-brand-border p-3 flex flex-col">
                <div className="flex items-center gap-2 text-sm font-semibold"><BrandDot brand={b} />{b?.name}{own && <span className="chip !py-0 text-[10px]">marca actual</span>}<span className="ml-auto"><Score value={p.score} /></span></div>
                {p.subject && <div className="text-sm font-semibold mt-2">{p.subject}</div>}
                <div className="text-sm text-brand-white/85 whitespace-pre-wrap mt-1 flex-1">{p.body}</div>
                <div className="flex gap-2 mt-3">
                  <button className="btn-ghost !py-1 text-xs" onClick={() => { navigator.clipboard?.writeText([p.subject, p.body].filter(Boolean).join('\n\n')); toast('Copiado'); }}><Copy className="w-3.5 h-3.5" />Copiar</button>
                  {!own && (added[p.brand]
                    ? <span className="chip !text-emerald-300 !border-emerald-500/40"><Check className="w-3 h-3" />agregado</span>
                    : <button className="btn-ghost !py-1 text-xs" onClick={() => addTo(p.brand)}><Plus className="w-3.5 h-3.5" />Trabajarlo también en {b?.name}</button>)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
