import PageTitle from '../components/PageTitle';
import { Kanban as TitleIcon } from 'lucide-react';
import { SkeletonPage } from '../components/Skeleton';
import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import Money from '../components/Money';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import AddDealModal from '../components/AddDealModal';
import PipelineSelector from '../components/PipelineSelector';
import { COUNTRY_OPTIONS } from '../components/B2bRecordModal';
import { csvToDeals } from '../lib/csv';
import {
  LayoutGrid, List, DollarSign, Archive, Plus, Search,
  Info, ChevronDown, User, AlertTriangle, Upload, GripVertical, ChevronLeft, ChevronRight,
  CalendarClock, CalendarX,
  ClipboardCheck,
} from 'lucide-react';
import { isPastDay } from '../lib/dateOnly';
import NewActivityModal from '../components/NewActivityModal';

// Próxima actividad (regla tipo Pipedrive): 'none' = sin agendar, 'late' = vencida, 'ok' = al día.
// Solo aplica cuando el backend la envía (tratos abiertos); si no viene el campo, no se marca nada.
function nextActivityState(deal) {
  if (!('next_activity' in deal)) return null;
  if (!deal.next_activity) return 'none';
  return new Date(deal.next_activity.due_date).getTime() < Date.now() ? 'late' : 'ok';
}

function isOverdue(deal) {
  return isPastDay(deal.expected_close_date);
}

