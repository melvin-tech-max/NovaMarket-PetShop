
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi
} from 'vitest';

import { SincronizacionAutomatica } from './sincronizacion-automatica';
import { Sincronizacion } from './sincronizacion';
import { Auth } from './auth';
import { Carrito } from './carrito';
import { NetworkService } from './network.service';

describe('SincronizacionAutomatica', () => {

  let service: SincronizacionAutomatica;

  type SesionPrueba = {
    user: { id: string };
    access_token: string;
    expires_at?: number;
  };

  const sesionInicial: SesionPrueba = {
    user: { id: 'usuario-prueba-a' },
    access_token: 'token-ficticio-a'
  };

  const sesion = signal<SesionPrueba | null>(null);

  const conectado = signal<boolean | null>(true);

  const authInicializado = signal(true);

  const carritoInicializado = signal(true);

  const basePendiente =
    signal<{ id: number; cantidad: number }[] | null>(null);

  const pendientes = signal(0);

  const motorOcupado = signal(false);

  const estado = signal('inactivo');

  const sincronizar = vi.fn(async () => {
    basePendiente.set(null);
    pendientes.set(0);
    estado.set('completado');
  });

  // Permitir que Angular procese los efectos
  // y las operaciones asincronas simuladas.
  async function estabilizar(): Promise<void> {

    for (let i = 0; i < 8; i++) {
      TestBed.tick();
      await Promise.resolve();
    }

  }

  beforeEach(() => {

    sincronizar.mockReset();

    sincronizar.mockImplementation(async () => {
      basePendiente.set(null);
      pendientes.set(0);
      estado.set('completado');
    });

    sesion.set(sesionInicial);
    conectado.set(true);
    authInicializado.set(true);
    carritoInicializado.set(true);
    basePendiente.set(null);
    pendientes.set(0);
    motorOcupado.set(false);
    estado.set('inactivo');

    TestBed.configureTestingModule({
      providers: [
        {
          provide: Auth,
          useValue: {
            sesion,
            inicializado: authInicializado
          }
        },
        {
          provide: NetworkService,
          useValue: {
            conectado
          }
        },
        {
          provide: Carrito,
          useValue: {
            inicializado: carritoInicializado,
            basePendiente,
            cantidadPendientes: pendientes
          }
        },
        {
          provide: Sincronizacion,
          useValue: {
            ejecutando: motorOcupado,
            estado,
            sincronizar
          }
        }
      ]
    });

    service = TestBed.inject(
      SincronizacionAutomatica
    );

  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('1. crea el coordinador sin sincronizar antes de activarlo', async () => {

    pendientes.set(3);

    await estabilizar();

    expect(service).toBeTruthy();

    expect(sincronizar).not.toHaveBeenCalled();

  });

  it('2. no sincroniza una cola vacia', async () => {

    service.iniciar();

    await estabilizar();

    expect(sincronizar).not.toHaveBeenCalled();

  });

  it('3. no sincroniza usuarios visitantes', async () => {

    sesion.set(null);
    pendientes.set(3);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).not.toHaveBeenCalled();

  });

  it('4. conserva las operaciones sin internet', async () => {

    conectado.set(false);
    pendientes.set(3);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).not.toHaveBeenCalled();

    expect(pendientes()).toBe(3);

  });

  it('5. sincroniza automaticamente al reconectar', async () => {

    conectado.set(false);
    pendientes.set(3);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).not.toHaveBeenCalled();

    conectado.set(true);

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    expect(pendientes()).toBe(0);

  });

  it('6. sincroniza operaciones pendientes al iniciar', async () => {

    pendientes.set(5);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    expect(pendientes()).toBe(0);

  });

  it('7. sincroniza nuevas operaciones estando conectado', async () => {

    service.iniciar();

    await estabilizar();

    expect(sincronizar).not.toHaveBeenCalled();

    pendientes.set(1);

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    expect(pendientes()).toBe(0);

  });

  it('8. sincroniza una conciliacion inicial pendiente', async () => {

    basePendiente.set([
      { id: 3, cantidad: 5 }
    ]);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    expect(basePendiente()).toBeNull();

  });

  it('9. espera cuando el motor esta ocupado', async () => {

    motorOcupado.set(true);
    pendientes.set(2);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).not.toHaveBeenCalled();

    motorOcupado.set(false);

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

  });

  it('10. evita ejecuciones automaticas simultaneas', async () => {

    let finalizar!: () => void;

    sincronizar.mockImplementationOnce(
      () => new Promise<void>(resolve => {
        finalizar = () => {
          pendientes.set(0);
          estado.set('completado');
          resolve();
        };
      })
    );

    pendientes.set(3);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    pendientes.set(4);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    finalizar();

    await estabilizar();

    expect(pendientes()).toBe(0);

  });

  it('11. bloquea los reintentos infinitos ante errores', async () => {

    pendientes.set(3);

    sincronizar.mockImplementationOnce(async () => {
      estado.set('error');
    });

    service.iniciar();

    await estabilizar();
    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    expect(pendientes()).toBe(3);

  });

  it('12. permite reintentar despues de reconectar', async () => {

    pendientes.set(3);

    sincronizar.mockImplementationOnce(async () => {
      estado.set('error');
    });

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    conectado.set(false);

    await estabilizar();

    conectado.set(true);

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(2);

    expect(pendientes()).toBe(0);

  });

  it('13. permite sincronizar un nuevo contexto de sesion', async () => {

    pendientes.set(3);

    sincronizar.mockImplementationOnce(async () => {
      estado.set('error');
    });

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    carritoInicializado.set(false);

    sesion.set({
      user: { id: 'usuario-prueba-b' },
      access_token: 'token-ficticio-b'
    });

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    pendientes.set(2);
    carritoInicializado.set(true);

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(2);

    expect(pendientes()).toBe(0);

  });

  it('14. continua despues de completar un lote parcial', async () => {

    pendientes.set(101);

    sincronizar.mockImplementationOnce(async () => {
      pendientes.set(1);
      estado.set('parcial');
    });

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(2);

    expect(pendientes()).toBe(0);

    expect(estado()).toBe('completado');

  });

  it('15. espera la renovacion de una sesion expirada', async () => {

    sesion.set({
      ...sesionInicial,
      expires_at: Math.floor(Date.now() / 1000) - 60
    });

    pendientes.set(3);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).not.toHaveBeenCalled();

    sesion.set({
      ...sesionInicial,
      access_token: 'token-renovado',
      expires_at: Math.floor(Date.now() / 1000) + 3600
    });

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    expect(pendientes()).toBe(0);

  });

  it('16. bloquea un lote parcial sin progreso', async () => {

    pendientes.set(101);

    sincronizar.mockImplementationOnce(async () => {
      estado.set('parcial');
    });

    service.iniciar();

    await estabilizar();
    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    expect(pendientes()).toBe(101);

  });

  it('17. recupera el modo automatico despues de una sincronizacion manual exitosa', async () => {

    pendientes.set(3);

    sincronizar.mockImplementationOnce(async () => {
      estado.set('error');
    });

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    // Simular una sincronizacion manual exitosa.
    motorOcupado.set(true);

    await estabilizar();

    pendientes.set(0);
    estado.set('completado');
    motorOcupado.set(false);

    await estabilizar();

    // Simular una nueva operacion del cliente.
    pendientes.set(1);

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(2);

    expect(pendientes()).toBe(0);

  });

  it('18. espera la reconexion si se pierde internet durante un lote', async () => {

    let finalizar!: () => void;

    sincronizar.mockImplementationOnce(
      () => new Promise<void>(resolve => {

        finalizar = () => {
          estado.set('error');
          resolve();
        };

      })
    );

    pendientes.set(3);

    service.iniciar();

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(1);

    conectado.set(false);

    await estabilizar();

    finalizar();

    await estabilizar();

    expect(pendientes()).toBe(3);

    expect(sincronizar).toHaveBeenCalledTimes(1);

    conectado.set(true);

    await estabilizar();

    expect(sincronizar).toHaveBeenCalledTimes(2);

    expect(pendientes()).toBe(0);

  });

});
