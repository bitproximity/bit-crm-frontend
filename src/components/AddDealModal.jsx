import { useEffect, useRef, useState } from 'react';
import { useOutsideClick } from '../hooks/useOutsideClick';
import { api } from '../lib/api';
import DateTimePicker from './DateTimePicker';
import { User, Building2, X, Plus } from 'lucide-react';
import { POSITION_OPTIONS, COUNTRY_OPTIONS, INDUSTRY_OPTIONS, FACTURACION_OPTIONS, isGenericPipeline } from './B2bRecordModal';
import { hardwareOptionsFor, productOptions } from '../lib/productCatalog';
import { CompanyDuplicateHint } from './DuplicateHint';
import { suspiciousUsdValue, suspiciousMessage } from '../lib/valueSanity';

const CURRENCIES = ['USD', 'COP', 'MXN', 'PYG', 'DOP', 'EUR'];

export default function AddDealModal({ open, onClose, pipelines, pipelineId, onCreated, onImportClick, presetCompany }) {
  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [pipelineIdSel, setPipelineIdSel] = useState(pipelineId);
  const [stageId, setStageId] = useState('');
  const [probability, setProbability] = useState(50);
  const [expectedCloseDate, setExpectedCloseDate] = useState('');
  const [facturacion, setFacturacion] = useState('');
  const [billingFrequency, setBillingFrequency] = useState('');
  const [hardwareType, setHardwareType] = useState('');
  const [productLine, setProductLine] = useState('');

  const [contactQuery, setContactQuery] = useState('');
  const [contactResults, setContactResults] = useState([]);
  const [selectedContact, setSelectedContact] = useState(null);
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPosition, setContactPosition] = useState('');
  const [contactCountry, setContactCountry] = useState('');

  const [companyQuery, setCompanyQuery] = useState(presetCompany?.name || '');
  const [companyResults, setCompanyResults] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState(presetCompany || null);
  const companyBoxRef = useRef(null);
  useOutsideClick(companyBoxRef, () => setCompanyResults([]), companyResults.length > 0);
  const contactBoxRef = useRef(null);
  useOutsideClick(contactBoxRef, () => setContactResults([]), contactResults.length > 0);
  const [industry, setIndustry] = useState('');

  const [allTags, setAllTags] = useState([]);
  const [selectedTagIds, setSelectedTagIds] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [tagMenuOpen, setTagMenuOpen] = useState(false);

  const [customDefs, setCustomDefs] = useState([]);
  const [customValues, setCustomValues] = useState({});

  const [products, setProducts] = useState([]);
  const [lineItems, setLineItems] = useState([]);
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [productForm, setProductForm] = useState({ product_id: '', name: '', quantity: 1, unit_price: '' });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const titleRef = useRef(null);

  const pipeline = pipelines.find((p) => p.id === pipelineIdSel) || pipelines[0];
  const stages = pipeline ? [...pipeline.pipeline_stages].sort((a, b) => a.position - b.position) : [];

  // Reset del formulario cada vez que se abre
  useEffect(() => {
    if (!open) return;
    setTitle(''); setValue(''); setCurrency('USD');
    setPipelineIdSel(pipelineId);
    setProbability(50); setExpectedCloseDate('');
    setContactQuery(''); setContactResults([]); setSelectedContact(null);
    setContactPhone(''); setContactEmail(''); setContactPosition(''); setContactCountry('');
    setCompanyQuery(''); setCompanyResults([]); setSelectedCompany(null);
    setIndustry('');
    setSelectedTagIds([]); setTagInput(''); setTagMenuOpen(false);
    setCustomValues({});
    setLineItems([]); setShowProductPicker(false);
    setError('');

    Promise.all([
      api.get('/api/tags').catch(() => []),
      api.get('/api/custom-fields?entity_type=deal').catch(() => []),
      api.get('/api/products?active=true').catch(() => []),
    ]).then(([tags, defs, prods]) => {
      setAllTags(tags);
      setCustomDefs(defs);
      setProducts(prods);
    });

    setTimeout(() => titleRef.current?.focus(), 50);
  }, [open, pipelineId]);

  // Etapa por defecto al elegir/cambiar embudo
  useEffect(() => {
    if (pipeline && stages.length && !stages.some((s) => s.id === stageId)) {
      setStageId(stages[0].id);
    }
    // Si el tipo de hardware elegido ya no aplica al pipeline nuevo (ej. tenía "Router" y
    // cambió a Bit Music), se limpia en vez de dejar guardado algo que no corresponde.
    if (hardwareType && !hardwareOptionsFor({ productLine, pipelineName: pipeline?.name }).includes(hardwareType)) {
      setHardwareType('');
    }
    if (productLine && !isGenericPipeline(pipeline?.name)) setProductLine('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pipelineIdSel, pipeline]);

  // Búsqueda de contactos (debounced)
  useEffect(() => {
    if (!open || selectedContact || !contactQuery.trim()) { setContactResults([]); return; }
    const t = setTimeout(() => {
      api.get(`/api/contacts?search=${encodeURIComponent(contactQuery.trim())}&limit=5`)
        .then((res) => setContactResults(res.data || []))
        .catch(() => setContactResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [contactQuery, selectedContact, open]);

  // Búsqueda de empresas (debounced)
  useEffect(() => {
    if (!open || selectedCompany || !companyQuery.trim()) { setCompanyResults([]); return; }
    const t = setTimeout(() => {
      api.get(`/api/companies?search=${encodeURIComponent(companyQuery.trim())}&limit=5`)
        .then((res) => setCompanyResults(res.data || []))
        .catch(() => setCompanyResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [companyQuery, selectedCompany, open]);

  // El Valor sigue el total de los productos añadidos (mismo criterio que el resto del
  // CRM) — se recalcula solo al agregar/quitar un producto, sin esperar a Guardar.
  // IMPORTANTE: este hook tiene que ir ANTES del "if (!open) return null" de abajo —
  // un hook después de un return condicional rompe las reglas de hooks de React
  // (React error #310) en cuanto el modal pasa de cerrado a abierto.
  // Un solo lugar para elegir producto: si se añaden productos del catálogo y «Producto» sigue vacío
  // (embudos por país), se toma el primero para que las métricas por producto lo cuenten sin pedirlo dos veces.
  useEffect(() => {
    if (!productLine && lineItems.length > 0 && isGenericPipeline(pipeline?.name)) {
      const first = lineItems.find((i) => i.product_id && i.name);
      if (first) setProductLine(first.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineItems]);

  useEffect(() => {
    if (lineItems.length === 0) return;
    const total = lineItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0), 0);
    setValue(String(total));
  }, [lineItems]);

  if (!open) return null;

  const pickContact = (c) => {
    setSelectedContact(c);
    setContactQuery(`${c.first_name || ''} ${c.last_name || ''}`.trim());
    setContactPhone(c.phone || '');
    setContactEmail(c.email || '');
    setContactPosition(c.position || '');
    setContactCountry(c.country || '');
    setContactResults([]);
    if (c.companies?.name && !selectedCompany) setCompanyQuery(c.companies.name);
  };

  const pickCompany = (c) => {
    setSelectedCompany(c);
    setCompanyQuery(c.name);
    setIndustry(c.industry || '');
    setCompanyResults([]);
  };

  const toggleTag = (tagId) => {
    setSelectedTagIds((prev) => (prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]));
  };

  const createTagFromInput = async () => {
    const name = tagInput.trim();
    if (!name) return;
    const existing = allTags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!selectedTagIds.includes(existing.id)) setSelectedTagIds((p) => [...p, existing.id]);
    } else {
      const created = await api.post('/api/tags', { name });
      setAllTags((p) => [...p, created]);
      setSelectedTagIds((p) => [...p, created.id]);
    }
    setTagInput('');
  };

  const addLineItem = () => {
    if (productForm.product_id) {
      const p = products.find((pr) => pr.id === productForm.product_id);
      setLineItems((prev) => [...prev, {
        product_id: p.id,
        name: p.name,
        quantity: Number(productForm.quantity) || 1,
        unit_price: Number(productForm.unit_price || p.price) || 0,
        currency: p.currency || 'USD',
      }]);
    } else if (productForm.name.trim()) {
      setLineItems((prev) => [...prev, {
        product_id: null,
        description: productForm.name.trim(),
        name: productForm.name.trim(),
        quantity: Number(productForm.quantity) || 1,
        unit_price: Number(productForm.unit_price) || 0,
        currency,
      }]);
    }
    setProductForm({ product_id: '', name: '', quantity: 1, unit_price: '' });
    setShowProductPicker(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !pipeline || !stageId) return;
    // País y producto obligatorios: el país es de la empresa (o el del contacto si la empresa no lo tiene)
    // y en los pipelines de varios productos (Bit Proximity) hay que elegir cuál. Sin esto, el trato no
    // aparece bien en el tablero por línea y país.
    const dealCountry = (selectedCompany?.country || '').trim() || contactCountry;
    if (!dealCountry) { setError('Falta el país: elígelo en «País» del contacto (se guarda también en la empresa).'); return; }
    if (isGenericPipeline(pipeline?.name) && !productLine) { setError('Falta el producto: en este pipeline hay que elegir cuál se vende.'); return; }
    if (suspiciousUsdValue(value, currency) && !window.confirm(suspiciousMessage(value))) return;
    setSaving(true);
    setError('');
    try {
      // 1. Contacto
      let contactId = selectedContact?.id || null;
      if (contactId) {
        if (
          contactPhone !== (selectedContact.phone || '') || contactEmail !== (selectedContact.email || '') ||
          contactPosition !== (selectedContact.position || '') || contactCountry !== (selectedContact.country || '')
        ) {
          await api.patch(`/api/contacts/${contactId}`, {
            phone: contactPhone || null, email: contactEmail || null,
            position: contactPosition || null, country: contactCountry || null,
          });
        }
      } else if (contactQuery.trim()) {
        const parts = contactQuery.trim().split(/\s+/);
        const created = await api.post('/api/contacts', {
          first_name: parts[0],
          last_name: parts.slice(1).join(' ') || null,
          phone: contactPhone || null,
          email: contactEmail || null,
          position: contactPosition || null,
          country: contactCountry || null,
        });
        contactId = created.id;
      }

      // 2. Organización
      let companyId = selectedCompany?.id || null;
      if (companyId) {
        const companyPatch = {};
        if (industry !== (selectedCompany.industry || '')) companyPatch.industry = industry || null;
        if (!(selectedCompany.country || '').trim() && contactCountry) companyPatch.country = contactCountry;
        if (Object.keys(companyPatch).length) await api.patch(`/api/companies/${companyId}`, companyPatch);
      } else if (companyQuery.trim()) {
        // Si ya sabemos el país del contacto, se lo pasamos a la empresa nueva de una —
        // mejor que dejarlo en blanco cuando el dato ya está ahí mismo en el formulario.
        const created = await api.post('/api/companies', { name: companyQuery.trim(), industry: industry || null, country: contactCountry || null });
        companyId = created.id;
      }

      if (contactId && companyId && selectedContact?.company_id !== companyId) {
        await api.patch(`/api/contacts/${contactId}`, { company_id: companyId });
      }

      // 3. Trato
      const deal = await api.post('/api/deals', {
        title: title.trim(),
        value: Number(value) || 0,
        currency,
        probability: Number(probability) || 0,
        pipeline_id: pipeline.id,
        stage_id: stageId,
        contact_id: contactId,
        company_id: companyId,
        expected_close_date: expectedCloseDate || null,
        facturacion: facturacion || null,
        billing_frequency: billingFrequency || null,
        hardware_type: hardwareType || null,
        product_line: productLine || null,
      });

      // 4. Etiquetas
      for (const tagId of selectedTagIds) {
        await api.post(`/api/tags/${tagId}/attach`, { entity_type: 'deal', entity_id: deal.id });
      }

      // 5. Productos
      for (const item of lineItems) {
        const { name, ...payload } = item;
        await api.post(`/api/deals/${deal.id}/line-items`, payload);
      }

      // 6. Campos personalizados
      for (const [fieldId, val] of Object.entries(customValues)) {
        if (val === '' || val == null) continue;
        await api.put(`/api/custom-fields/values/${deal.id}`, { field_id: fieldId, value: val });
      }

      onCreated?.();
      onClose();
    } catch (err) {
      setError(err.message || 'No se pudo crear el trato.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'w-full pl-9 pr-3 py-2.5 rounded-lg bg-brand-bg border border-brand-border text-sm focus:outline-none focus:border-brand-violet transition';
  const plainInputClass = 'w-full px-3 py-2.5 rounded-lg bg-brand-bg border border-brand-border text-sm focus:outline-none focus:border-brand-violet transition';
  const labelClass = 'block text-xs text-brand-muted mb-1.5';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-3xl max-h-[90vh] bg-brand-panel border border-brand-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-brand-border flex-shrink-0">
          <h2 className="font-headline text-lg font-semibold">Añadir trato</h2>
          <button onClick={onClose} className="text-brand-muted hover:text-brand-white transition">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto">
          {error && (
            <div className="mx-6 mt-4 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5 px-6 py-5">
            {/* ── Columna izquierda: datos del trato ── */}
            <div className="space-y-4">
              <div className="relative" ref={contactBoxRef}>
                <label className={labelClass}>Persona de contacto</label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-muted" />
                  <input
                    value={contactQuery}
                    onChange={(e) => { setContactQuery(e.target.value); setSelectedContact(null); }}
                    placeholder="Nombre del contacto"
                    className={inputClass}
                  />
                </div>
                {contactResults.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-brand-bg border border-brand-border rounded-lg shadow-xl overflow-hidden">
                    {contactResults.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => pickContact(c)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition flex flex-col"
                      >
                        <span>{c.first_name} {c.last_name}</span>
                        {c.companies?.name && <span className="text-xs text-brand-muted">{c.companies.name}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative" ref={companyBoxRef}>
                <label className={labelClass}>Organización</label>
                <div className="relative">
                  <Building2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-muted" />
                  <input
                    value={companyQuery}
                    onChange={(e) => { setCompanyQuery(e.target.value); setSelectedCompany(null); }}
                    placeholder="Nombre de la organización"
                    className={inputClass}
                  />
                </div>
                {companyResults.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-brand-bg border border-brand-border rounded-lg shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                    {companyResults.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => pickCompany(c)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
                {!selectedCompany && companyResults.length === 0 && (
                  <CompanyDuplicateHint name={companyQuery} onPick={pickCompany} />
                )}
              </div>

              <div>
                <label className={labelClass}>Título</label>
                <input
                  ref={titleRef}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="ej. Bit Proximity — Suscripción anual"
                  required
                  className={plainInputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Valor</label>
                <div className="flex gap-2">
                  <input
                    type="number" step="0.01" min="0"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder="0"
                    className={`${plainInputClass} flex-1 font-manrope`}
                  />
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="px-3 py-2.5 rounded-lg bg-brand-bg border border-brand-border text-sm font-manrope"
                  >
                    {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProductPicker(!showProductPicker)}
                  className="mt-1.5 text-xs text-brand-ice hover:underline"
                >
                  Añadir productos
                </button>

                {showProductPicker && (
                  <div className="mt-2 bg-brand-bg border border-brand-border rounded-lg p-3 flex flex-wrap gap-2">
                    <select
                      value={productForm.product_id}
                      onChange={(e) => {
                        const p = products.find((pr) => pr.id === e.target.value);
                        setProductForm({ ...productForm, product_id: e.target.value, unit_price: p?.price || '' });
                      }}
                      className="flex-1 min-w-[120px] px-2 py-1.5 rounded bg-brand-panel border border-brand-border text-xs"
                    >
                      <option value="">Personalizado...</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    {!productForm.product_id && (
                      <input
                        placeholder="Nombre"
                        value={productForm.name}
                        onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                        className="flex-1 min-w-[100px] px-2 py-1.5 rounded bg-brand-panel border border-brand-border text-xs"
                      />
                    )}
                    <input
                      type="number" placeholder="Cant." value={productForm.quantity}
                      onChange={(e) => setProductForm({ ...productForm, quantity: e.target.value })}
                      className="w-16 px-2 py-1.5 rounded bg-brand-panel border border-brand-border text-xs"
                    />
                    <input
                      type="number" placeholder="Precio" value={productForm.unit_price}
                      onChange={(e) => setProductForm({ ...productForm, unit_price: e.target.value })}
                      className="w-20 px-2 py-1.5 rounded bg-brand-panel border border-brand-border text-xs"
                    />
                    <button type="button" onClick={addLineItem} className="px-3 py-1.5 bg-gradient-to-r from-brand-violet to-brand-magenta rounded text-xs font-medium">
                      Agregar
                    </button>
                  </div>
                )}
                {lineItems.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {lineItems.map((item, i) => (
                      <div key={i} className="flex justify-between items-center text-xs bg-brand-bg rounded-lg px-3 py-1.5">
                        <span>{item.name} <span className="text-brand-muted">x{item.quantity}</span></span>
                        <div className="flex items-center gap-2">
                          <span className="text-brand-ice font-manrope">{item.currency} {(item.unit_price * item.quantity).toLocaleString()}</span>
                          <button type="button" onClick={() => setLineItems((prev) => prev.filter((_, idx) => idx !== i))} className="text-brand-muted hover:text-red-400">×</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass}>Embudo</label>
                <select
                  value={pipelineIdSel || ''}
                  onChange={(e) => setPipelineIdSel(e.target.value)}
                  className={plainInputClass}
                >
                  {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>

              <div>
                <label className={labelClass}>Facturación</label>
                <select value={facturacion} onChange={(e) => setFacturacion(e.target.value)} className={plainInputClass}>
                  <option value="">Sin especificar</option>
                  {FACTURACION_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>

              <div>
                <label className={labelClass}>Frecuencia de facturación</label>
                <select value={billingFrequency} onChange={(e) => setBillingFrequency(e.target.value)} className={plainInputClass}>
                  <option value="">Sin especificar (no cuenta para MRR)</option>
                  <option value="mensual">Mensual</option>
                  <option value="anual">Anual</option>
                  <option value="unico">Único</option>
                </select>
              </div>

              {isGenericPipeline(pipeline?.name) && (
                <div>
                  <label className={labelClass}>Producto</label>
                  <select
                    value={productLine}
                    onChange={(e) => {
                      const name = e.target.value;
                      setProductLine(name);
                      setHardwareType('');
                      // Deja el producto listo en «Añadir productos» para sumar precio/cantidad sin buscarlo otra vez
                      const p = products.find((pr) => pr.name === name);
                      setProductForm((f) => ({ ...f, product_id: p ? p.id : '', unit_price: p ? (p.price || '') : f.unit_price }));
                    }}
                    className={plainInputClass}
                  >
                    <option value="">Sin especificar</option>
                    {productOptions(products, productLine).map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <p className="text-[11px] text-brand-muted mt-1">Sale del catálogo de Productos: lo que crees allá aparece aquí y cuenta en las métricas.</p>
                </div>
              )}

              {hardwareOptionsFor({ productLine, pipelineName: pipeline?.name }).length > 0 && (
                <div>
                  <label className={labelClass}>Tipo de hardware</label>
                  <select value={hardwareType} onChange={(e) => setHardwareType(e.target.value)} className={plainInputClass}>
                    <option value="">Sin especificar</option>
                    {hardwareOptionsFor({ productLine, pipelineName: pipeline?.name }).map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label className={labelClass}>Etapa del pipeline</label>
                <div className="flex rounded-lg overflow-hidden border border-brand-border">
                  {stages.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => setStageId(s.id)}
                      className={`flex-1 py-2 text-xs font-medium transition ${
                        stageId === s.id
                          ? 'bg-gradient-to-r from-brand-violet to-brand-magenta text-white'
                          : 'bg-brand-bg text-brand-muted hover:text-brand-white'
                      } ${s.id !== stages[0]?.id ? 'border-l border-brand-border' : ''}`}
                      title={s.name}
                    >
                      <span className="block truncate px-1">{s.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <label className={labelClass}>Etiqueta</label>
                <div
                  onClick={() => setTagMenuOpen(true)}
                  className={`${plainInputClass} min-h-[42px] flex flex-wrap gap-1.5 items-center cursor-text`}
                >
                  {selectedTagIds.map((id) => {
                    const t = allTags.find((tg) => tg.id === id);
                    if (!t) return null;
                    return (
                      <span key={id} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-violet/20 text-brand-ice text-xs">
                        {t.name}
                        <button type="button" onClick={(e) => { e.stopPropagation(); toggleTag(id); }} className="hover:text-white">×</button>
                      </span>
                    );
                  })}
                  <input
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onFocus={() => setTagMenuOpen(true)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); createTagFromInput(); } }}
                    placeholder={selectedTagIds.length ? '' : 'Añadir etiquetas'}
                    className="flex-1 min-w-[80px] bg-transparent focus:outline-none text-sm"
                  />
                </div>
                {tagMenuOpen && (
                  <div className="absolute z-10 mt-1 w-full bg-brand-bg border border-brand-border rounded-lg shadow-xl overflow-hidden max-h-40 overflow-y-auto">
                    {allTags.filter((t) => t.name.toLowerCase().includes(tagInput.toLowerCase())).map((t) => (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => toggleTag(t.id)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition flex items-center justify-between"
                      >
                        {t.name}
                        {selectedTagIds.includes(t.id) && <span className="text-brand-violet">✓</span>}
                      </button>
                    ))}
                    {tagInput.trim() && !allTags.some((t) => t.name.toLowerCase() === tagInput.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onClick={createTagFromInput}
                        className="w-full text-left px-3 py-2 text-sm text-brand-ice hover:bg-brand-panel transition flex items-center gap-1.5"
                      >
                        <Plus size={13} /> Crear etiqueta "{tagInput.trim()}"
                      </button>
                    )}
                    <button type="button" onClick={() => setTagMenuOpen(false)} className="w-full text-center px-3 py-1.5 text-xs text-brand-muted hover:bg-brand-panel border-t border-brand-border">
                      Cerrar
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass}>Probabilidad</label>
                <div className="relative">
                  <input
                    type="number" min="0" max="100"
                    value={probability}
                    onChange={(e) => setProbability(e.target.value)}
                    className={`${plainInputClass} font-manrope pr-8`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted text-sm">%</span>
                </div>
              </div>

              <div>
                <label className={labelClass}>Fecha prevista de cierre</label>
                <DateTimePicker
                  value={expectedCloseDate ? new Date(expectedCloseDate).toISOString() : ''}
                  onChange={(v) => setExpectedCloseDate(v ? v.slice(0, 10) : '')}
                  className="w-full"
                />
              </div>

              {customDefs.map((def) => (
                <div key={def.id}>
                  <label className={labelClass}>{def.label}</label>
                  {def.field_type === 'select' ? (
                    <select
                      value={customValues[def.id] || ''}
                      onChange={(e) => setCustomValues({ ...customValues, [def.id]: e.target.value })}
                      className={plainInputClass}
                    >
                      <option value="">—</option>
                      {(def.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      type={def.field_type === 'number' ? 'number' : def.field_type === 'date' ? 'date' : 'text'}
                      value={customValues[def.id] || ''}
                      onChange={(e) => setCustomValues({ ...customValues, [def.id]: e.target.value })}
                      className={plainInputClass}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* ── Columna derecha: persona / organización ── */}
            <div className="space-y-5">
              <div>
                <div className="text-xs font-manrope tracking-wide text-brand-muted uppercase mb-3 pb-2 border-b border-brand-border">
                  Persona
                </div>
                <div className="space-y-3">
                  <div>
                    <label className={labelClass}>Teléfono</label>
                    <input
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+57 300 000 0000"
                      className={`${plainInputClass} font-manrope`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Correo electrónico</label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="nombre@empresa.com"
                      className={plainInputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Cargo</label>
                    <select value={contactPosition} onChange={(e) => setContactPosition(e.target.value)} className={plainInputClass}>
                      <option value="">Sin especificar</option>
                      {POSITION_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>País</label>
                    <select value={contactCountry} onChange={(e) => setContactCountry(e.target.value)} className={plainInputClass}>
                      <option value="">Sin especificar</option>
                      {COUNTRY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-manrope tracking-wide text-brand-muted uppercase mb-3 pb-2 border-b border-brand-border">
                  Organización
                </div>
                <div>
                  <label className={labelClass}>Industria</label>
                  <select value={industry} onChange={(e) => setIndustry(e.target.value)} className={plainInputClass}>
                    <option value="">Sin especificar</option>
                    {INDUSTRY_OPTIONS.map((i) => <option key={i} value={i}>{i}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-brand-border flex-shrink-0">
          <button
            type="button"
            onClick={onImportClick}
            className="px-3 py-2 rounded-full bg-brand-panel border border-brand-border text-xs hover:border-brand-violet transition"
          >
            Importar CSV
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-brand-muted hover:text-brand-white transition">
              Cancelar
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving || !title.trim()}
              className="px-5 py-2 rounded-lg bg-gradient-to-r from-brand-violet to-brand-magenta text-sm font-medium hover:opacity-90 transition disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
