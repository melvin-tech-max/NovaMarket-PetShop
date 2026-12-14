import {
  Injectable,
  inject,
  effect,
  signal,
  untracked
} from '@angular/core';

import { Auth } from './auth';
import { Carrito } from './carrito';
import { NetworkService } from './network.service';
import { Sincronizacion } from './sincronizacion';

type ContextoAutomatico = {
  usuarioId: string;
  token: string;
  ciclo: number;
};

@Injectable({
  providedIn: 'root'
})
export class SincronizacionAutomatica {

  private readonly auth = inject(Auth);

  private readonly carrito = inject(Carrito);

  private readonly network = inject(NetworkService);

  private readonly sincronizacion = inject(Sincronizacion);

  private readonly activo = signal(false);

  private readonly ejecutando = signal(false);

  private cicloConexion = 0;

  private conexionAnterior = false;

  private contextoBloqueado: ContextoAutomatico | null = null;

  constructor() {

    effect(() => {

      const activo = this.activo();

      const conectado =
        this.network.conectado() === true;

      const autenticacionLista =
        this.auth.inicializado();

      const sesion = this.auth.sesion();

      const carritoListo =
        this.carrito.inicializado();

      const basePendiente =
        this.carrito.basePendiente();

      const pendientes =
        this.carrito.cantidadPendientes();

      const motorOcupado =
        this.sincronizacion.ejecutando();

      const coordinadorOcupado =
        this.ejecutando();

      const estadoMotor =
        this.sincronizacion.estado();

      // Identificar una nueva oportunidad de conexion.
      if (conectado && !this.conexionAnterior) {
        this.cicloConexion++;
      }

      this.conexionAnterior = conectado;

      // Liberar el bloqueo cuando cambia el contexto.
      if (
        this.contextoBloqueado &&
        (
          this.contextoBloqueado.usuarioId !==
            sesion?.user.id ||

          this.contextoBloqueado.token !==
            sesion?.access_token ||

          this.contextoBloqueado.ciclo !==
            this.cicloConexion
        )
      ) {
        this.contextoBloqueado = null;
      }

      // Recuperar el modo automatico despues de
      // una sincronizacion manual completada.
      if (
        this.contextoBloqueado &&
        autenticacionLista &&
        carritoListo &&
        !motorOcupado &&
        !coordinadorOcupado &&
        estadoMotor === 'completado' &&
        !basePendiente &&
        pendientes === 0
      ) {
        this.contextoBloqueado = null;
      }

      // Verificar las condiciones de ejecucion.
      if (
        !activo ||
        !conectado ||
        !autenticacionLista ||
        !sesion?.user.id ||
        !sesion.access_token ||
        !carritoListo ||
        motorOcupado ||
        coordinadorOcupado ||
        (!basePendiente && pendientes === 0)
      ) {
        return;
      }

      // Esperar una sesion valida.
      if (
        sesion.expires_at !== undefined &&
        sesion.expires_at <=
          Math.floor(Date.now() / 1000)
      ) {
        return;
      }

      // Evitar reintentos dentro de un contexto bloqueado.
      if (this.contextoBloqueado !== null) {
        return;
      }

      const contexto: ContextoAutomatico = {
        usuarioId: sesion.user.id,
        token: sesion.access_token,
        ciclo: this.cicloConexion
      };

      untracked(() => {
        void this.ejecutar(contexto);
      });

    });

  }

  iniciar(): void {

    if (this.activo()) {
      return;
    }

    this.activo.set(true);

    console.log(
      'Sincronización automática activada.'
    );

  }

  private async ejecutar(
    contexto: ContextoAutomatico
  ): Promise<void> {

    this.ejecutando.set(true);

    const pendientesAntes =
      this.carrito.cantidadPendientes();

    const baseAntes =
      Boolean(this.carrito.basePendiente());

    try {

      console.log(
        'Iniciando sincronización automática.'
      );

      await this.sincronizacion.sincronizar();

      const sesionActual = this.auth.sesion();

      // No interpretar resultados de otra sesion.
      if (
        sesionActual?.user.id !== contexto.usuarioId ||
        sesionActual?.access_token !== contexto.token
      ) {
        return;
      }

      const estado =
        this.sincronizacion.estado();

      const pendientesDespues =
        this.carrito.cantidadPendientes();

      const baseDespues =
        Boolean(this.carrito.basePendiente());

      const huboProgreso =
        pendientesDespues < pendientesAntes ||
        (baseAntes && !baseDespues);

      // Bloquear resultados parciales sin progreso.
      if (
        estado === 'parcial' &&
        !huboProgreso
      ) {

        this.contextoBloqueado = contexto;

        console.warn(
          'Sincronización automática detenida: lote sin progreso.'
        );

        return;

      }

      // Detener reintentos automaticos ante errores.
      if (
        estado !== 'completado' &&
        estado !== 'parcial'
      ) {

        this.contextoBloqueado = contexto;

        console.warn(
          'Sincronización automática detenida.'
        );

        return;

      }

      console.log(
        'Lote automático finalizado:',
        estado
      );

    } catch (error) {

      this.contextoBloqueado = contexto;

      console.error(
        'Error de sincronización automática:'
        );

    } finally {

      this.ejecutando.set(false);

    }

  }

}
