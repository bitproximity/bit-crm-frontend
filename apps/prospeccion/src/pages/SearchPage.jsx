import { useEffect, useMemo, useState } from 'react';
import { MapPin, Search, Globe, Phone, Linkedin, Star, Plus, CheckSquare, Square, AlertCircle, Database, Lock } from 'lucide-react';
import { useEngine } from '../App';
import { api } from '../lib/api';
import { Spinner, Score, Empty, BrandDot } from '../components/ui';

const COUNTRIES = ['Panamá', 'Colombia', 'Ecuador', 'México', 'República Dominicana', 'Perú', 'Paraguay', 'Argentina', 'Guatemala', 'Costa Rica', 'El Salvador', 'Chile', 'Estados Unidos'];
const COUNTRY_EN = { Panamá: 'Panama', Colombia: 'Colombia', Ecuador: 'Ecuador', México: 'Mexico', 'República Dominicana': 'Dominican Republic', Perú: 'Peru', Paraguay: 'Paraguay', Argentina: 'Argentina', Guatemala: 'Guatemala', 'Costa Rica': 'Costa Rica', 'El Salvador': 'El Salvador', Chile: 'Chile', 'Estados Unidos': 'United States' };
const SIZES = [['1,10', '1-10'], ['11,50', '11-50'], ['51,200', '51-200'], ['201,500', '201-500'], ['501,1000', '501-1k'], ['1001,5000', '1k-5k'], ['5001,10000', '5k+']];

const SOURCES = [
  { id: 'apollo', label: 'Apollo · LinkedIn', icon: Search, color: '#F5B400', hint: 'Decisores por cargo, país e industria, con su LinkedIn. Buscar no gasta créditos; revelar email sí.' },
  { id: 'lusha', label: 'Lusha · LinkedIn', icon: Search, color: '#7B61FF', hint: 'Decisores por departamento y empresa. Cada resultado gasta créditos de Lusha.' },
  { id: 'places', label: 'Google Maps', icon: MapPin, color: '#EA4335', hint: 'Negocios por tipo y ciudad, con teléfono y web. Ideal para WhatsApp y llamada.' },
];

