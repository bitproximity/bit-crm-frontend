import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { api } from '../lib/api';
import HistoryEntry from './HistoryEntry';

// Notas y actividades de un contacto o empresa (y, si se pasan, de sus tratos), en línea de tiempo.
export default function EntityHistory({ entityType, entityId, deals = [], bare = false }) {
  const [items, setItems] = useState(null);
  const dealKey = deals.map((d) => d.id).join(',');

  useEffect(() => {
    let on = true;
    const targets = [{ type: entityType, id: entityId, ctx: null }, ...deals.slice(0, 15).map((d) => ({ type: 'deal', id: d.id, ctx: d.title }))];
    Promise.all(targets.map((t) => api.get(`/api/activities/for/${t.type}/${t.id}`).then((rows) => (Array.isArray(rows) ? rows : []).map((a) => ({ a, ctx: t.ctx }))).catch(() => [])))
      .then((groups) => {
        if (!on) return;
        setItems(groups.flat().map(({ a, ctx }) => ({
          kind: a.type === 'nota' ? 'nota' : 'actividad',
          date: a.occurred_at || a.created_at,
          actor: a.team_members?.full_name,
          label: a.summary || a.title || '',
          activityType: a.type,
          context: ctx,
        })).filter((x) => x.label).sort((x, y) => new Date(y.date) - new Date(x.date)));
      });
    return () => { on = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityType, entityId, dealKey]);

  const body = items === null ? (
    <div className="text-brand-muted text-sm py-4">Cargando...</div>
  ) : items.length === 0 ? (
    <div className="text-brand-muted text-sm py-5 text-center border border-dashed border-brand-border rounded-xl">Sin notas ni actividades todavía.</div>
  ) : (
    <ul>{items.map((it, i) => <HistoryEntry key={i} item={it} last={i === items.length - 1} />)}</ul>
  );
  if (bare) return body;
  return (
    <div>
      <div className="flex items-center gap-2 font-manrope font-medium text-sm mb-3">
        <span className="w-7 h-7 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center"><History size={13} className="text-brand-ice" /></span>
        Historial{items && items.length > 0 && <span className="text-xs text-brand-muted">{items.length}</span>}
      </div>
      {body}
    </div>
  );
}
