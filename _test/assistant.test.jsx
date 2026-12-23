import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { parseBlocks } from '../src/components/assistant/MiniMarkdown';

vi.mock('../src/lib/api', () => ({ api: { post: vi.fn() }, clearApiCache: vi.fn() }));
import { api } from '../src/lib/api';
import AssistantWidget from '../src/components/assistant/AssistantWidget';

describe('Asistente Bit', () => {
  afterEach(() => cleanup());
  it('solo lo ven admin, operaciones y outbound', () => {
    const { container, rerender } = render(<AssistantWidget role="wifi_partner" name="Socio" />);
    expect(container.firstChild).toBeNull();
    rerender(<AssistantWidget role="outbound" name="Marta Ruiz" />);
    expect(screen.getByLabelText('Abrir asistente Bit')).toBeTruthy();
  });

  it('el chat pide confirmación antes de ejecutar y luego confirma', async () => {
    sessionStorage.clear();
    api.post.mockImplementation(async (path, body) => {
      if (path === '/api/assistant/chat') return { reply: 'Dejé la tarea lista.', pending: [{ token: 'tok1', tool: 'bitcrm_create_task', label: 'Crear una tarea', args: { title: 'Llamar a Pizza Hut', priority: 'alta' } }] };
      if (path === '/api/assistant/confirm') return { ok: true };
      throw new Error('ruta inesperada');
    });
    render(<AssistantWidget role="admin" name="Mario Ramos" />);
    fireEvent.click(screen.getByLabelText('Abrir asistente Bit'));
    expect(screen.getByText('Hola, Mario')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/Escribe tu pregunta/), { target: { value: 'crea una tarea' } });
    fireEvent.click(screen.getByLabelText('Enviar'));
    await waitFor(() => expect(screen.getByText('Dejé la tarea lista.')).toBeTruthy());
    expect(screen.getByText('Llamar a Pizza Hut')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalledWith('/api/assistant/confirm', expect.anything()); // nada se ejecuta solo
    fireEvent.click(screen.getByText('Confirmar'));
    await waitFor(() => expect(screen.getByText(/Ya está en el CRM/)).toBeTruthy());
    expect(api.post).toHaveBeenCalledWith('/api/assistant/confirm', { token: 'tok1' });
  });

  it('descartar no ejecuta nada', async () => {
    sessionStorage.clear(); api.post.mockReset();
    api.post.mockResolvedValue({ reply: 'Listo', pending: [{ token: 't2', tool: 'bitcrm_create_deal', label: 'Crear un trato', args: { title: 'Nuevo' } }] });
    render(<AssistantWidget role="operaciones" name="Ana" />);
    fireEvent.click(screen.getByLabelText('Abrir asistente Bit'));
    fireEvent.click(screen.getByText('¿Qué tareas tengo pendientes o vencidas?'));
    await waitFor(() => expect(screen.getByText('Descartar')).toBeTruthy());
    fireEvent.click(screen.getByText('Descartar'));
    expect(screen.getByText('Descartada')).toBeTruthy();
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('el texto del asistente se interpreta como listas, tablas y negrita sin HTML crudo', () => {
    const b = parseBlocks('Resumen\n\n- uno\n- **dos**\n\n| A | B |\n|---|---|\n| 1 | 2 |');
    expect(b.map((x) => x.type)).toEqual(['p', 'ul', 'table']);
    expect(b[2].rows).toEqual([['A', 'B'], ['1', '2']]);
  });
});
