import { SkeletonPage } from '../components/Skeleton';
import HistoryEntry from '../components/HistoryEntry';
import { useAuth } from '../hooks/useAuth';
import { canAccessPath } from '../lib/permissions';
import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../lib/api';
import DealFormResponses from '../components/DealFormResponses';
import { safeUrl } from '../lib/safeUrl';
import Money from '../components/Money';
import { LOST_REASONS } from '../lib/lostReasons';
import { formatDay, parseDay } from '../lib/dateOnly';
import { useConfirm } from '../components/ConfirmModal';
import { suspiciousUsdValue, suspiciousMessage } from '../lib/valueSanity';
import { useOutsideClick } from '../hooks/useOutsideClick';
import { FACTURACION_OPTIONS, isGenericPipeline } from '../components/B2bRecordModal';
import { hardwareOptionsFor, productOptions, useProductCatalog } from '../lib/productCatalog';
import { InvoiceDetailModal } from './Invoicing';
import DateTimePicker from '../components/DateTimePicker';
import ProductsModal from '../components/ProductsModal';
import ContactDetailPanel from '../components/ContactDetailPanel';
import GmailMessageRow from '../components/GmailMessageRow';
import {
  ChevronLeft, ChevronDown, MoreHorizontal, Tag as TagIcon, Calendar, Building2, User,
  Plus, X, Mail, Phone, Video, StickyNote, FileText as FileTextIcon, Paperclip,
  Pencil, Trash2, RefreshCcw, HardDrive, Search, TrendingUp, Clock3, CalendarClock, Target,
} from 'lucide-react';

const CURRENCIES = ['USD', 'COP', 'MXN', 'PYG', 'DOP', 'EUR'];

const ACTIVITY_TYPES = [
  { key: 'email', label: 'Email', icon: Mail },
  { key: 'followup', label: 'Follow up', icon: RefreshCcw },
  { key: 'llamada', label: 'Llamada', icon: Phone },
  { key: 'nota', label: 'Nota', icon: StickyNote },
  { key: 'reunion', label: 'Reunión', icon: Video },
  { key: 'tarea', label: 'Tarea', icon: FileTextIcon },
  { key: 'whatsapp', label: 'WhatsApp', icon: Phone },
];