function ChipInput({ value, onChange, suggestions, placeholder }) {
  const list = value.split(',').map((s) => s.trim()).filter(Boolean);
  const toggle = (s) => onChange((list.includes(s) ? list.filter((x) => x !== s) : [...list, s]).join(', '));
  return (
    <div>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {suggestions?.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {suggestions.map((s) => (
            <button type="button" key={s} onClick={() => toggle(s)} className={`chip hover:border-brand-violet ${list.includes(s) ? '!border-brand-violet !text-brand-white bg-brand-violet/15' : ''}`}>{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  const { config, brand: globalBrand, brandById, toast, handleError, openLead } = useEngine();
  const brandId = globalBrand || config.brands[0].id;
  const brand = brandById[brandId];
  const [source, setSource] = useState(() => (localStorage.getItem('motor:source') || 'apollo'));
  useEffect(() => { localStorage.setItem('motor:source', source); }, [source]);
  const [f, setF] = useState({});
  const [results, setResults] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});

  // Filtros por defecto según la marca
  useEffect(() => {
    setF({
      query: brand.placesQueries?.[0] || '', city: '', country: 'Panamá', minRating: '', minReviews: '',
      titles: (brand.titles || []).slice(0, 2).join(', '), keywords: '', domains: '', sizes: [],
      departments: (brand.departments || []).slice(0, 1).join(', '), companies: '',
    });
    setResults(null); setSelected(new Set());
  }, [brandId]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (v) => setF((p) => ({ ...p, [k]: typeof v === 'object' && v?.target ? v.target.value : v }));
  const srcOk = source === 'places' ? config.sources.places : source === 'apollo' ? config.sources.apollo : config.sources.lusha && config.canSpend;

  const run = async (nextPage = 1, append = false) => {
    setLoading(true);
    try {
      const filters = source === 'places'
        ? { query: f.query, city: f.city, country: f.country, minRating: f.minRating, minReviews: f.minReviews, pageToken: append ? meta.nextPageToken : undefined }
        : source === 'apollo'
          ? { titles: f.titles, country: COUNTRY_EN[f.country] || f.country, keywords: f.keywords, domains: f.domains, sizes: f.sizes }
          : { departments: f.departments, country: COUNTRY_EN[f.country] || f.country, companies: f.companies, domains: f.domains, sizes: f.sizes };
      const r = await api.search({ source, brand: brandId, filters, page: nextPage });
      setResults((prev) => (append && prev ? [...prev, ...r.candidates] : r.candidates));
      setMeta({ total: r.total, hasMore: r.hasMore, nextPageToken: r.nextPageToken });
      setPage(nextPage);
      if (!append) setSelected(new Set());
    } catch (e) { handleError(e); } finally { setLoading(false); }
  };

  const selectable = useMemo(() => (results || []).filter((c) => !c.in_engine), [results]);
  const toggle = (k) => setSelected((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const allOn = selectable.length > 0 && selectable.every((c) => selected.has(c.source_key));

  const add = async () => {
    const picks = (results || []).filter((c) => selected.has(c.source_key));
    if (!picks.length) return;
    setAdding(true);
    try {
      const r = await api.addLeads(brandId, picks);
      toast(`${r.added} lead${r.added === 1 ? '' : 's'} agregados a ${brand.name}${r.skipped ? ` · ${r.skipped} ya estaban` : ''}`);
      setResults((prev) => prev.map((c) => (selected.has(c.source_key) ? { ...c, in_engine: { status: 'nuevo' } } : c)));
      setSelected(new Set());
    } catch (e) { handleError(e); } finally { setAdding(false); }
  };

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-sora text-[26px] leading-tight font-semibold">Buscar prospectos</h1>
          <p className="text-sm text-brand-muted mt-1 flex items-center gap-2">Para <BrandDot brand={brand} /> <b className="text-brand-white">{brand.name}</b> · cambia la marca arriba</p>
        </div>
      </div>

      {/* Fuentes */}
      <div className="grid sm:grid-cols-3 gap-3">
        {SOURCES.map((s) => {
          const configured = s.id === 'places' ? config.sources.places : s.id === 'apollo' ? config.sources.apollo : config.sources.lusha;
          const locked = s.id === 'lusha' && !config.canSpend;
          return (
            <button key={s.id} onClick={() => { setSource(s.id); setResults(null); }} className={`card p-4 text-left transition-colors ${source === s.id ? '!border-brand-violet bg-brand-panel2' : 'hover:border-brand-muted/40'}`}>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <s.icon className="w-4 h-4" style={{ color: s.color }} />{s.label}
                {!configured && <span className="ml-auto chip !text-amber-300 !border-amber-500/40">{s.id === 'places' ? 'pausado' : 'sin configurar'}</span>}
                {configured && locked && <span className="ml-auto chip"><Lock className="w-3 h-3" />solo admin</span>}
              </div>
              <p className="text-xs text-brand-muted mt-1.5 leading-relaxed">{s.hint}</p>
            </button>
          );
        })}
      </div>

      {/* Filtros */}
      <form className="card p-5" onSubmit={(e) => { e.preventDefault(); run(1); }}>
        {source === 'places' && (
          <div className="grid md:grid-cols-12 gap-4">
            <div className="md:col-span-5"><label className="label">Tipo de negocio</label><ChipInput value={f.query || ''} onChange={set('query')} suggestions={brand.placesQueries} placeholder="restaurantes, gimnasios, hoteles…" /></div>
            <div className="md:col-span-3"><label className="label">Ciudad</label><input className="input" value={f.city || ''} onChange={set('city')} placeholder="Ciudad de Panamá" /></div>
            <div className="md:col-span-2"><label className="label">País</label><select className="input" value={f.country} onChange={set('country')}>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div className="md:col-span-1"><label className="label">★ mín.</label><input className="input" type="number" step="0.1" min="0" max="5" value={f.minRating || ''} onChange={set('minRating')} placeholder="4" /></div>
            <div className="md:col-span-1"><label className="label">Reseñas</label><input className="input" type="number" min="0" value={f.minReviews || ''} onChange={set('minReviews')} placeholder="50" /></div>
          </div>
        )}
        {source !== 'places' && (
          <div className="grid md:grid-cols-12 gap-4">
            {source === 'apollo'
              ? <div className="md:col-span-5"><label className="label">Cargos</label><ChipInput value={f.titles || ''} onChange={set('titles')} suggestions={brand.titles} placeholder="Gerente de Marketing, Gerente de TI" /></div>
              : <div className="md:col-span-5"><label className="label">Departamentos</label><ChipInput value={f.departments || ''} onChange={set('departments')} suggestions={brand.departments} placeholder="Marketing, Operations" /></div>}
            <div className="md:col-span-2"><label className="label">País</label><select className="input" value={f.country} onChange={set('country')}>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            {source === 'apollo'
              ? <div className="md:col-span-5"><label className="label">Industria / palabras clave</label><ChipInput value={f.keywords || ''} onChange={set('keywords')} suggestions={brand.industries?.slice(0, 6)} placeholder="restaurantes" /></div>
              : <div className="md:col-span-5"><label className="label">Empresas (opcional)</label><input className="input" value={f.companies || ''} onChange={set('companies')} placeholder="Grupo Calesa, Toks" /></div>}
            <div className="md:col-span-5"><label className="label">Dominios de empresa (opcional)</label><input className="input" value={f.domains || ''} onChange={set('domains')} placeholder="toks.com.mx, qbano.com" /></div>
            <div className="md:col-span-7"><label className="label">Tamaño (empleados)</label>
              <div className="flex flex-wrap gap-1.5">{SIZES.map(([v, l]) => {
                const on = (f.sizes || []).includes(v);
                return <button type="button" key={v} onClick={() => set('sizes')(on ? f.sizes.filter((x) => x !== v) : [...(f.sizes || []), v])} className={`chip hover:border-brand-violet ${on ? '!border-brand-violet !text-brand-white bg-brand-violet/15' : ''}`}>{l}</button>;
              })}</div>
            </div>
          </div>
        )}
        <div className="flex items-center gap-3 mt-5">
          <button className="btn-primary" disabled={loading || !srcOk}>{loading ? <Spinner /> : <Search className="w-4 h-4" />}Buscar</button>
          {!srcOk && <span className="text-xs text-amber-300 flex items-center gap-1.5"><AlertCircle className="w-3.5 h-3.5" />
            {source === 'places' ? 'Google Maps está pausado: requiere activar la facturación de Google.' : source === 'lusha' && !config.canSpend ? 'Lusha gasta créditos: solo admin.' : `Falta la clave de ${source} en Railway.`}</span>}
          {source === 'lusha' && srcOk && <span className="text-xs text-brand-muted">Cada resultado de Lusha consume créditos.</span>}
          {source === 'places' && srcOk && config.placesUsage && <span className="text-xs text-brand-muted">Cupo gratis del mes: {config.placesUsage.used}/{config.placesUsage.cap} búsquedas (se reinicia el día 1)</span>}
        </div>
      </form>

      {/* Resultados */}
      {results && results.length === 0 && <Empty icon={Search} title="Sin resultados" text="Prueba con menos filtros, otra ciudad u otro cargo." />}
      {results && results.length > 0 && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-brand-border">
            <button className="btn-ghost !px-2" onClick={() => setSelected(allOn ? new Set() : new Set(selectable.map((c) => c.source_key)))}>
              {allOn ? <CheckSquare className="w-4 h-4 text-brand-violet" /> : <Square className="w-4 h-4" />}Todos
            </button>
            <span className="text-sm text-brand-muted">{results.length} resultados{meta.total ? ` de ${meta.total.toLocaleString('es')}` : ''}</span>
            <div className="ml-auto flex gap-2">
              <button className="btn-primary" disabled={!selected.size || adding} onClick={add}>{adding ? <Spinner /> : <Plus className="w-4 h-4" />}Agregar {selected.size || ''} al motor</button>
            </div>
          </div>
          <div className="divide-y divide-brand-border">
            {results.map((c) => (
              <div key={c.source_key} className={`flex items-start gap-3 px-4 py-3 ${c.in_engine ? 'opacity-60' : 'hover:bg-brand-panel2/60'}`}>
                <button disabled={!!c.in_engine} onClick={() => toggle(c.source_key)} className="mt-1">
                  {selected.has(c.source_key) ? <CheckSquare className="w-4 h-4 text-brand-violet" /> : <Square className="w-4 h-4 text-brand-muted" />}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{c.first_name ? `${c.first_name} ${c.last_name || ''}` : c.company_name}</span>
                    {c.title && <span className="text-sm text-brand-muted">· {c.title}</span>}
                    {c.in_engine && <span className="chip !text-emerald-300 !border-emerald-500/40">ya en el motor</span>}
                    {!c.in_engine && c.company_in_engine?.length > 0 && <span className="chip" title={c.company_in_engine.map((x) => `${brandById[x.brand]?.name}: ${x.status}`).join(' · ')}>empresa en {c.company_in_engine.length} marca(s)</span>}
                    {c.crm_company_id && <span className="chip"><Database className="w-3 h-3 text-brand-violet" />en el CRM</span>}
                  </div>
                  <div className="text-sm text-brand-muted mt-0.5 flex flex-wrap gap-x-4 gap-y-1">
                    {c.first_name && c.company_name && <span>{c.company_name}</span>}
                    {(c.address || c.city || c.country) && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{c.address || [c.city, c.country].filter(Boolean).join(', ')}</span>}
                    {c.industry && <span>{c.industry}</span>}
                  </div>
                  <div className="flex flex-wrap gap-3 mt-1.5 text-xs">
                    {c.phone && <span className="flex items-center gap-1 text-emerald-300"><Phone className="w-3 h-3" />{c.phone}</span>}
                    {c.website && <a href={c.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-brand-ice hover:underline"><Globe className="w-3 h-3" />{c.company_domain || 'web'}</a>}
                    {c.linkedin_url && <a href={c.linkedin_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[#4c9be8] hover:underline"><Linkedin className="w-3 h-3" />LinkedIn</a>}
                    {c.rating != null && <span className="flex items-center gap-1 text-amber-300"><Star className="w-3 h-3" />{c.rating} ({c.reviews})</span>}
                    {c.maps_url && <a href={c.maps_url} target="_blank" rel="noreferrer" className="text-brand-muted hover:text-brand-white">ver en Maps</a>}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Score value={c.score} />
                  {c.in_engine?.id && <button className="text-xs text-brand-violet hover:underline" onClick={() => openLead(c.in_engine.id)}>abrir</button>}
                </div>
              </div>
            ))}
          </div>
          {meta.hasMore && (
            <div className="p-3 border-t border-brand-border text-center">
              <button className="btn-secondary" disabled={loading} onClick={() => (source === 'places' ? run(1, true) : run(page + 1, true))}>{loading ? <Spinner /> : null}Cargar más</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