function initials(name) {
  if (!name) return '?';
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

export default function Deals() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [pipelines, setPipelines] = useState([]);
  const [exchangeRates, setExchangeRates] = useState({});
  // Si se llega con ?pipeline_id=... en la URL (ej. desde "Pipeline líder" en el Dashboard),
  // ese valor manda sobre lo que había guardado — así una tarjeta puede llevar directo a
  // un pipeline puntual sin pisar la última selección del usuario para la próxima vez que
  // entre normal por el menú.
  const [pipelineId, setPipelineIdRaw] = useState(() => searchParams.get('pipeline_id') || localStorage.getItem('bitcrm_last_pipeline_id') || null);
  const setPipelineId = (id) => {
    setPipelineIdRaw(id);
    if (id) localStorage.setItem('bitcrm_last_pipeline_id', id);
  };
  const [cardFields, setCardFields] = useState({ company: true, contact: true, value: true, due_date_warning: true, avatar: true, next_activity: true });
  // Desde el Dashboard: ?sin_actividad=1&owner_id=… abre el Pipeline filtrado por vendedor
  const [onlyNoActivity, setOnlyNoActivity] = useState(() => searchParams.get('sin_actividad') === '1');
  const [ownerFilter, setOwnerFilter] = useState(() => searchParams.get('owner_id') || '');
  // Vista por país: el país es un dato del trato (de su empresa), no un pipeline. Se recuerda por navegador.
  const [countryFilter, setCountryFilterRaw] = useState(() => searchParams.get('country') || (() => { try { return localStorage.getItem('bitcrm_country_filter') || ''; } catch { return ''; } })());
  const setCountryFilter = (c) => { setCountryFilterRaw(c); try { if (c) localStorage.setItem('bitcrm_country_filter', c); else localStorage.removeItem('bitcrm_country_filter'); } catch { /* sin almacenamiento */ } };
  const countryQs = countryFilter ? `&country=${encodeURIComponent(countryFilter)}` : '';
  const [scheduleFor, setScheduleFor] = useState(null); // trato al que se le agenda actividad desde la tarjeta
  const [scheduledNotice, setScheduledNotice] = useState('');
  const [visibleCount, setVisibleCount] = useState({}); // { [stageId]: n } — cuántas tarjetas renderizar por columna
  const [flatVisibleCount, setFlatVisibleCount] = useState(100); // límite compartido para las vistas Lista y Archivo
  const [archiveFilter, setArchiveFilter] = useState('todos'); // todos | ganado | perdido
  const [deals, setDeals] = useState([]);
  const [archivedDeals, setArchivedDeals] = useState([]);
  const [view, setView] = useState('board'); // board | list | value | archive
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);
  const boardScrollRef = useRef(null);
  const scrollBoard = (dir) => {
    // Se apoya en el DOM directo (no solo en el ref) porque el ref solo, por alguna razón
    // relacionada con el portal a document.body, quedaba en null pese a que el div existía
    // — esto es un respaldo infalible que no depende de eso.
    const el = boardScrollRef.current || document.querySelector('.board-scroll');
    el?.scrollBy({ left: dir * 420, behavior: 'smooth' });
  };

  const pipeline = pipelines.find((p) => p.id === pipelineId);

  const loadPipelines = async () => {
    const list = await api.get('/api/pipelines');
    setPipelines(list);
    const stillExists = pipelineId && list.some((p) => p.id === pipelineId);
    if (list.length && !stillExists) setPipelineId(list[0].id);
  };

  const loadDeals = async (pid) => {
    if (!pid) return;
    const dealsData = await api.get(`/api/deals?pipeline_id=${pid}&status=abierto${ownerFilter ? `&owner_id=${ownerFilter}` : ''}${countryQs}`);
    setDeals(dealsData);
  };

  const loadArchived = async (pid) => {
    if (!pid) return;
    const data = await api.get(`/api/deals?pipeline_id=${pid}&status=ganado,perdido${countryQs}`);
    setArchivedDeals(data);
  };

  useEffect(() => {
    loadPipelines().catch(console.error);
    // La configuración guardada se MEZCLA con los valores por defecto: si solo los reemplazara, cualquier
    // campo nuevo (como la próxima actividad) quedaría oculto para siempre en cuentas con config vieja.
    api.get('/api/settings/deal_card_fields').then((saved) => setCardFields((cur) => ({ ...cur, ...(saved || {}) }))).catch(() => {});
    const onFieldsChanged = (e) => setCardFields((cur) => ({ ...cur, ...(e.detail || {}) }));
    window.addEventListener('deal-card-fields-changed', onFieldsChanged);
    // Tipos de cambio para convertir tratos en otras monedas (COP, PYG, DOP, etc.) a USD
    // antes de sumarlos por etapa — si no, mezclar monedas sin convertir da totales sin sentido.
    api.get('/api/exchange-rates').then((rates) => {
      setExchangeRates(Object.fromEntries(rates.map((r) => [r.currency, Number(r.rate_to_usd)])));
    }).catch(() => {});
    return () => window.removeEventListener('deal-card-fields-changed', onFieldsChanged);
  }, []);

  useEffect(() => {
    loadDeals(pipelineId).catch(console.error);
    setVisibleCount({});
    setFlatVisibleCount(100);
  }, [pipelineId, ownerFilter, countryFilter]);

  useEffect(() => {
    if (view === 'archive' && pipelineId) loadArchived(pipelineId).catch(console.error);
  }, [view, pipelineId, countryFilter]);

  // Al volver a la pestaña o a la ventana, el tablero se pone al día solo (sin reloj: aquí se arrastran tarjetas y no conviene que cambie de golpe).
  useAutoRefresh(() => loadDeals(pipelineId), { intervalMs: 0, enabled: !!pipelineId });

  const onDrop = async (stageId, dealId) => {
    setDeals((prev) => prev.map((d) => (d.id === dealId ? { ...d, stage_id: stageId } : d)));
    await api.patch(`/api/deals/${dealId}/stage`, { stage_id: stageId });
  };

  // Reordenar las columnas (etapas) del tablero arrastrando el encabezado — útil para
  // ajustar un pipeline puntual sin tener que ir hasta Configuración.
  const stageDragIndex = useRef(null);
  const [stageDragOverId, setStageDragOverId] = useState(null);

  const onStageDragStart = (stageId) => {
    stageDragIndex.current = pipeline.pipeline_stages.sort((a, b) => a.position - b.position).findIndex((s) => s.id === stageId);
  };

  const onStageDragOver = (overStageId) => {
    if (stageDragIndex.current === null) return;
    const sorted = [...pipeline.pipeline_stages].sort((a, b) => a.position - b.position);
    const overIndex = sorted.findIndex((s) => s.id === overStageId);
    if (overIndex === -1 || overIndex === stageDragIndex.current) return;
    const [moved] = sorted.splice(stageDragIndex.current, 1);
    sorted.splice(overIndex, 0, moved);
    stageDragIndex.current = overIndex;
    setPipelines((prev) => prev.map((p) => (p.id === pipelineId ? { ...p, pipeline_stages: sorted.map((s, i) => ({ ...s, position: i })) } : p)));
  };

  const onStageDragEnd = async () => {
    stageDragIndex.current = null;
    setStageDragOverId(null);
    const sorted = [...pipeline.pipeline_stages].sort((a, b) => a.position - b.position);
    try {
      await api.patch(`/api/pipelines/${pipelineId}/stages/reorder`, { ordered_ids: sorted.map((s) => s.id) });
    } catch (err) {
      loadPipelines();
    }
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file || !pipelineId) return;

    const text = await file.text();
    const parsedDeals = csvToDeals(text);

    if (parsedDeals.length === 0) {
      setImportResult({ error: 'No se encontraron deals válidos. Verifica que el CSV tenga una columna de título.' });
      e.target.value = '';
      return;
    }

    setImporting(true);
    const result = await api.post('/api/deals/import', { pipeline_id: pipelineId, deals: parsedDeals });
    setImporting(false);
    setImportResult(result);
    e.target.value = '';
    loadDeals(pipelineId);
  };

  const matchesSearch = (d) => {
    const q = search.toLowerCase();
    return d.title.toLowerCase().includes(q) || d.companies?.name?.toLowerCase().includes(q);
  };
  const searchedDeals = search ? deals.filter(matchesSearch) : deals;
  const noneCount = searchedDeals.filter((d) => nextActivityState(d) === 'none').length;
  const lateCount = searchedDeals.filter((d) => nextActivityState(d) === 'late').length;
  const noActivityCount = noneCount + lateCount;
  const filteredDeals = onlyNoActivity
    ? searchedDeals.filter((d) => nextActivityState(d) === 'none' || nextActivityState(d) === 'late')
    : searchedDeals;
  // La vista Archivo (Ganados/Perdidos) usa su propia lista (archivedDeals, cargada aparte
  // por estado, no por etapa) y nunca pasaba por el buscador — escribir algo ahí no filtraba
  // nada, siempre se veían los mismos 211 tratos sin importar lo que se buscara.
  const filteredArchivedDeals = search ? archivedDeals.filter(matchesSearch) : archivedDeals;

  const toUsd = (value, currency) => Number(value || 0) * (exchangeRates[currency] ?? (currency === 'USD' || !currency ? 1 : 0));

  const stageTotal = (stageId) =>
    filteredDeals.filter((d) => d.stage_id === stageId).reduce((sum, d) => sum + toUsd(d.value, d.currency), 0);

  const contactName = (d) => (d.contacts ? `${d.contacts.first_name || ''} ${d.contacts.last_name || ''}`.trim() : null);

  if (!pipeline) return <SkeletonPage />;

  const VIEW_TABS = [
    { key: 'board', icon: LayoutGrid },
    { key: 'list', icon: List },
    { key: 'value', icon: DollarSign },
    { key: 'archive', icon: Archive },
  ];

  return (
    <div>
      {/* Header superior: título + búsqueda + nuevo */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div className="flex items-center gap-2">
          <PageTitle icon={TitleIcon}>Pipeline</PageTitle>
          <Info size={15} className="text-brand-muted" />
        </div>
        <div className="flex items-center gap-2 md:gap-3 flex-wrap">
          <select
            aria-label="Filtrar por país"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className={`px-3 py-2 rounded-full text-xs font-manrope border bg-brand-panel ${countryFilter ? 'border-brand-violet/50 text-brand-ice' : 'border-brand-border text-brand-muted'}`}
          >
            <option value="">Todos los países</option>
            {COUNTRY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="Sin especificar">Sin especificar</option>
          </select>
          {ownerFilter && (
            <button
              onClick={() => setOwnerFilter('')}
              title="Quitar el filtro por vendedor"
              className="flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-manrope border bg-brand-violet/15 border-brand-violet/50 text-brand-ice"
            >
              <User size={14} /> {deals.find((d) => d.owner_id === ownerFilter)?.team_members?.full_name || 'Un vendedor'} · quitar
            </button>
          )}
          {(noActivityCount > 0 || onlyNoActivity) && (
            <button
              onClick={() => {
                setOnlyNoActivity((v) => !v);
                if (view === 'archive') setView('board');
              }}
              title="Tratos abiertos sin próxima actividad agendada o con la actividad vencida"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-manrope border transition ${
                onlyNoActivity
                  ? 'bg-red-500/15 border-red-500/50 text-red-200'
                  : 'bg-brand-panel border-brand-border text-red-300 hover:border-red-500/50'
              }`}
            >
              <CalendarX size={14} />
              {onlyNoActivity ? 'Quitar filtro' : `${noActivityCount} sin actividad al día`}
            </button>
          )}
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en el pipeline..."
              className="pl-9 pr-3 py-2 w-40 sm:w-64 rounded-full bg-brand-panel border border-brand-border text-sm focus:outline-none focus:border-brand-violet"
            />
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="w-9 h-9 rounded-full bg-gradient-to-r from-brand-violet to-brand-magenta flex items-center justify-center hover:opacity-90 transition flex-shrink-0"
          >
            <Plus size={18} />
          </button>
          <input ref={fileInputRef} type="file" accept=".csv" onChange={handleFileSelect} className="hidden" />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="px-3 py-2 rounded-full bg-brand-panel border border-brand-border text-xs hover:border-brand-violet transition flex items-center gap-1.5 disabled:opacity-50 flex-shrink-0"
          >
            <Upload size={13} /> <span className="hidden sm:inline">{importing ? 'Importando...' : 'Importar CSV'}</span>
          </button>
        </div>
      </div>

      {importResult && (
        <div className={`mb-4 px-4 py-3 rounded-lg text-sm ${importResult.error ? 'bg-red-500/10 border border-red-500/30 text-red-300' : 'bg-green-500/10 border border-green-500/30 text-green-300'}`}>
          {importResult.error ? importResult.error : (
            <>
              {importResult.created} deals importados al pipeline "{pipeline.name}".
              {importResult.errors?.length > 0 && ` ${importResult.errors.length} filas con error.`}
            </>
          )}
          <button onClick={() => setImportResult(null)} className="ml-3 text-xs underline">Cerrar</button>
        </div>
      )}

      {/* Toolbar: vistas + nuevo trato + conteo + selector de pipeline */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-2">
          <div className="flex bg-brand-panel border border-brand-border rounded-2xl p-1">
            {VIEW_TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setView(tab.key)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${view === tab.key ? 'bg-gradient-to-r from-brand-violet to-brand-magenta' : 'text-brand-muted hover:text-brand-white'}`}
              >
                <tab.icon size={15} />
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 bg-gradient-to-r from-brand-violet to-brand-magenta hover:opacity-90 rounded-lg text-sm font-medium flex items-center gap-1.5"
          >
            <Plus size={15} /> Trato
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-sm text-brand-muted">
            <span>{(view === 'archive' ? filteredArchivedDeals.filter((d) => archiveFilter === 'todos' || d.status === archiveFilter) : filteredDeals).length} tratos</span>
            <Info size={13} />
          </div>

          <PipelineSelector
            pipelines={pipelines}
            pipelineId={pipelineId}
            onSelect={(id) => setPipelineId(id)}
            onPipelinesChanged={(updated) => setPipelines(updated)}
            onCreateClick={() => navigate('/settings?seccion=embudos')}
          />
        </div>
      </div>

      <AddDealModal
        open={showForm}
        onClose={() => setShowForm(false)}
        pipelines={pipelines}
        pipelineId={pipelineId}
        onCreated={() => loadDeals(pipelineId)}
        onImportClick={() => { setShowForm(false); fileInputRef.current?.click(); }}
      />

      {/* ── VISTA TABLERO (kanban) ── */}
      {scheduledNotice && (
        <div className="mb-3 px-4 py-2.5 rounded-xl border border-green-500/30 bg-green-500/10 text-green-200 text-sm flex items-center justify-between">
          <span>{scheduledNotice}</span>
          <button onClick={() => setScheduledNotice('')} className="text-xs underline">Cerrar</button>
        </div>
      )}
      {onlyNoActivity && view !== 'archive' && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-red-500/40 bg-red-500/10 text-sm flex items-center gap-3 flex-wrap">
          <CalendarX size={16} className="text-red-300 shrink-0" />
          <span className="text-red-100">
            Mostrando <b>{filteredDeals.length}</b> de {searchedDeals.length} tratos abiertos: <b>{noneCount}</b> sin próxima actividad y <b>{lateCount}</b> con la actividad vencida.
            {' '}Haz clic en la etiqueta roja de cada tarjeta para agendarle una.
          </span>
          <button onClick={() => setOnlyNoActivity(false)} className="ml-auto px-3 py-1 rounded-lg border border-red-500/40 text-xs text-red-100 hover:bg-red-500/20">
            Ver todos los tratos
          </button>
        </div>
      )}
      {onlyNoActivity && noActivityCount === 0 && view !== 'archive' && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-green-500/30 bg-green-500/10 text-green-200 text-sm">
          Todos los tratos abiertos de este embudo tienen su próxima actividad al día.
        </div>
      )}
      {view === 'board' && (
        <div className="relative">
          {/* Flechas fijas para moverse entre columnas — más confiable que depender de la
              barra de scroll delgada, que además queda lejos (al fondo del tablero, que
              puede ser muy alto según cuántos tratos tenga la etapa con más tarjetas). */}
          {/* Portal directo a document.body — position:fixed no bastaba: algún ancestro en
              este árbol tiene un transform aplicado, y eso convierte a "fixed" en relativo
              a ESE ancestro (limitación conocida de CSS), no al viewport. El portal se
              salta el problema del todo. */}
          {createPortal(
            <>
              <button
                onClick={() => scrollBoard(-1)}
                className="fixed left-2 md:left-[248px] top-1/2 -translate-y-1/2 z-[100] w-8 h-8 rounded-full bg-brand-panel border border-brand-border shadow-lg flex items-center justify-center hover:border-brand-violet hover:text-brand-ice transition"
                title="Desplazar a la izquierda"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => scrollBoard(1)}
                className="fixed right-2 top-1/2 -translate-y-1/2 z-[100] w-8 h-8 rounded-full bg-brand-panel border border-brand-border shadow-lg flex items-center justify-center hover:border-brand-violet hover:text-brand-ice transition"
                title="Desplazar a la derecha"
              >
                <ChevronRight size={16} />
              </button>
            </>,
            document.body
          )}
          <div ref={boardScrollRef} className="board-scroll flex gap-3 md:gap-4 overflow-x-auto pb-4 -mx-4 px-4 md:mx-0 md:px-0">
          {pipeline.pipeline_stages.sort((a, b) => a.position - b.position).map((stage) => {
            const stageDeals = filteredDeals.filter((d) => d.stage_id === stage.id);
            return (
              <div
                key={stage.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDrop(stage.id, e.dataTransfer.getData('dealId'))}
                className="w-64 md:w-72 flex-shrink-0 rounded-2xl bg-white/[0.02] border border-brand-border p-2.5"
              >
                <div
                  draggable
                  onDragStart={() => onStageDragStart(stage.id)}
                  onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setStageDragOverId(stage.id); onStageDragOver(stage.id); }}
                  onDragEnd={onStageDragEnd}
                  className={`flex items-center gap-2 justify-between mb-1 px-1 py-1 rounded-lg cursor-grab active:cursor-grabbing group transition ${stageDragOverId === stage.id ? 'bg-brand-violet/10' : ''}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <GripVertical size={12} className="text-brand-muted opacity-0 group-hover:opacity-60 transition flex-shrink-0" />
                    {stage.color && <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: stage.color }} />}
                    <span className="text-sm font-manrope font-semibold truncate">{stage.name}</span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-brand-muted mb-3 px-1">
                  <DollarSign size={12} />
                  <span className="font-manrope">${Math.round(stageTotal(stage.id)).toLocaleString('es-CO')} USD</span>
                  <span>· {stageDeals.length} tratos</span>
                </div>

                <div className="space-y-2 min-h-[40px]">
                  {stageDeals.slice(0, visibleCount[stage.id] || 40).map((deal, i) => {
                    const cName = contactName(deal);
                    const overdue = isOverdue(deal);
                    return (
                      <div
                        key={deal.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('dealId', deal.id)}
                        onClick={() => navigate(`/deals/${deal.id}`)}
                        className="relative card-elevated rounded-2xl p-3.5 cursor-pointer group overflow-hidden stagger-item hover:border-white/20"
                        style={{ animationDelay: `${Math.min(i, 20) * 20}ms` }}
                      >
                        {deal.probability >= 70 && (
                          <div className="absolute top-0 left-0 right-0 h-0.5 bg-brand-violet" />
                        )}
                        <div className="text-sm font-manrope font-medium mb-0.5">{deal.title}</div>
                        {cardFields.contact && cName && <div className="text-xs text-brand-muted mb-0.5">{cName}</div>}
                        {cardFields.company && deal.companies?.name && <div className="text-xs text-brand-muted mb-2">{deal.companies.name}</div>}
                        {cardFields.value && Number(deal.value) > 0 && (
                          <div className="text-sm text-brand-white font-headline font-semibold mb-2">
                            <Money value={deal.value} currency={deal.currency} stack />
                          </div>
                        )}
                        <div className="flex items-center justify-between mt-2">
                          {cardFields.avatar && (
                            <div className="w-6 h-6 rounded-full bg-brand-bg border border-brand-border flex items-center justify-center text-[10px] text-brand-muted font-manrope">
                              {cName ? initials(cName) : <User size={12} />}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 ml-auto">
                            {deal.form_response && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); navigate(`/deals/${deal.id}?tab=respuestas`); }}
                                title={`Respondió «${deal.form_response.form || 'un formulario'}» el ${new Date(deal.form_response.last_at).toLocaleDateString('es', { day: 'numeric', month: 'short' })}${deal.form_response.count > 1 ? ` (${deal.form_response.count} veces)` : ''} — clic para ver sus respuestas`}
                                aria-label="Ver respuestas del formulario"
                                className="flex items-center gap-1 text-[10px] font-manrope text-brand-ice bg-brand-violet/15 border border-brand-violet/35 rounded-full px-1.5 py-0.5 hover:bg-brand-violet/30"
                              >
                                <ClipboardCheck size={11} /> Respondió
                              </button>
                            )}
                            {cardFields.next_activity && (() => {
                              const st = nextActivityState(deal);
                              if (st === 'none') return (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setScheduleFor(deal); }}
                                  title="Sin próxima actividad — clic para agendar una"
                                  className="flex items-center gap-1 text-[10px] font-manrope text-red-300 bg-red-500/10 border border-red-500/30 rounded-full px-1.5 py-0.5 hover:bg-red-500/25"
                                >
                                  <CalendarX size={11} /> Agendar
                                </button>
                              );
                              if (st === 'late') return (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setScheduleFor(deal); }}
                                  title={`Actividad vencida: ${deal.next_activity.title || ''} — clic para agendar la siguiente`}
                                  className="flex items-center gap-1 text-[10px] font-manrope text-red-300 hover:text-red-100"
                                >
                                  <CalendarClock size={12} /> {new Date(deal.next_activity.due_date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                                </button>
                              );
                              if (st === 'ok') return (
                                <span title={deal.next_activity.title || 'Próxima actividad'} className="flex items-center gap-1 text-[10px] font-manrope text-brand-muted">
                                  <CalendarClock size={12} /> {new Date(deal.next_activity.due_date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                                </span>
                              );
                              return null;
                            })()}
                            {cardFields.due_date_warning && overdue && <AlertTriangle size={14} className="text-yellow-400" title="Fecha de cierre vencida" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {stageDeals.length === 0 && (
                    <div className="text-brand-muted text-xs text-center py-6 border border-dashed border-brand-border/70 rounded-xl">
                      Sin tratos
                    </div>
                  )}
                  {stageDeals.length > (visibleCount[stage.id] || 40) && (
                    <button
                      onClick={() => setVisibleCount((v) => ({ ...v, [stage.id]: (v[stage.id] || 40) + 40 }))}
                      className="w-full py-2 rounded-lg text-xs text-brand-muted hover:text-brand-ice hover:bg-brand-panel/60 transition border border-dashed border-brand-border"
                    >
                      Cargar {Math.min(40, stageDeals.length - (visibleCount[stage.id] || 40))} más ({stageDeals.length - (visibleCount[stage.id] || 40)} restantes)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* ── VISTA LISTA (tabla plana, todos los abiertos) ── */}
      {view === 'list' && (
        <div className="bg-brand-panel border border-brand-border rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-brand-panel/80 text-brand-muted text-left">
              <tr>
                <th className="px-4 py-3 font-manrope font-normal">Trato</th>
                <th className="px-4 py-3 font-manrope font-normal">Contacto</th>
                <th className="px-4 py-3 font-manrope font-normal">Empresa</th>
                <th className="px-4 py-3 font-manrope font-normal">Etapa</th>
                <th className="px-4 py-3 font-manrope font-normal">Valor</th>
                <th className="px-4 py-3 font-manrope font-normal">Prob.</th>
              </tr>
            </thead>
            <tbody>
              {filteredDeals.slice(0, flatVisibleCount).map((deal, i) => (
                <tr
                  key={deal.id}
                  onClick={() => navigate(`/deals/${deal.id}`)}
                  className="border-t border-brand-border row-hover cursor-pointer stagger-item"
                  style={{ animationDelay: `${Math.min(i, 25) * 15}ms` }}
                >
                  <td className="px-4 py-3">{deal.title}</td>
                  <td className="px-4 py-3 text-brand-muted">{contactName(deal) || '—'}</td>
                  <td className="px-4 py-3 text-brand-muted">{deal.companies?.name || '—'}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-xs font-manrope bg-brand-violet/15 text-brand-ice">
                      {deal.pipeline_stages?.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-brand-ice font-manrope">
                    {Number(deal.value) > 0 ? <Money value={deal.value} currency={deal.currency} stack /> : '—'}
                  </td>
                  <td className="px-4 py-3 text-brand-muted font-manrope">{deal.probability}%</td>
                </tr>
              ))}
              {filteredDeals.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-brand-muted text-sm">Sin tratos abiertos.</td></tr>
              )}
            </tbody>
          </table>
          {filteredDeals.length > flatVisibleCount && (
            <button
              onClick={() => setFlatVisibleCount((n) => n + 100)}
              className="w-full py-2.5 text-xs text-brand-muted hover:text-brand-ice hover:bg-brand-bg/60 transition border-t border-brand-border"
            >
              Cargar 100 más ({filteredDeals.length - flatVisibleCount} restantes)
            </button>
          )}
        </div>
      )}

      {/* ── VISTA VALOR (ordenado por valor, con total corrido) ── */}
      {view === 'value' && (() => {
        // Se ordena y se acumula en USD (convertido) — si no, un trato en COP con un
        // número grande (ej. 2.450.000) se vería como el más valioso aunque en dólares
        // reales sea de los más chicos, y el % iría mal por mezclar monedas.
        const sorted = [...filteredDeals].sort((a, b) => toUsd(b.value, b.currency) - toUsd(a.value, a.currency));
        const total = sorted.reduce((sum, d) => sum + toUsd(d.value, d.currency), 0);
        let running = 0;
        // El acumulado depende del orden completo, así que se calcula sobre TODO antes de recortar para renderizar.
        const withRunning = sorted.map((deal) => {
          const usdValue = toUsd(deal.value, deal.currency);
          running += usdValue;
          const pct = total ? Math.round((usdValue / total) * 100) : 0;
          return { deal, running, pct };
        });
        const visible = withRunning.slice(0, flatVisibleCount);
        return (
          <div>
            <div className="mb-4 bg-brand-panel border border-brand-border rounded-2xl p-4 flex items-center justify-between">
              <span className="text-sm text-brand-muted">Valor total del pipeline (mezcla de monedas)</span>
              <span className="text-xl font-headline font-semibold bg-gradient-to-r from-brand-violet to-brand-magenta bg-clip-text text-transparent">
                ${total.toLocaleString('es-CO')}
              </span>
            </div>
            <div className="bg-brand-panel border border-brand-border rounded-2xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-brand-panel/80 text-brand-muted text-left">
                  <tr>
                    <th className="px-4 py-3 font-manrope font-normal">Trato</th>
                    <th className="px-4 py-3 font-manrope font-normal">Etapa</th>
                    <th className="px-4 py-3 font-manrope font-normal">Valor</th>
                    <th className="px-4 py-3 font-manrope font-normal">% del total</th>
                    <th className="px-4 py-3 font-manrope font-normal">Acumulado</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ deal, running, pct }, i) => (
                    <tr
                      key={deal.id}
                      onClick={() => navigate(`/deals/${deal.id}`)}
                      className="border-t border-brand-border row-hover cursor-pointer stagger-item"
                      style={{ animationDelay: `${Math.min(i, 25) * 15}ms` }}
                    >
                      <td className="px-4 py-3">{deal.title}</td>
                      <td className="px-4 py-3 text-brand-muted text-xs">{deal.pipeline_stages?.name}</td>
                      <td className="px-4 py-3 text-brand-ice font-manrope"><Money value={deal.value} currency={deal.currency} stack /></td>
                      <td className="px-4 py-3 text-brand-muted font-manrope">{pct}%</td>
                      <td className="px-4 py-3 text-brand-muted font-manrope">${Math.round(running).toLocaleString('es-CO')} USD</td>
                    </tr>
                  ))}
                  {sorted.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-10 text-center text-brand-muted text-sm">Sin tratos abiertos.</td></tr>
                  )}
                </tbody>
              </table>
              {sorted.length > flatVisibleCount && (
                <button
                  onClick={() => setFlatVisibleCount((n) => n + 100)}
                  className="w-full py-2.5 text-xs text-brand-muted hover:text-brand-ice hover:bg-brand-bg/60 transition border-t border-brand-border"
                >
                  Cargar 100 más ({sorted.length - flatVisibleCount} restantes)
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── VISTA ARCHIVO (ganados/perdidos) ── */}
      {view === 'archive' && (
        <div className="bg-brand-panel border border-brand-border rounded-2xl overflow-hidden">
          <div className="flex items-center gap-2 p-3 border-b border-brand-border">
            {[
              { key: 'todos', label: 'Todos' },
              { key: 'ganado', label: 'Ganados' },
              { key: 'perdido', label: 'Perdidos' },
            ].map((f) => (
              <button
                key={f.key}
                onClick={() => { setArchiveFilter(f.key); setFlatVisibleCount(100); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-manrope transition ${
                  archiveFilter === f.key
                    ? 'bg-gradient-to-r from-brand-violet to-brand-magenta text-white'
                    : 'text-brand-muted hover:text-brand-white hover:bg-brand-bg'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <table className="w-full text-sm">
            <thead className="bg-brand-panel/80 text-brand-muted text-left">
              <tr>
                <th className="px-4 py-3 font-manrope font-normal">Trato</th>
                <th className="px-4 py-3 font-manrope font-normal">Empresa</th>
                <th className="px-4 py-3 font-manrope font-normal">Valor</th>
                <th className="px-4 py-3 font-manrope font-normal">Resultado</th>
                <th className="px-4 py-3 font-manrope font-normal">Cerrado</th>
              </tr>
            </thead>
            <tbody>
              {filteredArchivedDeals
                .filter((d) => archiveFilter === 'todos' || d.status === archiveFilter)
                .slice(0, flatVisibleCount)
                .map((deal, i) => (
                <tr
                  key={deal.id}
                  onClick={() => navigate(`/deals/${deal.id}`)}
                  className="border-t border-brand-border row-hover cursor-pointer stagger-item"
                  style={{ animationDelay: `${Math.min(i, 25) * 15}ms` }}
                >
                  <td className="px-4 py-3">{deal.title}</td>
                  <td className="px-4 py-3 text-brand-muted">{deal.companies?.name || '—'}</td>
                  <td className="px-4 py-3 text-brand-ice font-manrope">
                    {Number(deal.value) > 0 ? <Money value={deal.value} currency={deal.currency} stack /> : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-manrope ${deal.status === 'ganado' ? 'bg-green-500/15 text-green-300' : 'bg-red-500/15 text-red-300'}`}>
                      {deal.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-brand-muted font-manrope text-xs">
                    {deal.closed_at ? new Date(deal.closed_at).toLocaleDateString() : '—'}
                  </td>
                </tr>
              ))}
              {filteredArchivedDeals.filter((d) => archiveFilter === 'todos' || d.status === archiveFilter).length === 0 && (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-brand-muted text-sm">Sin tratos {archiveFilter === 'todos' ? 'ganados o perdidos' : archiveFilter + 's'} todavía.</td></tr>
              )}
            </tbody>
          </table>
          {archivedDeals.filter((d) => archiveFilter === 'todos' || d.status === archiveFilter).length > flatVisibleCount && (
            <button
              onClick={() => setFlatVisibleCount((n) => n + 100)}
              className="w-full py-2.5 text-xs text-brand-muted hover:text-brand-ice hover:bg-brand-bg/60 transition border-t border-brand-border"
            >
              Cargar 100 más ({archivedDeals.filter((d) => archiveFilter === 'todos' || d.status === archiveFilter).length - flatVisibleCount} restantes)
            </button>
          )}
        </div>
      )}
      {scheduleFor && (
        <NewActivityModal
          presetDeal={scheduleFor}
          onClose={() => setScheduleFor(null)}
          onCreated={() => {
            setScheduledNotice(`Actividad agendada para «${scheduleFor.title}».`);
            setScheduleFor(null);
            loadDeals(pipelineId);
          }}
        />
      )}
    </div>
  );
}