function initials(name) {
  if (!name) return '?';
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

// Suma cuántos días pasó el deal en cada etapa, a partir del historial de cambios.
function computeStageDays(deal) {
  if (!deal) return {};
  const history = [...(deal.history || [])].sort((a, b) => new Date(a.changed_at) - new Date(b.changed_at));
  const entries = [];
  if (history.length) {
    entries.push({ stage_id: history[0].from_stage_id || deal.stage_id, at: deal.created_at });
  } else {
    entries.push({ stage_id: deal.stage_id, at: deal.created_at });
  }
  history.forEach((h) => entries.push({ stage_id: h.to_stage_id, at: h.changed_at }));

  const totals = {};
  for (let i = 0; i < entries.length; i++) {
    const start = new Date(entries[i].at).getTime();
    const end = entries[i + 1] ? new Date(entries[i + 1].at).getTime() : Date.now();
    const days = Math.max(0, Math.round((end - start) / 86400000));
    totals[entries[i].stage_id] = (totals[entries[i].stage_id] || 0) + days;
  }
  return totals;
}

// Fila etiqueta / valor del panel «Resumen»: al pasar el mouse se ve el lápiz; al hacer clic se edita.
function FieldRow({ label, value, onClick, title, empty = false, children }) {
  return (
    <button type="button" onClick={onClick} title={title} className="group w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 -mx-2.5 text-left hover:bg-brand-bg/80 transition">
      <span className="text-xs text-brand-muted flex-shrink-0">{label}</span>
      <span className={`relative flex items-center justify-end gap-2 text-sm min-w-0 ${empty ? 'text-brand-muted' : 'text-brand-white'}`}>
        <Pencil size={11} className="absolute -left-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-60 transition" />
        {children ? children : <span className="truncate">{value}</span>}
      </span>
    </button>
  );
}

// Indicador de la franja superior del trato (solo lectura).
function Kpi({ icon: Icon, label, value, sub, tone = 'text-brand-white' }) {
  return (
    <div className="rounded-xl border border-brand-border bg-brand-panel/50 px-3.5 py-2.5 min-w-0">
      <div className="flex items-center gap-1.5 text-[10px] font-manrope uppercase tracking-wide text-brand-muted mb-1"><Icon size={11} />{label}</div>
      <div className={`font-headline text-lg font-semibold leading-tight truncate ${tone}`}>{value}</div>
      {sub && <div className="text-[11px] text-brand-muted truncate mt-0.5">{sub}</div>}
    </div>
  );
}

export default function DealDetail() {
  const { profile } = useAuth();
  const canSeeInvoices = canAccessPath(profile?.role, '/invoicing', profile?.blocked_pages);
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { products: catalog } = useProductCatalog(); // «Producto» sale del catálogo, no de una lista fija
  const [rates, setRates] = useState({});
  useEffect(() => {
    api.get('/api/exchange-rates')
      .then((r) => setRates(Object.fromEntries((Array.isArray(r) ? r : []).map((x) => [x.currency, Number(x.rate_to_usd)]))))
      .catch(() => setRates({}));
  }, []);

  const [deal, setDeal] = useState(null);
  const [pipelines, setPipelines] = useState([]);
  const [lineItems, setLineItems] = useState([]);
  const [activities, setActivities] = useState([]);
  const [customFields, setCustomFields] = useState([]);
  const [products, setProducts] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [team, setTeam] = useState([]);
  const [ownerEditing, setOwnerEditing] = useState(false);
  const [gmailStatus, setGmailStatus] = useState(null);
  const [gmailMessages, setGmailMessages] = useState([]);
  const [gmailSyncing, setGmailSyncing] = useState(false);
  const [calcomStatus, setCalcomStatus] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [dealInvoices, setDealInvoices] = useState([]);
  const [dealFiles, setDealFiles] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [driveFiles, setDriveFiles] = useState([]);
  const [driveQuery, setDriveQuery] = useState('');
  const [driveResults, setDriveResults] = useState([]);
  const [driveSearching, setDriveSearching] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [dealDocs, setDealDocs] = useState([]);
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(null);
  const [invoiceForm, setInvoiceForm] = useState({ invoice_number: '', currency: 'USD', due_date: '', description: '', amount: '' });
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [optionsOpen, setOptionsOpen] = useState(false);

  // ?tab=respuestas abre directo esa pestaña (p. ej. desde el distintivo «Respondió» del Pipeline).
  const [tab, setTab] = useState(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('tab')) || 'notas');
  const [formResponses, setFormResponses] = useState(null);
  const [formFieldIds, setFormFieldIds] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('todo');
  const [pipelinePopoverOpen, setPipelinePopoverOpen] = useState(false);
  const [pipelineSel, setPipelineSel] = useState(null);
  const [stageSel, setStageSel] = useState(null);
  const [savingPipeline, setSavingPipeline] = useState(false);

  const [noteText, setNoteText] = useState('');
  const [noteMentionQuery, setNoteMentionQuery] = useState(null);
  const [activityForm, setActivityForm] = useState({ type: 'llamada', title: '', due_date: '' });
  const [activityCalendarWarning, setActivityCalendarWarning] = useState('');
  const [activityError, setActivityError] = useState('');
  const [editingActivityId, setEditingActivityId] = useState(null);
  const [editActivityForm, setEditActivityForm] = useState({ type: 'llamada', title: '', due_date: '' });

  const [showAddProduct, setShowAddProduct] = useState(false);

  const [probEditing, setProbEditing] = useState(false);
  const [probValue, setProbValue] = useState(0);
  const [facturacionEditing, setFacturacionEditing] = useState(false);
  const [facturacionValue, setFacturacionValue] = useState('');
  const [billingFrequencyEditing, setBillingFrequencyEditing] = useState(false);
  const [billingFrequencyValue, setBillingFrequencyValue] = useState('mensual');
  const [hardwareEditing, setHardwareEditing] = useState(false);
  const [hardwareValue, setHardwareValue] = useState('');
  const [productLineEditing, setProductLineEditing] = useState(false);
  const [productLineValue, setProductLineValue] = useState('');
  const [valueEditing, setValueEditing] = useState(false);
  const [titleEditing, setTitleEditing] = useState(false);
  const [titleEdit, setTitleEdit] = useState('');
  const [viewingContactId, setViewingContactId] = useState(null);
  const [valueEdit, setValueEdit] = useState(0);
  const [currencyEdit, setCurrencyEdit] = useState('USD');
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [taskForm, setTaskForm] = useState({ title: '', due_date: '' });
  const [showTaskForm, setShowTaskForm] = useState(false);

  const [companyEditing, setCompanyEditing] = useState(false);
  const [companyQuery, setCompanyQuery] = useState('');
  const [companyResults, setCompanyResults] = useState([]);
  const [selectedCompanyPick, setSelectedCompanyPick] = useState(null);
  const companyBoxRef = useRef(null);
  useOutsideClick(companyBoxRef, () => setCompanyResults([]), companyEditing && companyResults.length > 0);
  const [contactEditing, setContactEditing] = useState(false);
  const [contactQuery, setContactQuery] = useState('');
  const [contactResults, setContactResults] = useState([]);
  const [extraContacts, setExtraContacts] = useState([]);
  const [addingContact, setAddingContact] = useState(false);
  const [extraContactQuery, setExtraContactQuery] = useState('');
  const [extraContactResults, setExtraContactResults] = useState([]);
  const extraContactBoxRef = useRef(null);
  useOutsideClick(extraContactBoxRef, () => setExtraContactResults([]), extraContactResults.length > 0);
  const [selectedContactPick, setSelectedContactPick] = useState(null);
  const contactBoxRef = useRef(null);

  // Movido aquí desde más abajo (después del "if (loading || !deal) return") — un hook
  // declarado después de un return condicional se salta en el primer render (mientras
  // loading=true) y aparece en el siguiente, lo que rompe el orden de hooks de React y
  // tira el error #310 ("Rendered fewer hooks than expected") en TODOS los tratos, no
  // solo en éste — simplemente no se había topado con ese caso todavía.
  const noteMentionResults = noteMentionQuery !== null
    ? team.filter((m) => m.full_name.toLowerCase().includes(noteMentionQuery.toLowerCase())).slice(0, 5)
    : [];
  const noteMentionBoxRef = useRef(null);
  useOutsideClick(noteMentionBoxRef, () => setNoteMentionQuery(null), noteMentionResults.length > 0);
  useOutsideClick(contactBoxRef, () => setContactResults([]), contactEditing && contactResults.length > 0);

  // Datos "globales" que casi nunca cambian dentro de una sesión — se piden UNA sola vez
  // por trato abierto, no en cada guardado. Antes se repetían las 9 llamadas completas
  // cada vez que guardabas cualquier cosa (título, valor, dueño, etiqueta, actividad...),
  // lo cual hacía sentir todo el CRM más lento de lo necesario.
  const loadStatic = async () => {
    const [defs, prods, pls, tags, teamList] = await Promise.all([
      api.get('/api/custom-fields?entity_type=deal'),
      api.get('/api/products?active=true'),
      api.get('/api/pipelines'),
      api.get('/api/tags'),
      api.get('/api/team').catch(() => []),
    ]);
    setProducts(prods);
    setPipelines(pls);
    setAllTags(tags);
    setTeam(teamList);
    return defs;
  };

  // Solo lo propio de ESTE trato — esto sí hay que refrescar después de cada guardado.
  const loadDeal = async (defs) => {
    const [dealData, items, acts, values, formResp] = await Promise.all([
      api.get(`/api/deals/${id}`),
      api.get(`/api/deals/${id}/line-items`),
      api.get(`/api/activities/for/deal/${id}`),
      api.get(`/api/custom-fields/values/${id}`),
      // Respuestas de formularios: un extra, si falla el trato se ve igual.
      api.get(`/api/deals/${id}/form-responses`).catch(() => ({ submissions: [], form_field_ids: [] })),
    ]);
    setFormResponses(formResp?.submissions || []);
    setFormFieldIds(formResp?.form_field_ids || []);
    setDeal(dealData);
    setLineItems(items);
    setActivities(acts);
    setCustomFields(defs.map((def) => {
      const existing = values.find((v) => v.field_id === def.id);
      return { field_id: def.id, custom_field_definitions: def, value: existing?.value || '' };
    }));
    setProbValue(dealData.probability || 0);
    return dealData;
  };

  const load = async () => {
    setLoading(true);
    const defs = await loadStatic();
    const dealData = await loadDeal(defs);
    setLoading(false);

    api.get('/api/gmail/status').then(setGmailStatus).catch(() => setGmailStatus({ connected: false }));
    api.get('/api/calcom/status').then(setCalcomStatus).catch(() => setCalcomStatus({ connected: false }));
    api.get(`/api/deals/${id}/contacts`).then(setExtraContacts).catch(() => setExtraContacts([]));
    if (dealData.contact_id) {
      api.get(`/api/gmail/messages/deal/${id}`).then(setGmailMessages).catch(() => setGmailMessages([]));
    }
  };

  // Refresco liviano tras guardar algo en el trato — reutiliza las definiciones de campos
  // personalizados ya cargadas, sin volver a pedir pipelines/productos/etiquetas/equipo.
  const refreshDeal = () => loadDeal(customFields.map((cf) => cf.custom_field_definitions));
  // Las preguntas de los formularios (Bit Music, Bitwifi…) solo aparecen en «Detalles» si este trato
  // tiene respuesta; vacías eran 19 filas de ruido en todos los tratos. Las respuestas completas
  // están en la pestaña «Respuestas».
  const visibleCustomFields = customFields.filter((f) => !formFieldIds.includes(f.field_id) || (f.value && String(f.value).trim() !== ''));

  useEffect(() => { load().catch((err) => { setLoadError(err.message || 'No se pudo cargar el trato.'); setLoading(false); }); }, [id]);

  useEffect(() => {
    if (tab === 'reuniones' && calcomStatus?.connected) {
      api.get('/api/calcom/bookings').then((data) => {
        const email = deal?.contacts?.email;
        setBookings(email ? data.filter((b) => b.attendees?.includes(email)) : data);
      }).catch(() => setBookings([]));
    }
    if (tab === 'factura' && canSeeInvoices) {
      api.get(`/api/invoices?deal_id=${id}`).then(setDealInvoices).catch(() => setDealInvoices([]));
    }
    if (tab === 'archivos') {
      api.get(`/api/deal-files?deal_id=${id}`).then(setDealFiles).catch(() => setDealFiles([]));
      api.get(`/api/drive/deal/${id}`).then(setDriveFiles).catch(() => setDriveFiles([]));
    }
    if (tab === 'documentos') {
      api.get(`/api/documents/tree?deal_id=${id}`).then(setDealDocs).catch(() => setDealDocs([]));
    }
  }, [tab, calcomStatus, deal, id]);

  useEffect(() => {
    if (!companyEditing || selectedCompanyPick || !companyQuery.trim()) { setCompanyResults([]); return; }
    const t = setTimeout(() => {
      api.get(`/api/companies?search=${encodeURIComponent(companyQuery.trim())}&limit=5`)
        .then((res) => setCompanyResults(res.data || []))
        .catch(() => setCompanyResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [companyQuery, companyEditing, selectedCompanyPick]);

  useEffect(() => {
    if (!contactEditing || selectedContactPick || !contactQuery.trim()) { setContactResults([]); return; }
    const t = setTimeout(() => {
      api.get(`/api/contacts?search=${encodeURIComponent(contactQuery.trim())}&limit=5`)
        .then((res) => setContactResults(res.data || []))
        .catch(() => setContactResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [contactQuery, contactEditing, selectedContactPick]);

  useEffect(() => {
    if (!addingContact || !extraContactQuery.trim()) { setExtraContactResults([]); return; }
    const t = setTimeout(() => {
      api.get(`/api/contacts?search=${encodeURIComponent(extraContactQuery.trim())}&limit=5`)
        .then((res) => setExtraContactResults(res.data || []))
        .catch(() => setExtraContactResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [extraContactQuery, addingContact]);

  const addExtraContact = async (contact) => {
    const linked = await api.post(`/api/deals/${id}/contacts`, { contact_id: contact.id });
    setExtraContacts((prev) => [...prev, linked]);
    setAddingContact(false);
    setExtraContactQuery('');
    setExtraContactResults([]);
  };

  const removeExtraContact = async (linkId) => {
    await api.delete(`/api/deals/${id}/contacts/${linkId}`);
    setExtraContacts((prev) => prev.filter((c) => c.id !== linkId));
  };

  const [showLostModal, setShowLostModal] = useState(false);
  const [lostReason, setLostReason] = useState('');
  const [lostReasonOther, setLostReasonOther] = useState('');
  const [losingDeal, setLosingDeal] = useState(false);

  if (loadError) return <div className="text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-4">{loadError}</div>;
  if (loading || !deal) return <SkeletonPage />;

  const pipeline = pipelines.find((p) => p.id === deal.pipeline_id);
  const stages = pipeline ? [...pipeline.pipeline_stages].sort((a, b) => a.position - b.position) : [];
  const stageDays = computeStageDays(deal);
  const contactName = deal.contacts ? `${deal.contacts.first_name || ''} ${deal.contacts.last_name || ''}`.trim() : null;

  const changeStage = async (stageId) => {
    if (deal.status !== 'abierto' || stageId === deal.stage_id) return;
    await api.patch(`/api/deals/${id}/stage`, { stage_id: stageId });
    refreshDeal();
  };

  const markWon = async () => { await api.post(`/api/deals/${id}/win`, {}); refreshDeal(); };

  const openPipelinePopover = () => {
    setPipelineSel(deal.pipeline_id);
    const p = pipelines.find((pl) => pl.id === deal.pipeline_id);
    setStageSel(deal.stage_id);
    setPipelinePopoverOpen(true);
  };

  const savePipelineChange = async () => {
    setSavingPipeline(true);
    if (pipelineSel !== deal.pipeline_id) {
      await api.patch(`/api/deals/${id}`, { pipeline_id: pipelineSel });
    }
    if (stageSel !== deal.stage_id) {
      await api.patch(`/api/deals/${id}/stage`, { stage_id: stageSel });
    }
    setSavingPipeline(false);
    setPipelinePopoverOpen(false);
    refreshDeal();
  };

  const confirmMarkLost = async () => {
    const reason = lostReason === 'Otro' ? lostReasonOther.trim() : lostReason;
    setLosingDeal(true);
    try {
      await api.post(`/api/deals/${id}/lose`, { reason });
      setShowLostModal(false);
      setLostReason('');
      setLostReasonOther('');
      refreshDeal();
    } finally {
      setLosingDeal(false);
    }
  };

  const reopenDeal = async () => {
    const ok = await confirm({
      title: 'Reabrir trato',
      message: '¿Reabrir este trato? Vuelve a "abierto" en la misma etapa donde estaba.',
      confirmLabel: 'Reabrir',
      danger: false,
    });
    if (!ok) return;
    await api.post(`/api/deals/${id}/reopen`, {});
    refreshDeal();
  };

  const deleteDeal = async () => {
    const ok = await confirm({
      title: 'Eliminar trato',
      message: `¿Eliminar el trato "${deal.title}"? Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
    });
    if (!ok) return;
    await api.delete(`/api/deals/${id}`);
    navigate('/deals');
  };

  const onNoteTextChange = (e) => {
    const value = e.target.value;
    setNoteText(value);
    const cursor = e.target.selectionStart;
    const beforeCursor = value.slice(0, cursor);
    const match = beforeCursor.match(/@([a-zA-ZÀ-ÿ]*)$/);
    setNoteMentionQuery(match ? match[1] : null);
  };

  const insertNoteMention = (member) => {
    const beforeMention = noteText.replace(/@([a-zA-ZÀ-ÿ]*)$/, '');
    setNoteText(`${beforeMention}@${member.full_name} `);
    setNoteMentionQuery(null);
  };

  const addNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await api.post('/api/activities', { entity_type: 'deal', entity_id: id, type: 'nota', summary: noteText, title: noteText.slice(0, 60) });
    setNoteText('');
    setNoteMentionQuery(null);
    refreshDeal();
  };

  const addActivity = async (e) => {
    e.preventDefault();
    if (!activityForm.title.trim()) return;
    setActivityError('');
    let created;
    try {
      created = await api.post('/api/activities', {
        entity_type: 'deal', entity_id: id,
        type: activityForm.type,
        title: activityForm.title,
        summary: activityForm.title,
        due_date: activityForm.due_date || null,
      });
    } catch (err) {
      // Antes esto no tenía try/catch: si el servidor rechazaba la actividad (ej. tipo no
      // permitido por la base) el error se perdía como promesa rechazada sin ningún aviso
      // claro, y el formulario parecía simplemente "no hacer nada".
      setActivityError(err.message || 'No se pudo registrar la actividad.');
      return;
    }
    setActivityForm({ type: 'llamada', title: '', due_date: '' });
    if (activityForm.due_date && created.calendar_sync && !created.calendar_sync.ok) {
      setActivityCalendarWarning(created.calendar_sync.reason);
    } else {
      setActivityCalendarWarning('');
    }
    refreshDeal();
  };

  const startEditActivity = (a) => {
    setEditingActivityId(a.id);
    setEditActivityForm({ type: a.type, title: a.summary || a.title || '', due_date: a.due_date || '' });
  };

  const saveEditActivity = async (activityId) => {
    if (!editActivityForm.title.trim()) return;
    const updated = await api.patch(`/api/activities/${activityId}`, {
      type: editActivityForm.type,
      title: editActivityForm.title,
      summary: editActivityForm.title,
      due_date: editActivityForm.due_date || null,
    });
    setEditingActivityId(null);
    setActivityCalendarWarning(editActivityForm.due_date && updated.calendar_sync && !updated.calendar_sync.ok ? updated.calendar_sync.reason : '');
    refreshDeal();
  };

  const deleteActivity = async (a) => {
    const ok = await confirm({
      title: 'Eliminar actividad',
      message: `¿Eliminar "${a.summary || a.title}"? Si estaba sincronizada con Google Calendar, también se borra el evento.`,
      confirmLabel: 'Eliminar',
    });
    if (!ok) return;
    await api.delete(`/api/activities/${a.id}`);
    refreshDeal();
  };

  const syncGmail = async () => {
    if (!deal.contacts?.email) return;
    setGmailSyncing(true);
    try {
      const result = await api.post(`/api/gmail/sync/deal/${id}`, { email: deal.contacts.email });
      const msgs = await api.get(`/api/gmail/messages/deal/${id}`);
      setGmailMessages(msgs);
      if (result.stale_accounts?.length) {
        alert(`Listo, pero tu conexión con ${result.stale_accounts.join(', ')} venció — reconéctala en Mi Perfil para que también se busque ahí.`);
      }
    } catch (err) {
      alert(err.message.includes('venció') ? err.message : 'No se pudo sincronizar: ' + err.message);
    }
    setGmailSyncing(false);
  };

  const saveProbability = async () => {
    await api.patch(`/api/deals/${id}`, { probability: Number(probValue) || 0 });
    setProbEditing(false);
    refreshDeal();
  };

  const saveFacturacion = async (value) => {
    await api.patch(`/api/deals/${id}`, { facturacion: value || null });
    setFacturacionEditing(false);
    refreshDeal();
  };

  const saveBillingFrequency = async (value) => {
    await api.patch(`/api/deals/${id}`, { billing_frequency: value || null });
    setBillingFrequencyEditing(false);
    refreshDeal();
  };

  const saveHardware = async (value) => {
    await api.patch(`/api/deals/${id}`, { hardware_type: value || null });
    setHardwareEditing(false);
    refreshDeal();
  };

  const saveProductLine = async (value) => {
    // Al cambiar de producto, el hardware guardado puede ya no aplicar (ej. tenía un router
    // de WiFi y pasó a Bit Music) — se limpia para no dejar algo que no corresponde.
    const stillValid = hardwareOptionsFor({ productLine: value, pipelineName: pipeline?.name }).includes(deal.hardware_type);
    await api.patch(`/api/deals/${id}`, { product_line: value || null, ...(stillValid ? {} : { hardware_type: null }) });
    setProductLineEditing(false);
    refreshDeal();
  };

  const saveValue = async () => {
    if (suspiciousUsdValue(valueEdit, currencyEdit) && !window.confirm(suspiciousMessage(valueEdit))) return;
    await api.patch(`/api/deals/${id}`, { value: Number(valueEdit) || 0, currency: currencyEdit });
    setValueEditing(false);
    refreshDeal();
  };

  const saveTitle = async () => {
    setTitleEditing(false);
    if (!titleEdit.trim() || titleEdit.trim() === deal.title) return;
    await api.patch(`/api/deals/${id}`, { title: titleEdit.trim() });
    refreshDeal();
  };

  const saveOwner = async (ownerId) => {
    setOwnerEditing(false);
    await api.patch(`/api/deals/${id}`, { owner_id: ownerId });
    refreshDeal();
  };

  const saveExpectedDate = async (val) => {
    await api.patch(`/api/deals/${id}`, { expected_close_date: val || null });
    refreshDeal();
  };

  const saveCompanyEdit = async (picked) => {
    const chosen = picked || selectedCompanyPick;
    try {
      let companyId = chosen?.id || null;
      if (!companyId && companyQuery.trim()) {
        const created = await api.post('/api/companies', { name: companyQuery.trim() });
        companyId = created.id;
      }
      await api.patch(`/api/deals/${id}`, { company_id: companyId });
      setCompanyEditing(false);
      setSelectedCompanyPick(null);
      refreshDeal();
    } catch (err) {
      alert(err.message);
    }
  };

  const saveContactEdit = async (picked) => {
    const chosen = picked || selectedContactPick;
    try {
      let contactId = chosen?.id || null;
      if (!contactId && contactQuery.trim()) {
        const parts = contactQuery.trim().split(/\s+/);
        const created = await api.post('/api/contacts', { first_name: parts[0], last_name: parts.slice(1).join(' ') || null });
        contactId = created.id;
      }
      await api.patch(`/api/deals/${id}`, { contact_id: contactId });
      setContactEditing(false);
      setSelectedContactPick(null);
      refreshDeal();
    } catch (err) {
      alert(err.message);
    }
  };

  const toggleTag = async (tag) => {
    const has = (deal.tags || []).some((t) => t.id === tag.id);
    if (has) await api.delete(`/api/tags/${tag.id}/detach`, { entity_type: 'deal', entity_id: id });
    else await api.post(`/api/tags/${tag.id}/attach`, { entity_type: 'deal', entity_id: id });
    refreshDeal();
  };

  const createTagFromInput = async () => {
    const name = tagInput.trim();
    if (!name) return;
    const existing = allTags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    const tag = existing || await api.post('/api/tags', { name });
    if (!existing) setAllTags((p) => [...p, tag]);
    await api.post(`/api/tags/${tag.id}/attach`, { entity_type: 'deal', entity_id: id });
    setTagInput('');
    refreshDeal();
  };

  const createTask = async (e) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;
    await api.post('/api/tasks', { deal_id: id, title: taskForm.title, due_date: taskForm.due_date || null, status: 'pendiente' });
    setTaskForm({ title: '', due_date: '' });
    setShowTaskForm(false);
    refreshDeal();
  };

  const toggleTaskDone = async (taskId, done) => {
    await api.patch(`/api/tasks/${taskId}`, { status: done ? 'completada' : 'pendiente' });
    refreshDeal();
  };

  const createInvoiceForDeal = async (e) => {
    e.preventDefault();
    setSavingInvoice(true);
    try {
      const amount = Number(invoiceForm.amount) || Number(deal.value) || 0;
      await api.post('/api/invoices', {
        invoice_number: invoiceForm.invoice_number || null,
        deal_id: id,
        company_id: deal.company_id || null,
        contact_id: deal.contact_id || null,
        currency: invoiceForm.currency,
        due_date: invoiceForm.due_date || null,
        line_items: [{ description: invoiceForm.description || deal.title, quantity: 1, unit_price: amount }],
      });
      setInvoiceForm({ invoice_number: '', currency: 'USD', due_date: '', description: '', amount: '' });
      setShowCreateInvoice(false);
      api.get(`/api/invoices?deal_id=${id}`).then(setDealInvoices);
    } catch (err) {
      alert(err.message);
    }
    setSavingInvoice(false);
  };

  const pendingTasks = (deal.tasks || []).filter((t) => t.status !== 'completada');

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('deal_id', id);
      await api.upload('/api/deal-files', formData);
      const files = await api.get(`/api/deal-files?deal_id=${id}`);
      setDealFiles(files);
    } catch (err) {
      alert(err.message || 'No se pudo subir el archivo.');
    }
    setUploadingFile(false);
    e.target.value = '';
  };

  const removeFile = async (fileId) => {
    const ok = await confirm({ title: 'Eliminar archivo', message: '¿Eliminar este archivo?', confirmLabel: 'Eliminar' });
    if (!ok) return;
    await api.delete(`/api/deal-files/${fileId}`);
    setDealFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const searchDrive = async (q) => {
    setDriveQuery(q);
    setDriveError('');
    if (q.trim().length < 2) { setDriveResults([]); return; }
    setDriveSearching(true);
    try {
      const results = await api.get(`/api/drive/search?q=${encodeURIComponent(q)}`);
      setDriveResults(results);
    } catch (err) {
      setDriveError(err.message || 'Error buscando en Drive');
      setDriveResults([]);
    }
    setDriveSearching(false);
  };

  const linkDriveFile = async (file) => {
    const linked = await api.post(`/api/drive/deal/${id}`, {
      drive_file_id: file.id,
      name: file.name,
      mime_type: file.mimeType,
      icon_link: file.iconLink,
      web_view_link: file.webViewLink,
    });
    setDriveFiles((prev) => [linked, ...prev]);
    setDriveResults((prev) => prev.filter((f) => f.id !== file.id));
  };

  const unlinkDriveFile = async (linkId) => {
    await api.delete(`/api/drive/link/${linkId}`);
    setDriveFiles((prev) => prev.filter((f) => f.id !== linkId));
  };

  const createDealDoc = async () => {
    const created = await api.post('/api/documents', { title: `${deal.title} — nuevo documento`, content: '', deal_id: id });
    navigate(`/documents?open=${created.id}`);
  };

  const deleteDealDoc = async (doc) => {
    const ok = await confirm({
      title: 'Eliminar documento',
      message: `¿Eliminar "${doc.title || 'este documento'}"? Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
    });
    if (!ok) return;
    await api.delete(`/api/documents/${doc.id}`);
    setDealDocs((prev) => prev.filter((d) => d.id !== doc.id));
  };

  // Línea de tiempo combinada: cambios de etapa + actividades
  const timeline = [
    ...(deal.history || []).map((h) => ({
      kind: 'cambio',
      date: h.changed_at,
      actor: h.team_members?.full_name,
      label: `Etapa: ${stages.find((s) => s.id === h.from_stage_id)?.name || '—'} → ${stages.find((s) => s.id === h.to_stage_id)?.name || '—'}`,
      from: stages.find((s) => s.id === h.from_stage_id)?.name || '—',
      to: stages.find((s) => s.id === h.to_stage_id)?.name || '—',
    })),
    ...activities.map((a) => ({
      kind: a.type === 'nota' ? 'nota' : 'actividad',
      date: a.occurred_at || a.created_at,
      actor: a.team_members?.full_name,
      label: a.summary || a.title,
      activityType: a.type,
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  const filteredTimeline = historyFilter === 'todo' ? timeline : timeline.filter((t) => t.kind === historyFilter);

  const inputClass = 'px-3 py-2 rounded-lg bg-brand-bg border border-brand-border text-sm focus:outline-none focus:border-brand-violet';

  // Indicadores de la franja superior
  const isOpen = deal.status === 'abierto';
  const rateToUsd = deal.currency === 'USD' || !deal.currency ? 1 : rates[deal.currency];
  const valueUsd = rateToUsd != null ? Number(deal.value || 0) * rateToUsd : null;
  const weightedUsd = valueUsd != null ? valueUsd * (Number(deal.probability || 0) / 100) : null;
  const daysOpen = deal.created_at ? Math.max(0, Math.round((Date.now() - new Date(deal.created_at).getTime()) / 86400000)) : null;
  const closeInDays = parseDay(deal.expected_close_date) ? Math.round((parseDay(deal.expected_close_date).getTime() - Date.now()) / 86400000) : null;
  const nextActivity = activities
    .filter((a) => !a.done && a.due_date && a.type !== 'nota' && !Number.isNaN(new Date(a.due_date).getTime()))
    .sort((a, b) => new Date(a.due_date) - new Date(b.due_date))[0];
  const nextActivityLate = nextActivity && new Date(nextActivity.due_date).getTime() < Date.now();
  const usdFmt = (n) => `USD ${Math.round(n).toLocaleString()}`;

  return (
    <div className="-m-6">
      {/* Header */}
      <div className="border-b border-brand-border px-6 pt-5 pb-0 bg-brand-panel/40">
        <Link to="/deals" className="inline-flex items-center gap-1 text-xs text-brand-muted hover:text-brand-ice mb-3">
          <ChevronLeft size={14} /> Pipeline
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0 flex-1 basis-64">
            {titleEditing ? (
              <input
                autoFocus
                value={titleEdit}
                onChange={(e) => setTitleEdit(e.target.value)}
                onBlur={saveTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveTitle();
                  if (e.key === 'Escape') setTitleEditing(false);
                }}
                className="font-headline text-2xl font-semibold bg-transparent border-b border-brand-violet focus:outline-none w-full"
              />
            ) : (
              <h1
                onClick={() => { setTitleEdit(deal.title); setTitleEditing(true); }}
                className="font-headline text-2xl font-semibold cursor-pointer hover:text-brand-ice transition"
                title="Clic para editar"
              >
                {deal.title}
              </h1>
            )}
            <div className="relative inline-block mt-1">
              <button onClick={openPipelinePopover} className="flex items-center gap-1 whitespace-nowrap text-xs text-brand-muted hover:text-brand-ice font-manrope transition border border-brand-border hover:border-brand-violet rounded-full px-2.5 py-1">
                {pipeline?.name} {deal.pipeline_stages?.name && <>→ {deal.pipeline_stages.name}</>}
                <ChevronDown size={12} className="flex-shrink-0" />
              </button>
              {pipelinePopoverOpen && (
                <div className="absolute z-30 mt-2 w-72 bg-brand-panel border border-brand-border rounded-2xl shadow-2xl p-4">
                  <label className="block text-xs text-brand-muted mb-1.5">Embudo</label>
                  <select
                    value={pipelineSel || ''}
                    onChange={(e) => {
                      const newPipeline = pipelines.find((p) => p.id === e.target.value);
                      setPipelineSel(e.target.value);
                      setStageSel(newPipeline?.pipeline_stages?.sort((a, b) => a.position - b.position)[0]?.id);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-brand-bg border border-brand-border text-sm mb-3"
                  >
                    {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>

                  <label className="block text-xs text-brand-muted mb-1.5">Etapa del embudo</label>
                  <div className="flex flex-wrap gap-1.5 mb-1">
                    {(pipelines.find((p) => p.id === pipelineSel)?.pipeline_stages || [])
                      .slice().sort((a, b) => a.position - b.position)
                      .map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setStageSel(s.id)}
                          className={`px-2.5 py-1 rounded-full text-xs transition ${stageSel === s.id ? 'bg-gradient-to-r from-brand-violet to-brand-magenta text-white' : 'bg-brand-bg text-brand-muted hover:text-brand-white border border-brand-border'}`}
                        >
                          {s.name}
                        </button>
                      ))}
                  </div>
                  <Link to="/settings?seccion=embudos" className="text-xs text-brand-ice hover:underline block mb-4">
                    Editar embudos y etapas en Configuración
                  </Link>

                  <div className="flex justify-end gap-2">
                    <button onClick={() => setPipelinePopoverOpen(false)} className="px-3 py-1.5 rounded-lg text-sm text-brand-muted hover:text-brand-white transition">
                      Cancelar
                    </button>
                    <button onClick={savePipelineChange} disabled={savingPipeline} className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-brand-violet to-brand-magenta text-sm font-medium disabled:opacity-50">
                      {savingPipeline ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <button
                onClick={() => setOwnerEditing((v) => !v)}
                className="flex items-center gap-2 text-sm hover:bg-brand-bg rounded-lg px-1.5 py-1 -mx-1.5 transition"
              >
                <div className="w-7 h-7 rounded-full bg-brand-bg border border-brand-border flex items-center justify-center text-[10px] font-manrope">
                  {initials(deal.team_members?.full_name)}
                </div>
                <div className="text-left">
                  <div className="text-brand-white leading-tight">{deal.team_members?.full_name || 'Sin asignar'}</div>
                  <div className="text-brand-muted text-xs leading-tight">Propietario</div>
                </div>
              </button>
              {ownerEditing && (
                <div className="absolute left-0 mt-1 w-56 bg-brand-panel border border-brand-border rounded-2xl shadow-xl z-30 overflow-hidden dropdown-in">
                  <div className="max-h-64 overflow-y-auto py-1">
                    {team.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => saveOwner(m.id)}
                        className={`w-full text-left px-3 py-2 text-sm hover:bg-brand-bg transition flex items-center justify-between ${m.id === deal.owner_id ? 'text-brand-ice' : 'text-brand-white'}`}
                      >
                        {m.full_name}
                        {m.id === deal.owner_id && <span className="text-brand-violet">✓</span>}
                      </button>
                    ))}
                    {team.length === 0 && <div className="px-3 py-3 text-xs text-brand-muted">Cargando equipo...</div>}
                  </div>
                </div>
              )}
            </div>
            {deal.status === 'abierto' ? (
              <>
                <button onClick={markWon} className="px-4 py-2 rounded-lg bg-green-500/20 text-green-300 text-sm font-medium hover:bg-green-500/30 transition">
                  Ganado
                </button>
                <button onClick={() => setShowLostModal(true)} className="px-4 py-2 rounded-lg bg-red-500/20 text-red-300 text-sm font-medium hover:bg-red-500/30 transition">
                  Perdido
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1.5 rounded-full text-xs font-manrope ${deal.status === 'ganado' ? 'bg-green-500/15 text-green-300' : 'bg-red-500/15 text-red-300'}`}>
                  {deal.status === 'ganado' ? 'Ganado' : `Perdido${deal.lost_reason ? ` — ${deal.lost_reason}` : ''}`}
                </span>
                <button onClick={reopenDeal} className="px-3 py-1.5 rounded-lg border border-brand-border text-brand-muted text-xs font-medium hover:text-brand-white hover:border-brand-violet transition">
                  Reabrir
                </button>
              </div>
            )}
            <div className="relative">
              <button onClick={() => setOptionsOpen(!optionsOpen)} className="w-9 h-9 rounded-lg border border-brand-border flex items-center justify-center text-brand-muted hover:text-brand-white transition">
                <MoreHorizontal size={16} />
              </button>
              {optionsOpen && (
                <div className="absolute right-0 mt-1 w-48 bg-brand-panel border border-brand-border rounded-2xl shadow-xl z-20 overflow-hidden">
                  <button onClick={deleteDeal} className="w-full text-left px-4 py-2.5 text-sm text-red-300 hover:bg-brand-bg transition">
                    Eliminar trato
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Barra de etapas */}
        <div className="flex gap-1.5 pb-4 overflow-x-auto">
          {stages.map((s, i) => {
            const isPast = stages.findIndex((x) => x.id === deal.stage_id) > i || deal.status === 'ganado';
            const isCurrent = s.id === deal.stage_id && deal.status === 'abierto';
            return (
              <button
                key={s.id}
                onClick={() => changeStage(s.id)}
                disabled={deal.status !== 'abierto'}
                aria-current={isCurrent ? 'step' : undefined}
                title={deal.status === 'abierto' ? `Mover a «${s.name}»` : undefined}
                className={`flex-1 min-w-[96px] py-2 px-2 text-xs font-medium text-center transition rounded-lg disabled:cursor-default ${
                  isCurrent
                    ? 'bg-gradient-to-r from-brand-violet to-brand-magenta text-white'
                    : isPast
                      ? 'bg-brand-violet/25 text-brand-ice'
                      : 'bg-brand-bg text-brand-muted hover:text-brand-white'
                }`}
              >
                <span className="opacity-70 font-manrope mr-1">{stageDays[s.id] || 0}d</span>{s.name}
              </button>
            );
          })}
          {deal.status === 'ganado' && (
            <div className="flex-1 min-w-[96px] py-2 px-2 text-xs font-medium text-center rounded-lg bg-green-500/20 text-green-300">Ganado</div>
          )}
        </div>
      </div>

      {deal.status === 'ganado' && (deal.billing_frequency === 'mensual' || deal.billing_frequency === 'anual') && (
        <ChurnBar deal={deal} onSaved={(patch) => setDeal((d) => ({ ...d, ...patch }))} />
      )}

      {/* Indicadores */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 px-6 py-4 border-b border-brand-border">
        <Kpi icon={TrendingUp} label="Valor" value={`${deal.currency} ${Number(deal.value || 0).toLocaleString()}`}
          sub={deal.currency !== 'USD' && valueUsd != null ? `≈ ${usdFmt(valueUsd)}` : `${lineItems.length} producto${lineItems.length !== 1 ? 's' : ''}`} tone="text-brand-ice" />
        {isOpen ? (
          <Kpi icon={Target} label="Valor ponderado" value={weightedUsd != null ? usdFmt(weightedUsd) : '—'} sub={`${deal.probability || 0}% de probabilidad`} />
        ) : (
          <Kpi icon={Target} label="Estado" value={deal.status === 'ganado' ? 'Ganado' : 'Perdido'} sub={deal.status === 'perdido' ? (deal.lost_reason || 'Sin motivo') : 'Cerrado'} tone={deal.status === 'ganado' ? 'text-green-300' : 'text-red-300'} />
        )}
        <Kpi icon={Clock3} label="Tiempo en el embudo" value={daysOpen != null ? `${daysOpen} día${daysOpen !== 1 ? 's' : ''}` : '—'} sub={isOpen ? `${stageDays[deal.stage_id] || 0} d en esta etapa` : 'desde que se creó'} />
        <Kpi icon={CalendarClock} label="Cierre esperado"
          value={deal.expected_close_date ? formatDay(deal.expected_close_date, 'es', { day: 'numeric', month: 'short' }) : 'Sin fecha'}
          sub={closeInDays == null ? 'Defínela en el panel' : closeInDays < 0 ? `venció hace ${-closeInDays} d` : closeInDays === 0 ? 'es hoy' : `en ${closeInDays} d`}
          tone={closeInDays != null && closeInDays < 0 && isOpen ? 'text-red-300' : 'text-brand-white'} />
        {isOpen && (
          <Kpi icon={Calendar} label="Próxima actividad"
            value={nextActivity ? new Date(nextActivity.due_date).toLocaleDateString('es', { day: 'numeric', month: 'short' }) : 'Sin programar'}
            sub={nextActivity ? (nextActivity.title || nextActivity.summary || 'Actividad') : 'Programa un seguimiento'}
            tone={!nextActivity ? 'text-yellow-300' : nextActivityLate ? 'text-red-300' : 'text-brand-white'} />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-0">
        {/* ── Sidebar izquierda ── */}
        <div className="border-r border-brand-border p-5 space-y-6">
          <div className="rounded-2xl border border-brand-border bg-gradient-to-b from-brand-panel/70 to-brand-panel/30 p-5">
            <div className="text-sm font-manrope font-semibold mb-4">Resumen</div>
            <div className="text-sm">
              <div className={valueEditing ? 'space-y-2' : 'flex items-end justify-between gap-2 pb-4'}>
                {valueEditing ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="number" min="0" autoFocus value={valueEdit}
                      onChange={(e) => setValueEdit(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveValue(); if (e.key === 'Escape') setValueEditing(false); }}
                      className={`${inputClass} w-24 font-manrope`}
                    />
                    <select value={currencyEdit} onChange={(e) => setCurrencyEdit(e.target.value)} className={`${inputClass} font-manrope`}>
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <button onClick={saveValue} className="text-xs text-brand-ice hover:underline whitespace-nowrap">Guardar</button>
                  </div>
                ) : (
                  <button
                    onClick={() => { setValueEditing(true); setValueEdit(Number(deal.value) || 0); setCurrencyEdit(deal.currency); }}
                    className="text-brand-white font-headline font-semibold text-2xl tracking-tight hover:text-brand-ice transition"
                  >
                    {deal.currency} {Number(deal.value).toLocaleString()}
                  </button>
                )}
                <button onClick={() => setShowAddProduct(true)} className="text-xs text-brand-ice hover:underline">
                  {lineItems.length} producto{lineItems.length !== 1 ? 's' : ''}
                </button>
              </div>

              {probEditing ? (
                <div className="flex items-center gap-2">
                  <input type="number" min="0" max="100" value={probValue} onChange={(e) => setProbValue(e.target.value)} className={`${inputClass} w-16 font-manrope`} autoFocus />
                  <span className="text-brand-muted text-xs">%</span>
                  <button onClick={saveProbability} className="text-xs text-brand-ice hover:underline">Guardar</button>
                </div>
              ) : (
                <button type="button" onClick={() => setProbEditing(true)} className="group block w-full text-left rounded-xl bg-brand-bg/60 border border-white/5 px-3.5 py-3 mb-4 hover:border-brand-violet/40 transition">
                  <span className="flex items-center justify-between text-xs text-brand-muted mb-2">
                    <span>Probabilidad</span>
                    <span className="text-sm font-semibold text-brand-white tabular-nums">{deal.probability || 0}%</span>
                  </span>
                  <span className="block w-full h-1.5 rounded-full bg-brand-border overflow-hidden"><span className="block h-full rounded-full bg-gradient-to-r from-brand-violet to-brand-magenta transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, Number(deal.probability) || 0))}%` }} /></span>
                </button>
              )}

              <div className="divide-y divide-white/5 border-t border-white/5 pt-1 mb-4 [&>button]:py-2.5">
              {facturacionEditing ? (
                <select
                  value={facturacionValue}
                  onChange={(e) => { setFacturacionValue(e.target.value); saveFacturacion(e.target.value); }}
                  onBlur={() => setFacturacionEditing(false)}
                  className={`${inputClass} mt-1`}
                  autoFocus
                >
                  <option value="">Sin especificar</option>
                  {FACTURACION_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              ) : (
                <FieldRow label="Facturación" value={deal.facturacion || 'Sin especificar'} empty={!deal.facturacion} onClick={() => { setFacturacionValue(deal.facturacion || ''); setFacturacionEditing(true); }} />
              )}

              {billingFrequencyEditing ? (
                <select
                  value={billingFrequencyValue}
                  onChange={(e) => { setBillingFrequencyValue(e.target.value); saveBillingFrequency(e.target.value); }}
                  onBlur={() => setBillingFrequencyEditing(false)}
                  className={`${inputClass} mt-1`}
                  autoFocus
                >
                  <option value="">Sin especificar</option>
                  <option value="mensual">Mensual</option>
                  <option value="anual">Anual</option>
                  <option value="unico">Único</option>
                </select>
              ) : (
                <FieldRow label="Frecuencia" title="De esto depende MRR/ARR en Métricas" value={{ mensual: 'Mensual', anual: 'Anual', unico: 'Único' }[deal.billing_frequency] || 'Sin especificar'} empty={!deal.billing_frequency} onClick={() => { setBillingFrequencyValue(deal.billing_frequency || ''); setBillingFrequencyEditing(true); }} />
              )}

              {isGenericPipeline(pipeline?.name) && (
                productLineEditing ? (
                  <select
                    value={productLineValue}
                    onChange={(e) => { setProductLineValue(e.target.value); saveProductLine(e.target.value); }}
                    onBlur={() => setProductLineEditing(false)}
                    className={`${inputClass} mt-1`}
                    autoFocus
                  >
                    <option value="">Sin especificar</option>
                    {productOptions(catalog, deal.product_line).map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                ) : (
                  <FieldRow label="Producto" title="Sale del catálogo de Productos. De esto depende qué opciones de hardware salen abajo (los servicios de software no llevan hardware)" value={deal.product_line || 'Sin especificar'} empty={!deal.product_line} onClick={() => { setProductLineValue(deal.product_line || ''); setProductLineEditing(true); }} />
                )
              )}

              {hardwareOptionsFor({ productLine: deal.product_line, pipelineName: pipeline?.name }).length > 0 && (
                hardwareEditing ? (
                  <select
                    value={hardwareValue}
                    onChange={(e) => { setHardwareValue(e.target.value); saveHardware(e.target.value); }}
                    onBlur={() => setHardwareEditing(false)}
                    className={`${inputClass} mt-1`}
                    autoFocus
                  >
                    <option value="">Sin especificar</option>
                    {hardwareOptionsFor({ productLine: deal.product_line, pipelineName: pipeline?.name }).map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                ) : (
                  <FieldRow label="Hardware" value={deal.hardware_type || 'Sin especificar'} empty={!deal.hardware_type} onClick={() => { setHardwareValue(deal.hardware_type || ''); setHardwareEditing(true); }} />
                )
              )}
              </div>

              <div className="border-t border-white/5 pt-4 mb-4 space-y-3.5">
              <div className="text-xs text-brand-muted">Cliente</div>

              <div className="relative" ref={companyBoxRef}>
                <div className="flex items-center gap-2 text-brand-muted">
                  <span className="w-7 h-7 rounded-lg bg-brand-violet/10 text-brand-ice flex items-center justify-center flex-shrink-0"><Building2 size={14} /></span>
                  {companyEditing ? (
                    <input
                      autoFocus value={companyQuery}
                      onChange={(e) => { setCompanyQuery(e.target.value); setSelectedCompanyPick(null); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveCompanyEdit(); if (e.key === 'Escape') setCompanyEditing(false); }}
                      placeholder="Buscar o crear empresa..."
                      className="flex-1 bg-transparent border-b border-brand-border focus:outline-none focus:border-brand-violet text-sm text-brand-white"
                    />
                  ) : deal.companies ? (
                    <>
                      <Link to={`/companies/${deal.company_id}`} className="text-brand-white font-medium hover:text-brand-ice hover:underline">{deal.companies.name}</Link>
                      <button onClick={() => { setCompanyEditing(true); setCompanyQuery(deal.companies.name); }} className="ml-auto text-brand-muted hover:text-brand-ice text-xs opacity-60 hover:opacity-100 transition">editar</button>
                    </>
                  ) : (
                    <button onClick={() => { setCompanyEditing(true); setCompanyQuery(''); }} className="text-xs text-brand-ice hover:underline">+ Añadir organización</button>
                  )}
                </div>
                {companyEditing && companyResults.length > 0 && (
                  <div className="absolute z-10 mt-1 left-6 right-0 bg-brand-bg border border-brand-border rounded-lg shadow-xl overflow-hidden">
                    {companyResults.map((c) => (
                      <button key={c.id} onClick={() => { setSelectedCompanyPick(c); setCompanyQuery(c.name); setCompanyResults([]); saveCompanyEdit(c); }} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition">
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
                {companyEditing && (
                  <div className="flex gap-2 mt-1 ml-9">
                    <button onClick={() => saveCompanyEdit()} className="text-xs text-brand-ice hover:underline">Guardar</button>
                    <button onClick={() => setCompanyEditing(false)} className="text-xs text-brand-muted hover:underline">Cancelar</button>
                  </div>
                )}
              </div>

              <div className="relative" ref={contactBoxRef}>
                <div className="flex items-center gap-2 text-brand-muted">
                  <span className="w-7 h-7 rounded-lg bg-brand-violet/10 text-brand-ice flex items-center justify-center flex-shrink-0"><User size={14} /></span>
                  {contactEditing ? (
                    <input
                      autoFocus value={contactQuery}
                      onChange={(e) => { setContactQuery(e.target.value); setSelectedContactPick(null); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') saveContactEdit(); if (e.key === 'Escape') setContactEditing(false); }}
                      placeholder="Buscar o crear contacto..."
                      className="flex-1 bg-transparent border-b border-brand-border focus:outline-none focus:border-brand-violet text-sm text-brand-white"
                    />
                  ) : contactName ? (
                    <>
                      <button onClick={() => setViewingContactId(deal.contacts.id)} className="text-brand-white hover:text-brand-ice hover:underline transition text-left">
                        {contactName}
                      </button>
                      <button onClick={() => { setContactEditing(true); setContactQuery(contactName); }} className="ml-auto text-brand-muted hover:text-brand-ice text-xs opacity-60 hover:opacity-100 transition">editar</button>
                    </>
                  ) : (
                    <button onClick={() => { setContactEditing(true); setContactQuery(''); }} className="text-xs text-brand-ice hover:underline">+ Añadir contacto</button>
                  )}
                </div>
                {contactEditing && contactResults.length > 0 && (
                  <div className="absolute z-10 mt-1 left-6 right-0 bg-brand-bg border border-brand-border rounded-lg shadow-xl overflow-hidden">
                    {contactResults.map((c) => (
                      <button key={c.id} onClick={() => { setSelectedContactPick(c); setContactQuery(`${c.first_name} ${c.last_name || ''}`.trim()); setContactResults([]); saveContactEdit(c); }} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition">
                        {c.first_name} {c.last_name}
                      </button>
                    ))}
                  </div>
                )}
                {contactEditing && (
                  <div className="flex gap-2 mt-1 ml-9">
                    <button onClick={() => saveContactEdit()} className="text-xs text-brand-ice hover:underline">Guardar</button>
                    <button onClick={() => setContactEditing(false)} className="text-xs text-brand-muted hover:underline">Cancelar</button>
                  </div>
                )}

                {/* Personas adicionales del trato, además del contacto principal — para
                    cuando hay varios interlocutores del lado del cliente. */}
                {extraContacts.map((ec) => (
                  <div key={ec.id} className="flex items-center gap-2 text-brand-muted ml-9 mt-2">
                    <button onClick={() => setViewingContactId(ec.contacts.id)} className="text-brand-white hover:text-brand-ice hover:underline transition text-left text-sm">
                      {ec.contacts.first_name} {ec.contacts.last_name}
                    </button>
                    <button onClick={() => removeExtraContact(ec.id)} className="text-brand-muted hover:text-red-400 text-xs">quitar</button>
                  </div>
                ))}
                {addingContact ? (
                  <div className="relative ml-9 mt-2" ref={extraContactBoxRef}>
                    <input
                      autoFocus value={extraContactQuery}
                      onChange={(e) => setExtraContactQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && setAddingContact(false)}
                      placeholder="Buscar otra persona..."
                      className="bg-transparent border-b border-brand-border focus:outline-none focus:border-brand-violet text-sm text-brand-white"
                    />
                    {extraContactResults.length > 0 && (
                      <div className="absolute z-10 mt-1 left-0 right-0 bg-brand-bg border border-brand-border rounded-lg shadow-xl overflow-hidden">
                        {extraContactResults.map((c) => (
                          <button key={c.id} onClick={() => addExtraContact(c)} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition">
                            {c.first_name} {c.last_name}
                          </button>
                        ))}
                      </div>
                    )}
                    <button onClick={() => setAddingContact(false)} className="ml-2 text-xs text-brand-muted hover:underline">Cancelar</button>
                  </div>
                ) : (
                  <button onClick={() => setAddingContact(true)} className="text-xs text-brand-ice hover:underline ml-9 mt-2 block">+ Añadir otra persona</button>
                )}
              </div>

              </div>

              <div className="relative border-t border-white/5 pt-4 mb-4">
                <div className="text-xs text-brand-muted mb-2.5">Etiquetas</div>
                <div className="flex items-start gap-2 text-brand-muted">
                  <div className="flex-1 flex flex-wrap gap-1.5">
                    {(deal.tags || []).map((t) => (
                      <span key={t.id} className="group flex items-center gap-1 pl-2 pr-1 py-1 rounded-full bg-brand-violet/15 border border-brand-violet/20 text-brand-ice text-xs">
                        {t.name}
                        <button onClick={() => toggleTag(t)} className="icon-btn w-3.5 h-3.5 rounded-full flex items-center justify-center text-brand-muted hover:text-white hover:bg-brand-violet/30 transition">
                          <X size={9} />
                        </button>
                      </span>
                    ))}
                    <button
                      onClick={() => setTagMenuOpen(!tagMenuOpen)}
                      className="flex items-center gap-1 px-2 py-1 rounded-full border border-dashed border-brand-border text-xs text-brand-muted hover:text-brand-ice hover:border-brand-violet transition"
                    >
                      <Plus size={11} /> Añadir
                    </button>
                  </div>
                </div>
                {tagMenuOpen && (
                  <div className="absolute z-10 mt-1.5 left-6 w-56 bg-brand-bg border border-brand-border rounded-xl shadow-xl overflow-hidden dropdown-in">
                    <input
                      autoFocus value={tagInput} onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); createTagFromInput(); } }}
                      placeholder="Buscar o crear..."
                      className="w-full px-3 py-2.5 bg-transparent border-b border-brand-border text-sm focus:outline-none"
                    />
                    <div className="max-h-40 overflow-y-auto py-1">
                      {allTags.filter((t) => t.name.toLowerCase().includes(tagInput.toLowerCase())).map((t) => (
                        <button key={t.id} onClick={() => toggleTag(t)} className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition flex items-center gap-2">
                          <TagIcon size={11} className="text-brand-muted flex-shrink-0" />
                          <span className="flex-1">{t.name}</span>
                          {(deal.tags || []).some((dt) => dt.id === t.id) && <span className="text-brand-violet flex-shrink-0">✓</span>}
                        </button>
                      ))}
                      {tagInput.trim() && !allTags.some((t) => t.name.toLowerCase() === tagInput.trim().toLowerCase()) && (
                        <button onClick={createTagFromInput} className="w-full text-left px-3 py-2 text-sm text-brand-ice hover:bg-brand-panel transition flex items-center gap-1.5 border-t border-brand-border">
                          <Plus size={13} /> Crear "{tagInput.trim()}"
                        </button>
                      )}
                      {allTags.filter((t) => t.name.toLowerCase().includes(tagInput.toLowerCase())).length === 0 && !tagInput.trim() && (
                        <div className="px-3 py-3 text-xs text-brand-muted">Sin etiquetas todavía.</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-white/5 pt-4">
                <div className="text-xs text-brand-muted mb-2.5">Fecha de cierre</div>
                <DateTimePicker
                  value={deal.expected_close_date ? new Date(deal.expected_close_date).toISOString() : ''}
                  onChange={(v) => saveExpectedDate(v ? v.slice(0, 10) : '')}
                />
              </div>
            </div>

            <ProductsModal
              open={showAddProduct}
              onClose={() => setShowAddProduct(false)}
              dealId={id}
              dealTitle={deal.title}
              dealCurrency={deal.currency}
              onSaved={(total, currency) => {
                // Actualiza el valor en pantalla al instante, sin esperar la recarga completa
                // del trato (9 llamadas en paralelo) que hace load() — se siente inmediato.
                setDeal((d) => ({ ...d, value: total, currency }));
                refreshDeal();
              }}
            />
          </div>

          {visibleCustomFields.length > 0 && (
            <div>
              <div className="text-xs font-manrope uppercase tracking-wide text-brand-muted mb-3">Detalles</div>
              <div className="space-y-2">
                {visibleCustomFields.map((f) => (
                  <div key={f.field_id} className="flex justify-between items-center text-sm gap-3">
                    <span className="text-brand-muted flex-shrink-0">{f.custom_field_definitions?.label}</span>
                    <input
                      defaultValue={f.value || ''}
                      onBlur={async (e) => {
                        if (e.target.value === (f.value || '')) return;
                        await api.put(`/api/custom-fields/values/${id}`, { field_id: f.field_id, value: e.target.value });
                        refreshDeal();
                      }}
                      className="flex-1 min-w-0 text-right bg-transparent border-b border-transparent hover:border-brand-border focus:border-brand-violet focus:outline-none px-1 py-0.5 text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Columna principal ── */}
        <div className="p-5">
          {/* Tabs */}
          <div className="flex flex-wrap gap-1 mb-5 border-b border-brand-border pb-0">
            {[
              { key: 'notas', label: 'Notas', count: activities.filter((a) => a.type === 'nota').length },
              ...(formResponses?.length ? [{ key: 'respuestas', label: 'Respuestas', count: formResponses.length }] : []),
              { key: 'actividad', label: 'Actividad', count: activities.filter((a) => a.type !== 'nota').length },
              { key: 'reuniones', label: 'Planificador de reuniones' },
              { key: 'correo', label: 'Correo electrónico', count: gmailMessages.length },
              { key: 'archivos', label: 'Archivos' },
              { key: 'documentos', label: 'Documentos' },
              { key: 'factura', label: 'Factura' },
            ].filter((t) => t.key !== 'factura' || canSeeInvoices).map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-2.5 text-sm -mb-px border-b-2 transition ${tab === t.key ? 'border-brand-violet text-brand-white font-medium' : 'border-transparent text-brand-muted hover:text-brand-white'}`}
              >
                {t.label}{t.count > 0 && <span className="ml-1.5 text-[10px] font-manrope px-1.5 py-0.5 rounded-full bg-brand-bg text-brand-muted">{t.count}</span>}
              </button>
            ))}
          </div>

          {tab === 'respuestas' && formResponses && <DealFormResponses submissions={formResponses} />}

          {tab === 'notas' && (
            <div className="mb-6">
              <form onSubmit={addNote} className="relative flex gap-2 mb-4" ref={noteMentionBoxRef}>
                <input
                  value={noteText}
                  onChange={onNoteTextChange}
                  placeholder="Toma una nota... (usa @ para mencionar a alguien)"
                  className={`${inputClass} flex-1`}
                />
                {noteMentionResults.length > 0 && (
                  <div className="absolute z-10 top-full mt-1 left-0 w-64 bg-brand-bg border border-brand-border rounded-lg shadow-xl dropdown-in overflow-hidden">
                    {noteMentionResults.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => insertNoteMention(m)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-brand-panel transition"
                      >
                        {m.full_name}
                      </button>
                    ))}
                  </div>
                )}
                <button className="px-4 py-2 bg-gradient-to-r from-brand-violet to-brand-magenta rounded-lg text-sm font-medium">Agregar</button>
              </form>
              <div className="space-y-2">
                {activities.filter((a) => a.type === 'nota').map((a) => (
                  <div key={a.id} className="bg-brand-panel border border-brand-border rounded-lg p-3 text-sm">
                    <div>{a.summary}</div>
                    <div className="text-xs text-brand-muted font-manrope mt-1">{a.team_members?.full_name} · {new Date(a.occurred_at || a.created_at).toLocaleString()}</div>
                  </div>
                ))}
                {activities.filter((a) => a.type === 'nota').length === 0 && <div className="text-brand-muted text-sm">Sin notas todavía.</div>}
              </div>
            </div>
          )}

          {tab === 'actividad' && (
            <div className="mb-6">
              <form onSubmit={addActivity} className="flex flex-wrap gap-2 mb-4">
                <select value={activityForm.type} onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value })} className={inputClass}>
                  {ACTIVITY_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
                <input value={activityForm.title} onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })} placeholder="Descripción" className={`${inputClass} flex-1 min-w-[150px]`} />
                <DateTimePicker value={activityForm.due_date} onChange={(v) => setActivityForm({ ...activityForm, due_date: v })} />
                <button className="px-4 py-2 bg-gradient-to-r from-brand-violet to-brand-magenta rounded-lg text-sm font-medium">Registrar</button>
              </form>
              {activityError && (
                <div className="mb-4 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                  No se pudo registrar la actividad: {activityError}
                </div>
              )}
              {activityCalendarWarning && (
                <div className="mb-4 px-3 py-2 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-yellow-300 text-xs">
                  Se guardó, pero no se sincronizó con Google Calendar: {activityCalendarWarning}
                </div>
              )}
              <div className="space-y-2">
                {activities.filter((a) => a.type !== 'nota').map((a) => (
                  editingActivityId === a.id ? (
                    <div key={a.id} className="bg-brand-panel border border-brand-violet/40 rounded-lg p-3 flex flex-wrap gap-2 items-center">
                      <select value={editActivityForm.type} onChange={(e) => setEditActivityForm({ ...editActivityForm, type: e.target.value })} className={inputClass}>
                        {ACTIVITY_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                      <input
                        autoFocus value={editActivityForm.title}
                        onChange={(e) => setEditActivityForm({ ...editActivityForm, title: e.target.value })}
                        className={`${inputClass} flex-1 min-w-[150px]`}
                      />
                      <DateTimePicker value={editActivityForm.due_date} onChange={(v) => setEditActivityForm({ ...editActivityForm, due_date: v })} />
                      <button onClick={() => saveEditActivity(a.id)} className="px-3 py-1.5 bg-gradient-to-r from-brand-violet to-brand-magenta rounded-lg text-xs font-medium">
                        Guardar
                      </button>
                      <button onClick={() => setEditingActivityId(null)} className="px-3 py-1.5 text-xs text-brand-muted hover:text-brand-white transition">
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div key={a.id} className="bg-brand-panel border border-brand-border rounded-lg p-3 text-sm flex items-center justify-between group">
                      <div>
                        <span className="text-xs px-1.5 py-0.5 rounded bg-brand-violet/15 text-brand-ice font-manrope uppercase mr-2">{a.type}</span>
                        {a.summary || a.title}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-xs text-brand-muted font-manrope">{a.due_date ? new Date(a.due_date).toLocaleString() : ''}</div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                          <button onClick={() => startEditActivity(a)} className="icon-btn p-1 text-brand-muted hover:text-brand-ice" title="Editar">
                            <Pencil size={13} />
                          </button>
                          <button onClick={() => deleteActivity(a)} className="icon-btn p-1 text-brand-muted hover:text-red-300" title="Eliminar">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                ))}
                {activities.filter((a) => a.type !== 'nota').length === 0 && <div className="text-brand-muted text-sm">Sin actividades todavía.</div>}
              </div>
            </div>
          )}

          {tab === 'reuniones' && (
            <div className="mb-6">
              <a
                href={`https://cal.com/bitproximity/45min?name=${encodeURIComponent(contactName || '')}&email=${encodeURIComponent(deal.contacts?.email || '')}`}
                target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 mb-4 rounded-lg bg-gradient-to-r from-brand-violet to-brand-magenta text-sm font-medium hover:opacity-90 transition"
              >
                Agendar reunión de 45 min
              </a>
              {!calcomStatus?.connected ? (
                <div className="text-sm text-brand-muted">
                  Conecta tu cuenta de Cal.com en <Link to="/profile" className="text-brand-ice hover:underline">Mi Perfil</Link> para ver aquí las reuniones ya agendadas con este contacto.
                </div>
              ) : (
                <div className="space-y-2">
                  {bookings.map((b) => (
                    <div key={b.id} className="bg-brand-panel border border-brand-border rounded-lg p-3 text-sm">
                      <div className="font-medium">{b.title}</div>
                      <div className="text-xs text-brand-muted font-manrope mt-1">
                        {new Date(b.start).toLocaleString()} · {b.status}
                      </div>
                    </div>
                  ))}
                  {bookings.length === 0 && <div className="text-brand-muted text-sm">Sin reuniones agendadas con este contacto todavía.</div>}
                </div>
              )}
            </div>
          )}

          {tab === 'correo' && (
            <div className="mb-6">
              {!gmailStatus?.connected ? (
                <div className="text-sm text-brand-muted">
                  No has conectado Gmail. <Link to="/profile" className="text-brand-ice hover:underline">Conéctalo en Mi Perfil</Link> para sincronizar correos aquí.
                </div>
              ) : !deal.contacts?.email ? (
                <div className="text-sm text-brand-muted">Este trato no tiene un contacto con correo electrónico asociado.</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-brand-violet/15 text-brand-ice flex items-center justify-center flex-shrink-0"><Mail size={15} /></span>
                      <div className="min-w-0">
                        <div className="text-sm font-manrope font-semibold leading-tight">
                          {gmailMessages.length} correo{gmailMessages.length !== 1 ? 's' : ''}
                        </div>
                        <div className="text-xs text-brand-muted truncate">con {deal.contacts.email}</div>
                      </div>
                    </div>
                    <button
                      onClick={syncGmail}
                      disabled={gmailSyncing}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-brand-panel border border-brand-border text-xs font-medium hover:border-brand-violet hover:text-brand-ice active:scale-[0.97] transition disabled:opacity-60"
                    >
                      <RefreshCcw size={13} className={gmailSyncing ? 'animate-spin' : ''} />
                      {gmailSyncing ? 'Sincronizando…' : 'Sincronizar'}
                    </button>
                  </div>
                  <div className="space-y-3">
                    {gmailMessages.map((m, i) => <GmailMessageRow key={m.id} message={m} index={i} contactEmail={deal.contacts.email} />)}
                    {gmailMessages.length === 0 && (
                      <div className="flex flex-col items-center gap-3 text-brand-muted text-sm py-12 text-center border border-dashed border-brand-border rounded-2xl">
                        <Mail size={22} className="text-brand-violet/60" />
                        <div>
                          <div className="text-brand-white font-medium">Aún no hay correos con este contacto</div>
                          <div className="text-xs mt-1">Pulsa «Sincronizar» para traer el historial de Gmail.</div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'factura' && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-brand-muted">{dealInvoices.length} factura{dealInvoices.length !== 1 ? 's' : ''} de este trato</span>
                <button onClick={() => setShowCreateInvoice(true)} className="text-xs text-brand-ice hover:underline">+ Nueva factura</button>
              </div>
              <div className="space-y-2">
                {dealInvoices.map((inv) => (
                  <div key={inv.id} onClick={() => setSelectedInvoiceId(inv.id)} className="flex items-center justify-between bg-brand-panel border border-brand-border rounded-lg p-3 text-sm cursor-pointer row-hover">
                    <span>{inv.invoice_number || `#${inv.id.slice(0, 8)}`}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-brand-ice font-manrope"><Money value={inv.total} currency={inv.currency} locale="en-US" /></span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-manrope ${inv.overdue ? 'bg-red-500/15 text-red-300' : inv.status === 'pagada' ? 'bg-green-500/15 text-green-300' : 'bg-yellow-500/15 text-yellow-300'}`}>
                        {inv.overdue ? 'Vencida' : inv.status}
                      </span>
                    </div>
                  </div>
                ))}
                {dealInvoices.length === 0 && <div className="text-brand-muted text-sm">Sin facturas todavía.</div>}
              </div>
            </div>
          )}

          {tab === 'archivos' && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-brand-muted">{dealFiles.length} archivo{dealFiles.length !== 1 ? 's' : ''}</span>
                <label className="text-xs text-brand-ice hover:underline cursor-pointer">
                  {uploadingFile ? 'Subiendo...' : '+ Subir archivo'}
                  <input type="file" className="hidden" disabled={uploadingFile} onChange={handleFileUpload} />
                </label>
              </div>
              <div className="space-y-2">
                {dealFiles.map((f) => (
                  <div key={f.id} className="flex items-center justify-between bg-brand-panel border border-brand-border rounded-lg p-3 text-sm">
                    <a href={safeUrl(f.url)} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-brand-ice hover:underline truncate">
                      <Paperclip size={13} className="flex-shrink-0" /> {f.file_name}
                    </a>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className="text-xs text-brand-muted font-manrope">{(f.file_size / 1024).toFixed(0)} KB</span>
                      <button onClick={() => removeFile(f.id)} className="text-brand-muted hover:text-red-400 text-xs">×</button>
                    </div>
                  </div>
                ))}
                {dealFiles.length === 0 && <div className="text-brand-muted text-sm">Sin archivos todavía.</div>}
              </div>

              {/* Google Drive — busca en la(s) cuenta(s) de Google conectadas y vincula sin
                  copiar el archivo; el contenido real sigue viviendo en Drive. */}
              <div className="mt-6 pt-5 border-t border-brand-border">
                <div className="flex items-center gap-2 text-sm font-manrope font-medium mb-3">
                  <HardDrive size={14} className="text-brand-muted" /> Google Drive
                </div>
                <div className="relative mb-3">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-brand-muted" />
                  <input
                    value={driveQuery}
                    onChange={(e) => searchDrive(e.target.value)}
                    placeholder="Buscar un archivo en Drive para vincular..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg bg-brand-bg border border-brand-border text-sm"
                  />
                </div>
                {driveError && <div className="text-xs text-red-300 mb-3">{driveError}</div>}
                {driveSearching && <div className="text-xs text-brand-muted mb-3">Buscando...</div>}
                {driveResults.length > 0 && (
                  <div className="space-y-1.5 mb-4">
                    {driveResults.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => linkDriveFile(f)}
                        className="w-full flex items-center gap-2 bg-brand-bg border border-brand-border rounded-lg p-2.5 text-sm text-left hover:border-brand-violet transition"
                      >
                        {f.iconLink && <img src={f.iconLink} alt="" className="w-4 h-4 flex-shrink-0" />}
                        <span className="truncate flex-1">{f.name}</span>
                        <span className="text-xs text-brand-ice flex-shrink-0">+ Vincular</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="space-y-2">
                  {driveFiles.map((f) => (
                    <div key={f.id} className="flex items-center justify-between bg-brand-panel border border-brand-border rounded-lg p-3 text-sm">
                      <a href={safeUrl(f.web_view_link)} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-brand-ice hover:underline truncate">
                        {f.icon_link ? <img src={f.icon_link} alt="" className="w-4 h-4 flex-shrink-0" /> : <HardDrive size={13} className="flex-shrink-0" />}
                        {f.name}
                      </a>
                      <button onClick={() => unlinkDriveFile(f.id)} className="text-brand-muted hover:text-red-400 text-xs flex-shrink-0">×</button>
                    </div>
                  ))}
                  {driveFiles.length === 0 && <div className="text-brand-muted text-sm">Sin archivos de Drive vinculados todavía.</div>}
                </div>
              </div>
            </div>
          )}

          {tab === 'documentos' && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-brand-muted">{dealDocs.length} documento{dealDocs.length !== 1 ? 's' : ''}</span>
                <button onClick={createDealDoc} className="text-xs text-brand-ice hover:underline">+ Nuevo documento</button>
              </div>
              <div className="space-y-2">
                {dealDocs.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 bg-brand-panel border border-brand-border rounded-lg p-3 text-sm row-hover group">
                    <Link to={`/documents?open=${d.id}`} className="flex items-center gap-2 flex-1 min-w-0">
                      <FileTextIcon size={14} className="text-brand-muted flex-shrink-0" />
                      <span className="truncate">{d.title || 'Sin título'}</span>
                    </Link>
                    <button
                      onClick={() => deleteDealDoc(d)}
                      className="icon-btn p-1 text-brand-muted hover:text-red-300 opacity-0 group-hover:opacity-100 transition flex-shrink-0"
                      title="Eliminar documento"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {dealDocs.length === 0 && <div className="text-brand-muted text-sm">Sin documentos vinculados todavía.</div>}
              </div>
            </div>
          )}

          {/* Enfoque */}
          <div className="mb-6 pt-4 border-t border-brand-border">
            <div className="flex items-center justify-between mb-3">
              <div className="font-manrope font-medium text-sm">Enfoque</div>
              <button onClick={() => setShowTaskForm(!showTaskForm)} className="text-xs text-brand-ice hover:underline">+ Programar una actividad</button>
            </div>
            {showTaskForm && (
              <form onSubmit={createTask} className="flex flex-wrap gap-2 mb-3 bg-brand-bg border border-brand-border rounded-lg p-3">
                <input autoFocus value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} placeholder="Título de la tarea" required className="flex-1 min-w-[140px] px-2 py-1.5 rounded bg-brand-panel border border-brand-border text-xs" />
                <DateTimePicker value={taskForm.due_date ? new Date(taskForm.due_date).toISOString() : ''} onChange={(v) => setTaskForm({ ...taskForm, due_date: v ? v.slice(0, 10) : '' })} />
                <button className="px-3 py-1.5 bg-gradient-to-r from-brand-violet to-brand-magenta rounded text-xs font-medium">Crear</button>
              </form>
            )}
            {pendingTasks.length === 0 ? (
              <div className="text-brand-muted text-sm">Aún no existen elementos de atención.</div>
            ) : (
              <div className="space-y-1.5">
                {pendingTasks.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm bg-brand-panel border border-brand-border rounded-lg px-3 py-2 cursor-pointer row-hover">
                    <input type="checkbox" onChange={(e) => toggleTaskDone(t.id, e.target.checked)} className="accent-brand-violet" />
                    <span className="flex-1">{t.title}</span>
                    {t.due_date && <span className="text-xs text-brand-muted font-manrope">{new Date(t.due_date).toLocaleDateString()}</span>}
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Historial */}
          <div className="pt-4 border-t border-brand-border">
            <div className="font-manrope font-medium text-sm mb-3">Historial</div>
            <div className="flex gap-1 mb-4 p-1 bg-brand-bg border border-brand-border rounded-xl w-fit max-w-full overflow-x-auto" role="tablist">
              {[
                { key: 'todo', label: 'Todo' },
                { key: 'nota', label: 'Notas' },
                { key: 'actividad', label: 'Actividades' },
                { key: 'cambio', label: 'Registro de cambios' },
              ].map((f) => {
                const count = f.key === 'todo' ? timeline.length : timeline.filter((t) => t.kind === f.key).length;
                return (
                  <button
                    key={f.key}
                    role="tab"
                    aria-selected={historyFilter === f.key}
                    onClick={() => setHistoryFilter(f.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${historyFilter === f.key ? 'bg-white/[0.08] text-brand-white' : 'text-brand-muted hover:text-brand-white'}`}
                  >
                    {f.label}{count > 0 && <span className="ml-1.5 text-brand-muted">{count}</span>}
                  </button>
                );
              })}
            </div>
            <ul>
              {filteredTimeline.map((item, i) => (
                <HistoryEntry key={i} item={item} last={i === filteredTimeline.length - 1} />
              ))}
            </ul>
            {filteredTimeline.length === 0 && <div className="text-brand-muted text-sm py-6 text-center border border-dashed border-brand-border rounded-xl">Sin actividad todavía.</div>}
          </div>
        </div>
      </div>

      {showCreateInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60" onClick={() => setShowCreateInvoice(false)} />
          <div className="relative w-full max-w-md bg-brand-panel border border-brand-border rounded-2xl shadow-2xl p-6">
            <h2 className="font-headline text-lg font-semibold mb-4">Nueva factura para "{deal.title}"</h2>
            <form onSubmit={createInvoiceForDeal} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input placeholder="N° de factura (opcional)" value={invoiceForm.invoice_number} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_number: e.target.value })} className={inputClass} />
                <select value={invoiceForm.currency} onChange={(e) => setInvoiceForm({ ...invoiceForm, currency: e.target.value })} className={`${inputClass} font-manrope`}>
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <input placeholder={`Descripción (por defecto: ${deal.title})`} value={invoiceForm.description} onChange={(e) => setInvoiceForm({ ...invoiceForm, description: e.target.value })} className={inputClass} />
              <div className="grid grid-cols-2 gap-3">
                <input type="number" placeholder={`Monto (por defecto: ${deal.value})`} value={invoiceForm.amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, amount: e.target.value })} className={`${inputClass} font-manrope`} />
                <DateTimePicker value={invoiceForm.due_date ? new Date(invoiceForm.due_date).toISOString() : ''} onChange={(v) => setInvoiceForm({ ...invoiceForm, due_date: v ? v.slice(0, 10) : '' })} className="w-full" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateInvoice(false)} className="px-4 py-2 rounded-lg text-sm text-brand-muted hover:text-brand-white transition">Cancelar</button>
                <button disabled={savingInvoice} className="px-5 py-2 rounded-lg bg-gradient-to-r from-brand-violet to-brand-magenta text-sm font-medium disabled:opacity-50">
                  {savingInvoice ? 'Guardando...' : 'Crear factura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedInvoiceId && (
        <InvoiceDetailModal
          invoiceId={selectedInvoiceId}
          onClose={() => setSelectedInvoiceId(null)}
          onChanged={() => api.get(`/api/invoices?deal_id=${id}`).then(setDealInvoices)}
        />
      )}

      {viewingContactId && (
        <ContactDetailPanel
          contactId={viewingContactId}
          onClose={() => setViewingContactId(null)}
          onDeleted={() => { setViewingContactId(null); refreshDeal(); }}
          onSaved={load}
        />
      )}

      {showLostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 overlay-in" onClick={() => setShowLostModal(false)} />
          <div className="relative w-full max-w-md bg-brand-panel border border-brand-border rounded-2xl shadow-2xl overflow-hidden modal-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-brand-border">
              <span className="font-headline text-base font-semibold">Marcar como perdido</span>
              <button onClick={() => setShowLostModal(false)} className="text-brand-muted hover:text-brand-white"><X size={18} /></button>
            </div>
            <div className="p-5">
              <p className="text-sm text-brand-muted mb-3">¿Cuál fue el motivo?</p>
              <div className="space-y-1.5">
                {LOST_REASONS.map((reason) => (
                  <label
                    key={reason}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition ${lostReason === reason ? 'border-red-400/50 bg-red-500/10 text-red-200' : 'border-brand-border bg-brand-bg hover:border-brand-muted'}`}
                  >
                    <input type="radio" name="lostReason" checked={lostReason === reason} onChange={() => setLostReason(reason)} className="accent-red-400" />
                    <span className="text-sm">{reason}</span>
                  </label>
                ))}
                <label
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition ${lostReason === 'Otro' ? 'border-red-400/50 bg-red-500/10 text-red-200' : 'border-brand-border bg-brand-bg hover:border-brand-muted'}`}
                >
                  <input type="radio" name="lostReason" checked={lostReason === 'Otro'} onChange={() => setLostReason('Otro')} className="accent-red-400" />
                  <span className="text-sm">Otro</span>
                </label>
              </div>
              {lostReason === 'Otro' && (
                <input
                  autoFocus value={lostReasonOther} onChange={(e) => setLostReasonOther(e.target.value)}
                  placeholder="Escribe el motivo..."
                  className="w-full mt-2 px-3 py-2 rounded-lg bg-brand-bg border border-brand-border text-sm focus:outline-none focus:border-brand-violet"
                />
              )}
            </div>
            <div className="p-4 border-t border-brand-border flex justify-end gap-2">
              <button onClick={() => setShowLostModal(false)} className="px-4 py-2 rounded-lg text-sm text-brand-muted hover:text-brand-white transition">Cancelar</button>
              <button
                onClick={confirmMarkLost}
                disabled={losingDeal || !lostReason || (lostReason === 'Otro' && !lostReasonOther.trim())}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm font-medium disabled:opacity-50 transition"
              >
                {losingDeal ? 'Guardando...' : 'Marcar como perdido'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// Cancelación de un cliente recurrente (churn): deja de sumar al MRR activo desde esa fecha.
const CHURN_REASONS = ['Precio', 'No vio resultados', 'Cerró el negocio', 'Se fue con otro proveedor', 'Problemas técnicos o de servicio', 'Recorte de presupuesto', 'Otro'];
function ChurnBar({ deal, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async (patch) => {
    setSaving(true); setError('');
    try {
      await api.patch(`/api/deals/${deal.id}`, patch);
      onSaved(patch); setEditing(false);
    } catch (err) {
      setError(/churn/i.test(err.message || '') ? 'Falta correr la migración 060 en Supabase.' : (err.message || 'No se pudo guardar.'));
    }
    setSaving(false);
  };
  if (deal.churned_at) {
    return (
      <div className="mx-6 mt-3 px-4 py-2.5 rounded-xl border border-red-500/30 bg-red-500/10 text-sm flex items-center gap-3 flex-wrap">
        <span className="text-red-200">Cliente cancelado el {new Date(`${deal.churned_at}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}{deal.churn_reason ? ` — ${deal.churn_reason}` : ''}. Ya no suma al MRR activo.</span>
        <button disabled={saving} onClick={() => save({ churned_at: null, churn_reason: null })} className="ml-auto text-xs underline text-brand-muted hover:text-brand-white">Revertir (sigue activo)</button>
        {error && <span className="w-full text-xs text-red-300">{error}</span>}
      </div>
    );
  }
  return (
    <div className="mx-6 mt-3 px-4 py-2.5 rounded-xl border border-brand-border bg-brand-bg/40 text-sm flex items-center gap-3 flex-wrap">
      <span className="text-green-300">Cliente recurrente activo</span>
      {!editing ? (
        <button onClick={() => { setDate(new Date().toISOString().slice(0, 10)); setEditing(true); }} className="ml-auto text-xs text-brand-muted hover:text-red-300">Registrar cancelación</button>
      ) : (
        <div className="flex items-center gap-2 flex-wrap ml-auto">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-2 py-1 rounded-lg bg-brand-panel border border-brand-border text-xs" />
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="px-2 py-1 rounded-lg bg-brand-panel border border-brand-border text-xs">
            <option value="">Motivo…</option>
            {CHURN_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button disabled={!date || saving} onClick={() => save({ churned_at: date, churn_reason: reason || null })} className="px-3 py-1 rounded-lg bg-red-500/20 border border-red-500/40 text-xs text-red-100 disabled:opacity-50">Confirmar</button>
          <button onClick={() => setEditing(false)} className="text-xs text-brand-muted">Cancelar</button>
        </div>
      )}
      {error && <span className="w-full text-xs text-red-300">{error}</span>}
    </div>
  );
}
