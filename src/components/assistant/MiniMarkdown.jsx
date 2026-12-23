// Texto del asistente: párrafos, listas, **negrita**, `código` y tablas simples. Nada de HTML crudo (todo pasa por React).
import { Fragment } from 'react';

const inline = (text, key) => {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={`${key}-${i}`} className="font-semibold text-brand-white">{p.slice(2, -2)}</strong>;
    if (p.startsWith('`') && p.endsWith('`')) return <code key={`${key}-${i}`} className="px-1 py-0.5 rounded bg-white/10 text-[0.85em]">{p.slice(1, -1)}</code>;
    return <Fragment key={`${key}-${i}`}>{p}</Fragment>;
  });
};

const isRow = (l) => /^\s*\|.*\|\s*$/.test(l);
const isSep = (l) => /^\s*\|[\s:|-]+\|\s*$/.test(l);
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function parseBlocks(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i += 1; continue; }
    if (isRow(l)) {
      const rows = [];
      while (i < lines.length && isRow(lines[i])) { if (!isSep(lines[i])) rows.push(cells(lines[i])); i += 1; }
      blocks.push({ type: 'table', rows });
    } else if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      const ordered = /^\s*\d+[.)]\s+/.test(l);
      const items = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, '')); i += 1; }
      blocks.push({ type: ordered ? 'ol' : 'ul', items });
    } else if (/^#{1,4}\s+/.test(l)) {
      blocks.push({ type: 'h', text: l.replace(/^#{1,4}\s+/, '') }); i += 1;
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && !isRow(lines[i]) && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) && !/^#{1,4}\s+/.test(lines[i])) { para.push(lines[i]); i += 1; }
      blocks.push({ type: 'p', text: para.join('\n') });
    }
  }
  return blocks;
}

export default function MiniMarkdown({ text }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed font-manrope">
      {parseBlocks(text).map((b, i) => {
        if (b.type === 'h') return <div key={i} className="font-semibold text-brand-white">{inline(b.text, i)}</div>;
        if (b.type === 'ul') return <ul key={i} className="list-disc pl-5 space-y-1">{b.items.map((t, j) => <li key={j}>{inline(t, `${i}-${j}`)}</li>)}</ul>;
        if (b.type === 'ol') return <ol key={i} className="list-decimal pl-5 space-y-1">{b.items.map((t, j) => <li key={j}>{inline(t, `${i}-${j}`)}</li>)}</ol>;
        if (b.type === 'table') {
          const [head, ...body] = b.rows;
          return (
            <div key={i} className="overflow-x-auto rounded-lg border border-brand-border">
              <table className="w-full text-xs">
                <thead><tr>{head.map((c, j) => <th key={j} className="text-left font-medium text-brand-muted px-2.5 py-1.5 whitespace-nowrap">{inline(c, `${i}-h${j}`)}</th>)}</tr></thead>
                <tbody>{body.map((r, k) => <tr key={k} className="border-t border-brand-border">{r.map((c, j) => <td key={j} className="px-2.5 py-1.5 align-top">{inline(c, `${i}-${k}-${j}`)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
        return <p key={i} className="whitespace-pre-wrap">{inline(b.text, i)}</p>;
      })}
    </div>
  );
}
