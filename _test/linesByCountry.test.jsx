import { describe, it, expect } from 'vitest';
import { pivotLines } from '../src/components/LinesByCountryPanel';

const rows = [
  { line: 'Bit WiFi', country: 'Ecuador', month: '2026-10', status: 'ganado', count: 2, usd: 300 },
  { line: 'Bit WiFi', country: 'Colombia', month: '2026-11', status: 'ganado', count: 1, usd: 100 },
  { line: 'Bit Music', country: 'Sin especificar', month: '2026-11', status: 'ganado', count: 1, usd: 900 },
  { line: 'Bit WiFi', country: 'Ecuador', month: null, status: 'abierto', count: 5, usd: 5000 },
];
describe('Tablero por línea y país', () => {
  it('suma por línea y país; «Sin especificar» va al final', () => {
    const p = pivotLines(rows, { status: 'ganado' });
    expect(p.cols).toEqual(['Ecuador', 'Colombia', 'Sin especificar']);
    expect(p.rows[0].line).toBe('Bit Music');
    expect(p.rows.find((r) => r.line === 'Bit WiFi').total).toBe(400);
  });
  it('filtra por mes de cierre; los abiertos no dependen del mes', () => {
    expect(pivotLines(rows, { status: 'ganado', month: '2026-10' }).rows.map((r) => r.total)).toEqual([300]);
    expect(pivotLines(rows, { status: 'abierto', month: '2026-10' }).rows[0].total).toBe(5000);
  });
});
