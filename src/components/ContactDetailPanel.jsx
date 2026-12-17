import { useEffect, useState, useRef } from 'react';
import { api } from '../lib/api';
import { Mail, RefreshCw, Phone, X, Pencil, MapPin, Tag as TagIcon, Trash2, Building2, Copy, Check } from 'lucide-react';
import EnrichButtons from './EnrichButtons';
import GmailMessageRow from './GmailMessageRow';
import { useConfirm } from './ConfirmModal';
import { POSITION_OPTIONS, COUNTRY_OPTIONS, INDUSTRY_OPTIONS } from './B2bRecordModal';
import { colorForName } from '../lib/avatar';
import { useOutsideClick } from '../hooks/useOutsideClick';
import EntityHistory from './EntityHistory';

export default function ContactDetailPanel({ contactId, onClose, onDeleted, onSaved, startInEdit }) {
  const confirm = useConfirm();
  const [contact, setContact] = useState(null);
  const [team, setTeam] = useState([]);
  const [ownerEditing, setOwnerEditing] = useState(false);
  const [emails, setEmails] = useState([]);
  const [gmailStatus, setGmailStatus] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [companyQuery, setCompanyQuery] = useState('');
  const [companyResults, setCompanyResults] = useState([]);
  const companyBoxRef = useRef(null);
  useOutsideClick(companyBoxRef, () => setCompanyResults([]), companyResults.length > 0 && !form.company_id);
  const [contactTags, setContactTags] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [customFields, setCustomFields] = useState([]);
  const [customFieldEdits, setCustomFieldEdits] = useState({});
  const [industry, setIndustry] = useState('');
  const [copiedField, setCopiedField] = useState(null);
  const autoEditedRef = useRef(false);

  const load = async () => {
    setLoading(true);
    const [contactData, gs, tags, allTagsList, teamList, cfDefs, cfValues] = await Promise.all([
      api.get(`/api/contacts/${contactId}`),
      api.get('/api/gmail/status'),
      api.get(`/api/tags/for/contact/${contactId}`),
      api.get('/api/tags'),
      api.get('/api/team').catch(() => []),
      api.get('/api/custom-fields?entity_type=contact').catch(() => []),
      api.get(`/api/custom-fields/values/${contactId}`).catch(() => []),
    ]);
    setContact(contactData);
    setGmailStatus(gs);
    setContactTags(tags);
    setAllTags(allTagsList);
    setTeam(teamList);
    // Mismo patrón que ya usa el trato (DealDetail) — antes Contactos tenía la definición
    // de campos personalizados disponible en Configuración, pero nunca los mostraba ni
    // dejaba editarlos acá.
    setCustomFields(cfDefs.map((def) => {
      const existing = cfValues.find((v) => v.field_id === def.id);
      return { field_id: def.id, custom_field_definitions: def, value: existing?.value || '' };
    }));
    const msgs = await api.get(`/api/gmail/messages/contact/${contactId}`).catch(() => []);
    setEmails(msgs);
    setLoading(false);
  };

  useEffect(() => {
    if (contactId) load().catch(console.error);
    setEditing(false);
    autoEditedRef.current = false;
  }, [contactId]);

  useEffect(() => {
    // Permite abrir el panel directo en modo edición (botón de lápiz en la tabla) sin
    // pasar primero por la vista de lectura. Solo se dispara una vez por apertura — si
    // se dejara "siempre que cambie contact", guardar (que recarga el contacto) volvería
    // a meter en modo edición después de guardar.
    if (startInEdit && contact && !loading && !autoEditedRef.current) {
      autoEditedRef.current = true;
      startEdit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact, loading]);

  useEffect(() => {
    if (!companyQuery.trim()) { setCompanyResults([]); return; }
    const t = setTimeout(() => {
      api.get(`/api/companies?search=${encodeURIComponent(companyQuery.trim())}&limit=5`)
        .then((res) => setCompanyResults(res.data || []))
        .catch(() => setCompanyResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [companyQuery]);

  const startEdit = () => {
    setForm({
      first_name: contact.first_name || '',
      last_name: contact.last_name || '',
      email: contact.email || '',
      phone: contact.phone || '',
      country: contact.country || '',
      position: contact.position || '',
      company_id: contact.company_id || '',
      owner_id: contact.owner_id || '',
      cedula: contact.cedula || '',
      zone: contact.zone || '',
    });
    setIndustry(contact.companies?.industry || '');
    setCustomFieldEdits(Object.fromEntries(customFields.map((f) => [f.field_id, f.value || ''])));
    setCompanyQuery(contact.companies?.name || '');
    setSaveError('');
    setEditing(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      // Si hay empresa asociada y la industria cambió, se guarda en la empresa (no en el
      // contacto) — mismo comportamiento que "Añadir persona".
      if (form.company_id && industry !== (contact.companies?.industry || '')) {
        await api.patch(`/api/companies/${form.company_id}`, { industry: industry || null });
      }
      const updated = await api.patch(`/api/contacts/${contactId}`, form);
      // Solo se guardan los campos personalizados que realmente cambiaron.
      const changedFields = customFields.filter((f) => (customFieldEdits[f.field_id] ?? '') !== (f.value || ''));
      await Promise.all(
        changedFields.map((f) => api.put(`/api/custom-fields/values/${contactId}`, { field_id: f.field_id, value: customFieldEdits[f.field_id] }))
      );
      setContact({ ...contact, ...updated });
      setEditing(false);
      load();
      onSaved?.();
    } catch (err) {
      setSaveError(err.message || 'No se pudo guardar.');
    }
    setSaving(false);
  };

  const syncEmails = async () => {
    if (!contact?.email) return;
    setSyncing(true);
    try {
      const result = await api.post(`/api/gmail/sync/contact/${contactId}`, { email: contact.email });
      const msgs = await api.get(`/api/gmail/messages/contact/${contactId}`);
      setEmails(msgs);
      if (result.stale_accounts?.length) {
        alert(`Listo, pero tu conexión con ${result.stale_accounts.join(', ')} venció — reconéctala en Mi Perfil para que también se busque ahí.`);
      }
    } catch (err) {
      alert((err.message || 'Error sincronizando correos').includes('venció') ? err.message : 'No se pudo sincronizar: ' + (err.message || 'error desconocido'));
    }
    setSyncing(false);
  };

  const deleteContact = async () => {
    const name = `${contact.first_name} ${contact.last_name || ''}`.trim();
    const ok = await confirm({
      title: 'Eliminar contacto',
      message: `¿Eliminar a "${name}"? Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
    });
    if (!ok) return;
    try {
      await api.delete(`/api/contacts/${contactId}`);
      (onDeleted || onClose)();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar el contacto (puede tener tratos vinculados).');
    }
  };

  const toggleTag = async (tag) => {
    const has = contactTags.some((t) => t.id === tag.id);
    if (has) {
      await api.delete(`/api/tags/${tag.id}/detach`, { entity_type: 'contact', entity_id: contactId });
      setContactTags((prev) => prev.filter((t) => t.id !== tag.id));
    } else {
      await api.post(`/api/tags/${tag.id}/attach`, { entity_type: 'contact', entity_id: contactId });
      setContactTags((prev) => [...prev, tag]);
    }
  };

  const createAndAttachTag = async (name) => {
    const existing = allTags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    const tag = existing || await api.post('/api/tags', { name });
    if (!existing) setAllTags((prev) => [...prev, tag]);
    await api.post(`/api/tags/${tag.id}/attach`, { entity_type: 'contact', entity_id: contactId });
    setContactTags((prev) => [...prev, tag]);
    setTagInput('');
    setTagPickerOpen(false);
  };

  const copyToClipboard = async (text, field) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const saveOwner = async (ownerId) => {
    setOwnerEditing(false);
    const updated = await api.patch(`/api/contacts/${contactId}`, { owner_id: ownerId });
    setContact((c) => ({ ...c, ...updated, team_members: team.find((m) => m.id === ownerId) || null }));
    onSaved?.();
  };

  if (!contactId) return null;

  const inputClass = 'w-full px-3 py-2 rounded-lg bg-brand-bg border border-brand-border text-sm focus:outline-none focus:border-brand-violet';
  const labelClass = 'block text-xs text-brand-muted mb-1.5';
  const fullName = contact ? `${contact.first_name || ''} ${contact.last_name || ''}`.trim() : '';
  const initials = fullName.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  // Editar contacto se muestra como modal centrado de 2 columnas — misma estructura y
  // estilo que "Añadir persona" (AddContactModal), en vez del formulario angosto de una
  // columna que tenía antes dentro del panel lateral.
  if (editing && contact) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/60 overlay-in" onClick={() => setEditing(false)} />
        <div className="relative w-full max-w-2xl max-h-[90vh] bg-brand-panel border border-brand-border rounded-2xl shadow-2xl flex flex-col overflow-hidden modal-in">
          <div className="flex items-center justify-between px-6 py-4 border-b border-brand-border flex-shrink-0">
            <h2 className="font-headline text-lg font-semibold">Editar contacto</h2>
            <button onClick={() => setEditing(false)} className="text-brand-muted hover:text-brand-white"><X size={20} /></button>
          </div>

          <form onSubmit={save} className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
            {saveError && <div className="md:col-span-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{saveError}</div>}

            <div className="space-y-4">
              <div>
                <label className={labelClass}>Email <span className="text-red-400">*</span></label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Nombre</label>
                <input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className={inputClass} required />
              </div>
              <div>
                <label className={labelClass}>Apellido</label>
                <input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Cédula</label>
                <input value={form.cedula} onChange={(e) => setForm({ ...form, cedula: e.target.value })} placeholder="8-888-8888" className={inputClass} />
              </div>

              <div className="relative" ref={companyBoxRef}>
                <label className={labelClass}>Organización</label>
                <div className="relative">
                  <Building2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-muted" />
                  <input
                    value={companyQuery}
                    onChange={(e) => { setCompanyQuery(e.target.value); setForm({ ...form, company_id: '' }); }}
                    placeholder="Buscar o crear empresa..."
                    className={`${inputClass} pl-9`}
                  />
                </div>
                {companyResults.length > 0 && !form.company_id && (
                  <div className="absolute z-10 mt-1 w-full bg-brand-bg border border-brand-border rounded-lg shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                    {companyResults.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => { setForm({ ...form, company_id: c.id }); setCompanyQuery(c.name); setIndustry(c.industry || ''); setCompanyResults([]); }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass}>Teléfono</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={`${inputClass} font-manrope`} placeholder="+57 300 000 0000" />
              </div>

              <div>
                <label className={labelClass}>Cargo</label>
                <select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} className={inputClass}>
                  <option value="">Sin especificar</option>
                  {POSITION_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className={labelClass}>Industria</label>
                <select value={industry} onChange={(e) => setIndustry(e.target.value)} className={inputClass}>
                  <option value="">Sin especificar</option>
                  {INDUSTRY_OPTIONS.map((i) => <option key={i} value={i}>{i}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>País</label>
                <select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className={inputClass}>
                  <option value="">Sin especificar</option>
                  {COUNTRY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className={labelClass}>Zona</label>
                <input value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} placeholder="Ej. Multiplaza, Panama City" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Propietario</label>
                <select value={form.owner_id} onChange={(e) => setForm({ ...form, owner_id: e.target.value })} className={inputClass}>
                  <option value="">Sin asignar</option>
                  {team.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                </select>
              </div>
            </div>

            {/* Campos personalizados — la definición ya existía en Configuración → Campos
                personalizados, pero acá nunca se mostraban ni se podían editar. */}
            <div className="md:col-span-2 pt-2 border-t border-brand-border">
              <div className="flex items-center justify-between mb-3 mt-3">
                <label className={`${labelClass} mb-0`}>Campos personalizados</label>
                <a href="/settings?seccion=campos" className="text-xs text-brand-muted hover:text-brand-ice transition">+ Campo</a>
              </div>
              {customFields.length === 0 ? (
                <p className="text-xs text-brand-muted">Sin campos personalizados para Contactos todavía.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
                  {customFields.map((f) => (
                    <div key={f.field_id}>
                      <label className={labelClass}>{f.custom_field_definitions?.label}</label>
                      <input
                        value={customFieldEdits[f.field_id] ?? ''}
                        onChange={(e) => setCustomFieldEdits((prev) => ({ ...prev, [f.field_id]: e.target.value }))}
                        className={inputClass}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>

          <div className="flex justify-end gap-2 px-6 py-4 border-t border-brand-border flex-shrink-0">
            <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg text-sm text-brand-muted hover:text-brand-white transition">Cancelar</button>
            <button onClick={save} disabled={saving} className="px-5 py-2 rounded-lg bg-gradient-to-r from-brand-violet to-brand-magenta text-sm font-medium disabled:opacity-50">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60 overlay-in" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-brand-panel border-l border-brand-border h-full overflow-y-auto" style={{ animation: 'slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)' }}>
        {loading || !contact ? (
          <div className="p-6 text-brand-muted">Cargando...</div>
        ) : (
          <>
            <div className="relative bg-gradient-to-br from-brand-violet/15 via-brand-panel to-brand-panel border-b border-brand-border p-6">
              <div className="flex items-start justify-between">
                <div className="flex gap-4 min-w-0">
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center text-lg font-manrope font-semibold flex-shrink-0 shadow-lg"
                    style={{ background: `linear-gradient(135deg, ${colorForName(fullName)}, ${colorForName(fullName)}99)`, boxShadow: `0 8px 20px -4px ${colorForName(fullName)}55` }}
                  >
                    {initials || '?'}
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <h2 className="font-headline text-xl font-semibold truncate">{fullName || 'Sin nombre'}</h2>
                    {(contact.position || contact.companies?.name) && (
                      <div className="text-sm text-brand-muted truncate mt-0.5" title={[contact.position, contact.companies?.name].filter(Boolean).join(' · ')}>
                        {contact.position}{contact.position && contact.companies?.name && <span className="text-brand-violet mx-1">·</span>}{contact.companies?.name}
                      </div>
                    )}
                    <div className="relative inline-block mt-2">
                      <button onClick={() => setOwnerEditing((v) => !v)} className="flex items-center gap-1.5 text-xs bg-brand-bg/80 border border-brand-border rounded-full px-2.5 py-1 hover:border-brand-violet transition">
                        <span className="text-brand-muted">Dueño:</span>
                        <span className="text-brand-ice font-medium">{contact.team_members?.full_name || 'Sin asignar'}</span>
                      </button>
                      {ownerEditing && (
                        <div className="absolute left-0 mt-1.5 w-52 bg-brand-bg border border-brand-border rounded-lg shadow-xl dropdown-in z-20 overflow-hidden max-h-52 overflow-y-auto">
                          {team.map((m) => (
                            <button
                              key={m.id}
                              onClick={() => saveOwner(m.id)}
                              className={`w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition flex items-center justify-between ${m.id === contact.owner_id ? 'text-brand-ice' : 'text-brand-white'}`}
                            >
                              {m.full_name}
                              {m.id === contact.owner_id && <span className="text-brand-violet">✓</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={startEdit} className="icon-btn p-2 rounded-lg text-brand-muted hover:text-brand-ice hover:bg-brand-bg/60" title="Editar">
                    <Pencil size={16} />
                  </button>
                  <button onClick={deleteContact} className="icon-btn p-2 rounded-lg text-brand-muted hover:text-red-300 hover:bg-brand-bg/60" title="Eliminar">
                    <Trash2 size={16} />
                  </button>
                  <button onClick={onClose} className="p-2 rounded-lg text-brand-muted hover:text-brand-white hover:bg-brand-bg/60">
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mt-5">
                {contact.email && (
                  <div className="flex items-center gap-1 bg-brand-bg/80 border border-brand-border rounded-full pl-3 pr-1 py-1 hover:border-brand-violet transition">
                    <a href={`mailto:${contact.email}`} className="flex items-center gap-1.5 text-xs hover:text-brand-ice transition">
                      <Mail size={12} /> {contact.email}
                    </a>
                    <button
                      onClick={() => copyToClipboard(contact.email, 'email')}
                      title="Copiar email"
                      className="w-5 h-5 flex items-center justify-center rounded-full text-brand-muted hover:text-brand-ice hover:bg-brand-panel transition"
                    >
                      {copiedField === 'email' ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                    </button>
                  </div>
                )}
                {contact.phone && (
                  <div className="flex items-center gap-1 bg-brand-bg/80 border border-brand-border rounded-full pl-3 pr-1 py-1 hover:border-brand-violet transition">
                    <a href={`tel:${contact.phone}`} className="flex items-center gap-1.5 text-xs hover:text-brand-ice transition">
                      <Phone size={12} /> {contact.phone}
                    </a>
                    <button
                      onClick={() => copyToClipboard(contact.phone, 'phone')}
                      title="Copiar teléfono"
                      className="w-5 h-5 flex items-center justify-center rounded-full text-brand-muted hover:text-brand-ice hover:bg-brand-panel transition"
                    >
                      {copiedField === 'phone' ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                    </button>
                  </div>
                )}
                {contact.country && (
                  <span className="flex items-center gap-1.5 text-xs bg-brand-bg/80 border border-brand-border rounded-full px-3 py-1.5 text-brand-muted">
                    <MapPin size={12} /> {contact.country}
                  </span>
                )}
              </div>

              <div className="mt-4">
                <EnrichButtons entityType="contacts" entityId={contact.id} onEnriched={(updated) => setContact((c) => ({ ...c, ...updated }))} />
              </div>

              <div className="mt-4 relative">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {contactTags.map((tag) => (
                    <span key={tag.id} className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-brand-violet/15 text-brand-ice border border-brand-violet/20">
                      <TagIcon size={10} /> {tag.name}
                    </span>
                  ))}
                  <button onClick={() => setTagPickerOpen((v) => !v)} className="flex items-center gap-1 text-xs text-brand-muted hover:text-brand-ice transition px-1">
                    + Añadir a lista
                  </button>
                </div>
                {tagPickerOpen && (
                  <div className="absolute z-20 mt-1.5 w-56 bg-brand-bg border border-brand-border rounded-lg shadow-xl dropdown-in overflow-hidden">
                    <input
                      autoFocus value={tagInput} onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && tagInput.trim()) createAndAttachTag(tagInput.trim()); }}
                      placeholder="Buscar o crear lista..."
                      className="w-full px-3 py-2 text-sm bg-transparent border-b border-brand-border focus:outline-none"
                    />
                    <div className="max-h-40 overflow-y-auto">
                      {allTags.filter((t) => t.name.toLowerCase().includes(tagInput.toLowerCase())).map((t) => (
                        <button
                          key={t.id}
                          onClick={() => toggleTag(t)}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition flex items-center justify-between"
                        >
                          {t.name}
                          {contactTags.some((ct) => ct.id === t.id) && <span className="text-brand-violet">✓</span>}
                        </button>
                      ))}
                      {tagInput.trim() && !allTags.some((t) => t.name.toLowerCase() === tagInput.trim().toLowerCase()) && (
                        <button
                          onClick={() => createAndAttachTag(tagInput.trim())}
                          className="w-full text-left px-3 py-2 text-sm text-brand-ice hover:bg-brand-panel transition border-t border-brand-border"
                        >
                          + Crear lista "{tagInput.trim()}"
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 font-manrope font-medium text-sm">
                  <span className="w-7 h-7 rounded-lg bg-brand-violet/10 flex items-center justify-center">
                    <Mail size={13} className="text-brand-ice" />
                  </span>
                  Correos (Gmail)
                </div>
                {gmailStatus?.connected && contact.email && (
                  <button
                    onClick={syncEmails}
                    disabled={syncing}
                    className="flex items-center gap-1.5 text-xs text-brand-ice hover:underline disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
                    {syncing ? 'Sincronizando...' : 'Sincronizar'}
                  </button>
                )}
              </div>

              {!gmailStatus?.connected && (
                <div className="text-xs text-brand-muted bg-brand-bg border border-dashed border-brand-border rounded-xl p-4 text-center">
                  Conecta tu Gmail en Mi Perfil para ver el historial de correos con este contacto.
                </div>
              )}

              {gmailStatus?.connected && !contact.email && (
                <div className="text-xs text-brand-muted bg-brand-bg border border-dashed border-brand-border rounded-xl p-4 text-center">
                  Este contacto no tiene email registrado — no se puede sincronizar.
                </div>
              )}

              <div className="space-y-2 mt-2">
                {emails.map((e, i) => <GmailMessageRow key={e.id} message={e} index={i} />)}
                {gmailStatus?.connected && contact.email && emails.length === 0 && (
                  <div className="flex items-center gap-2 text-brand-muted text-xs py-3 px-3.5 border border-brand-border rounded-xl bg-brand-bg/50">
                    <Mail size={14} className="text-brand-border flex-shrink-0" />
                    Sin correos sincronizados todavía — dale a "Sincronizar" arriba.
                  </div>
                )}
              </div>
            </div>
            <div className="p-6 border-t border-brand-border">
              <EntityHistory entityType="contact" entityId={contactId} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
