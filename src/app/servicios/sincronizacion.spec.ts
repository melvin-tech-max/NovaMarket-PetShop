import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Sincronizacion } from './sincronizacion';
import { Auth } from './auth';
import { Carrito } from './carrito';
import { NetworkService } from './network.service';
import { SupabaseService } from './supabase.service';

const usuario = '11111111-1111-4111-8111-111111111111';
const conciliacion = '22222222-2222-4222-8222-222222222222';
const sesionInicial = { user: { id: usuario }, access_token: 'token-ficticio' };
function operacion(n: number) {
  return {
    operacion_id: `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`,
    usuario_id: usuario,
    tipo_operacion: 'agregar',
    datos: { producto_id: 1, cantidad: 1 },
    creado_en: '2026-01-01T00:00:00Z'
  };
}
type Operacion = ReturnType<typeof operacion>;
type Respuesta = { data: Record<string, unknown> | null; error: { message: string } | null };

describe('Sincronizacion', () => {
  let service: Sincronizacion;
  let estado: { usuario_id: string; basePendiente: {id: number; cantidad: number}[] | null; conciliacionId: string; operacionesPendientes: Operacion[] };
  const sesion = signal<typeof sesionInicial | null>(null);
  const conectado = signal<boolean | null>(true);
  const inicializado = signal(true);
  const rpc = vi.fn(async (nombre: string, args: Record<string, unknown>): Promise<Respuesta> => {
    return { data: { exito: true, duplicada: false, mensaje: 'OK', ...(nombre === 'conciliar_carrito_inicial' ? { conciliacion_id: args['p_conciliacion_id'] } : { operacion_id: args['p_operacion_id'] }) }, error: null };
  });
  const crearCliente = vi.fn((_token: string) => ({ rpc }));
  const confirmarConciliacion = vi.fn(async (_usuario: string, id: string, _version: number) => {
    expect(id).toBe(estado.conciliacionId);
    estado.basePendiente = null;
  });
  const confirmarOperacion = vi.fn(async (_usuario: string, id: string, _version: number) => {
    expect(estado.operacionesPendientes[0]?.operacion_id).toBe(id);
    estado.operacionesPendientes.shift();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    sesion.set(sesionInicial);
    conectado.set(true);
    inicializado.set(true);
    estado = { usuario_id: usuario, basePendiente: null, conciliacionId: conciliacion, operacionesPendientes: [] };
    TestBed.configureTestingModule({ providers: [
      { provide: Auth, useValue: { sesion, inicializado } },
      { provide: NetworkService, useValue: { conectado } },
      { provide: Carrito, useValue: { obtenerEstadoSincronizacion: () => ({ estado: structuredClone(estado), version: 1 }), confirmarConciliacion, confirmarOperacion } },
      { provide: SupabaseService, useValue: { crearClienteSincronizacion: crearCliente } }
    ] });
    service = TestBed.inject(Sincronizacion);
  });
  afterEach(() => TestBed.resetTestingModule());

  it('1. crea el servicio sin solicitudes', () => {
    expect(service).toBeTruthy(); expect(service.estado()).toBe('inactivo'); expect(rpc).not.toHaveBeenCalled();
  });
  it('2. rechaza una sesion ausente', async () => {
    sesion.set(null); await service.sincronizar(); expect(service.estado()).toBe('error'); expect(rpc).not.toHaveBeenCalled(); expect(crearCliente).not.toHaveBeenCalled();
  });
  it('3. rechaza la falta de conexion', async () => {
    conectado.set(false); await service.sincronizar(); expect(service.estado()).toBe('error'); expect(rpc).not.toHaveBeenCalled();
  });
  it('4. concilia antes de procesar operaciones', async () => {
    estado.basePendiente = [{id: 1, cantidad: 4}]; estado.operacionesPendientes = [operacion(1)];
    await service.sincronizar();
    expect(crearCliente).toHaveBeenCalledWith('token-ficticio');
    expect(rpc).toHaveBeenNthCalledWith(1, 'conciliar_carrito_inicial', {p_conciliacion_id: conciliacion, p_datos_base: [{producto_id: 1, cantidad: 4}]});
    expect(rpc).toHaveBeenNthCalledWith(2, 'sincronizar_carrito', {p_operacion_id: operacion(1).operacion_id, p_tipo_operacion: 'agregar', p_producto_id: 1});
    expect(confirmarConciliacion).toHaveBeenCalledWith(usuario, conciliacion, 1); expect(estado.basePendiente).toBeNull(); expect(service.estado()).toBe('completado');
  });
  it('5. respeta el orden FIFO', async () => {
    estado.operacionesPendientes = [operacion(1), operacion(2), operacion(3)]; await service.sincronizar();
    expect(rpc.mock.calls.map(c => c[1]['p_operacion_id'])).toEqual([1,2,3].map(n => operacion(n).operacion_id));
    expect(confirmarOperacion.mock.calls.map(c => c[1])).toEqual([1,2,3].map(n => operacion(n).operacion_id)); expect(estado.operacionesPendientes).toHaveLength(0); expect(service.estado()).toBe('completado');
  });
  it('6. finaliza una cola vacia sin RPC', async () => {
    await service.sincronizar(); expect(rpc).not.toHaveBeenCalled(); expect(service.estado()).toBe('completado');
  });
  it('7. impide ejecuciones simultaneas', async () => {
    estado.operacionesPendientes = [operacion(1)]; const primera = service.sincronizar(); expect(service.ejecutando()).toBe(true); await service.sincronizar(); await primera; expect(rpc).toHaveBeenCalledTimes(1); expect(service.ejecutando()).toBe(false);
  });
  it('8. conserva la cola ante error del servidor', async () => {
    estado.operacionesPendientes = [operacion(1), operacion(2)]; rpc.mockResolvedValueOnce({data: null, error: {message: 'Error simulado'}}); await service.sincronizar(); expect(service.estado()).toBe('error'); expect(estado.operacionesPendientes).toEqual([operacion(1), operacion(2)]); expect(confirmarOperacion).not.toHaveBeenCalled(); expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('9. rechaza una confirmacion con UUID incorrecto', async () => {
    estado.operacionesPendientes = [operacion(1)]; rpc.mockResolvedValueOnce({data: {exito: true, duplicada: false, mensaje: 'OK', operacion_id: operacion(2).operacion_id}, error: null}); await service.sincronizar(); expect(service.estado()).toBe('error'); expect(confirmarOperacion).not.toHaveBeenCalled(); expect(estado.operacionesPendientes).toHaveLength(1);
  });
  it('10. acepta una operacion duplicada confirmada', async () => {
    estado.operacionesPendientes = [operacion(1)]; rpc.mockResolvedValueOnce({data: {exito: true, duplicada: true, mensaje: 'Ya procesada', operacion_id: operacion(1).operacion_id}, error: null}); await service.sincronizar(); expect(confirmarOperacion).toHaveBeenCalledWith(usuario, operacion(1).operacion_id, 1); expect(service.estado()).toBe('completado'); expect(estado.operacionesPendientes).toHaveLength(0);
  });
  it('11. detiene la confirmacion si cambia la sesion', async () => {
    estado.operacionesPendientes = [operacion(1)]; rpc.mockImplementationOnce(async () => { sesion.set({user: {id: 'otro-usuario'}, access_token: 'otro-token'}); return {data: {exito: true, duplicada: false, mensaje: 'OK', operacion_id: operacion(1).operacion_id}, error: null}; }); await service.sincronizar(); expect(confirmarOperacion).not.toHaveBeenCalled(); expect(estado.operacionesPendientes).toHaveLength(1); expect(service.estado()).toBe('inactivo'); expect(service.mensaje()).toBe(''); expect(service.ejecutando()).toBe(false);
  });
  it('12. conserva la operacion si se pierde la conexion', async () => {
    estado.operacionesPendientes = [operacion(1)]; rpc.mockImplementationOnce(async () => { conectado.set(false); return {data: {exito: true, duplicada: false, mensaje: 'OK', operacion_id: operacion(1).operacion_id}, error: null}; }); await service.sincronizar(); expect(service.estado()).toBe('error'); expect(confirmarOperacion).not.toHaveBeenCalled(); expect(estado.operacionesPendientes).toHaveLength(1);
  });
  it('13. conserva la operacion si falla la persistencia simulada', async () => {
    estado.operacionesPendientes = [operacion(1)]; confirmarOperacion.mockRejectedValueOnce(new Error('Storage simulado')); await service.sincronizar(); expect(service.estado()).toBe('error'); expect(estado.operacionesPendientes).toEqual([operacion(1)]); expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('14. devuelve resultado parcial al alcanzar 100 operaciones', async () => {
    estado.operacionesPendientes = Array.from({length: 101}, (_, i) => operacion(i+1)); await service.sincronizar(); expect(rpc).toHaveBeenCalledTimes(100); expect(confirmarOperacion).toHaveBeenCalledTimes(100); expect(estado.operacionesPendientes).toEqual([operacion(101)]); expect(service.estado()).toBe('parcial'); expect(service.ejecutando()).toBe(false);
  });
  it('15. libera el bloqueo y permite reintentar con el mismo UUID', async () => {
    estado.operacionesPendientes = [operacion(1)]; rpc.mockResolvedValueOnce({data: null, error: {message: 'Error simulado'}}); await service.sincronizar(); expect(service.estado()).toBe('error'); expect(service.ejecutando()).toBe(false); await service.sincronizar(); expect(service.estado()).toBe('completado'); expect(rpc).toHaveBeenCalledTimes(2); expect(rpc.mock.calls[0][1]).toEqual(rpc.mock.calls[1][1]); expect(estado.operacionesPendientes).toHaveLength(0); expect(service.ejecutando()).toBe(false);
  });
});