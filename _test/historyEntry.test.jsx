import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import HistoryEntry, { parseSummary } from '../src/components/HistoryEntry.jsx';

const NOTA = 'Reunión con Gladis (Tecnología, Super MU). Super MU tiene 14 tiendas en Medellín y 35 access points. Mario presentó pantallas ($100.000 COP/mes por pantalla), música ($50.000 COP/mes por sede) y BitWiFi ($40.000 COP/mes por AP con demo gratis). Gladis mostró interés en pilotear BitWiFi pronto. Próximos pasos: Mario envía presentación y propuesta con valores unitarios; Gladis revisa con Daniela Walker (Mercadeo) y Juan Gabriel (Gerencia); se retoma seguimiento después del 10 de enero.';

describe('Historial: resumen de reunión', () => {
  it('separa el texto en párrafos y los próximos pasos en lista', () => {
    const p = parseSummary(NOTA);
    expect(p.paragraphs.length).toBeGreaterThan(1);
    expect(p.title).toBe('Próximos pasos');
    expect(p.items).toHaveLength(3);
    expect(p.items[0]).toMatch(/^Mario envía presentación/);
  });
  it('sin «Próximos pasos» devuelve solo párrafos', () => {
    const p = parseSummary('Llamó el cliente. Pidió precios.');
    expect(p.items).toEqual([]);
    expect(p.paragraphs.join(' ')).toBe('Llamó el cliente. Pidió precios.');
  });
  it('muestra autor, tipo, lista de pasos y «Ver todo» en textos largos', () => {
    render(<ul><HistoryEntry last item={{ kind: 'actividad', activityType: 'reunion', actor: 'Mario Ramos', date: '2026-12-17T19:00:00Z', label: NOTA + ' ' + 'Detalle adicional. '.repeat(10) }} /></ul>);
    expect(screen.getByText('Mario Ramos')).toBeTruthy();
    expect(screen.getByText('Reunión')).toBeTruthy();
    expect(screen.getByText('Próximos pasos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Ver todo/ }));
    expect(screen.getByRole('button', { name: /Ver menos/ })).toBeTruthy();
  });
  it('un cambio de etapa se muestra como «de → a»', () => {
    render(<ul><HistoryEntry last item={{ kind: 'cambio', actor: 'Mario Ramos', date: '2026-12-17T19:00:00Z', from: 'Prospecto', to: 'Contactado', label: 'x' }} /></ul>);
    expect(screen.getByText('Prospecto')).toBeTruthy();
    expect(screen.getByText('Contactado')).toBeTruthy();
    expect(screen.getByText('Cambio de etapa')).toBeTruthy();
  });
});
