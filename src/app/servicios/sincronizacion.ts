import {
  Injectable,
  inject,
  computed,
  signal
} from '@angular/core';

import type {
  SupabaseClient
} from '@supabase/supabase-js';

import type {
  EstadoCarrito
} from '../modelos/estado-carrito';

import { Auth } from './auth';
import { Carrito } from './carrito';
import { NetworkService } from './network.service';
import { SupabaseService } from './supabase.service';


// Estados del proceso de sincronización.
export type EstadoSincronizacion =
  | 'inactivo'
  | 'sincronizando'
  | 'completado'
  | 'parcial'
  | 'error';


// Contexto independiente de una sincronización.
interface ContextoSincronizacion {

  usuarioId: string;

  version: number;

  accessToken: string;

  estado: EstadoCarrito;

  cliente: SupabaseClient;

}


@Injectable({
  providedIn: 'root'
})
export class Sincronizacion {

  private readonly auth = inject(Auth);

  private readonly carrito = inject(Carrito);

  private readonly network = inject(NetworkService);

  private readonly supabase = inject(SupabaseService);


  // Estado interno del proceso.
  private readonly estadoProceso =
    signal<EstadoSincronizacion>('inactivo');

  private readonly estadoMensaje = signal('');

  private readonly estadoEjecutando = signal(false);


  private readonly sesionProceso = signal<{
    usuarioId: string | null;
    token: string | null;
  } | null>(null);

  private readonly contextoVisible = computed(() => {
    const propietario = this.sesionProceso();
    const sesion = this.auth.sesion();
    return propietario !== null &&
      propietario.usuarioId === (sesion?.user.id ?? null) &&
      propietario.token === (sesion?.access_token ?? null);
  });

  // Señales públicas de solo lectura.
  readonly estado = computed<EstadoSincronizacion>(() =>
    this.contextoVisible() ? this.estadoProceso() : 'inactivo'
  );

  readonly mensaje = computed(() =>
    this.contextoVisible() ? this.estadoMensaje() : ''
  );

  readonly ejecutando =
    this.estadoEjecutando.asReadonly();


  // Ejecutar manualmente un lote de sincronización.
  async sincronizar(): Promise<void> {
    if (this.estadoEjecutando()) {
      return;
    }

    const sesionInicial = this.auth.sesion();
    const usuarioInicial = sesionInicial?.user.id ?? null;
    const tokenInicial = sesionInicial?.access_token ?? null;

    this.sesionProceso.set({ usuarioId: usuarioInicial, token: tokenInicial });
    this.estadoEjecutando.set(true);
    this.estadoProceso.set('sincronizando');
    this.estadoMensaje.set('Sincronizando carrito...');

    try {
      const contexto = this.crearContexto();
      await this.conciliarBaseInicial(contexto);
      const resultado = await this.procesarOperacionesPendientes(contexto);
      this.validarContexto(contexto);

      const actual = this.carrito.obtenerEstadoSincronizacion();
      if (!actual || actual.version !== contexto.version ||
          actual.estado.usuario_id !== contexto.usuarioId ||
          actual.estado.basePendiente !== null) {
        throw new Error('No se pudo verificar el estado final del carrito.');
      }

      const pendientes = actual.estado.operacionesPendientes.length;
      this.estadoProceso.set(pendientes > 0 ? 'parcial' : 'completado');
      this.estadoMensaje.set(
        `Operaciones confirmadas: ${resultado.procesadas}. Pendientes: ${pendientes}.`
      );
    } catch (error: unknown) {
      const sesionActual = this.auth.sesion();
      if ((sesionActual?.user.id ?? null) !== usuarioInicial ||
          (sesionActual?.access_token ?? null) !== tokenInicial) {
        this.estadoProceso.set('inactivo');
        this.estadoMensaje.set('');
      } else {
        this.estadoProceso.set('error');
        this.estadoMensaje.set(error instanceof Error ? error.message :
          'No se pudo completar la sincronización.');
      }
    } finally {
      this.estadoEjecutando.set(false);
    }
  }


  // Capturar el contexto de la sesión actual.
  private crearContexto(): ContextoSincronizacion {

    if (!this.auth.inicializado()) {

      throw new Error(
        'La autenticación todavía no está inicializada.'
      );

    }

    const sesion = this.auth.sesion();

    if (!sesion?.user?.id || !sesion.access_token) {

      throw new Error(
        'Se requiere una sesión autenticada.'
      );

    }

    if (this.network.conectado() !== true) {

      throw new Error(
        'No existe una conexión disponible.'
      );

    }

    const usuarioId = sesion.user.id;

    const accessToken = sesion.access_token;

    if (
      sesion.expires_at !== undefined &&
      sesion.expires_at <= Math.floor(Date.now() / 1000)
    ) {

      throw new Error(
        'El token de acceso ha expirado.'
      );

    }

    const snapshot =
      this.carrito.obtenerEstadoSincronizacion();

    if (
      !snapshot ||
      snapshot.estado.usuario_id !== usuarioId
    ) {

      throw new Error(
        'El carrito no corresponde al usuario autenticado.'
      );

    }

    if (
      snapshot.estado.operacionesPendientes.some(
        operacion => operacion.usuario_id !== usuarioId
      )
    ) {

      throw new Error(
        'Se encontraron operaciones de otro usuario.'
      );

    }

    const cliente =
      this.supabase.crearClienteSincronizacion(
        accessToken
      );

    return {

      usuarioId,

      version: snapshot.version,

      accessToken,

      estado: snapshot.estado,

      cliente

    };

  }


  // Conciliar la base inicial del carrito con PostgreSQL.
  private async conciliarBaseInicial(
    contexto: ContextoSincronizacion
  ): Promise<void> {

    // Verificar sesión, conexión y propietario.
    this.validarContexto(contexto);

    // Recuperar el estado local más reciente.
    const snapshot =
      this.carrito.obtenerEstadoSincronizacion();

    if (
      !snapshot ||
      snapshot.version !== contexto.version ||
      snapshot.estado.usuario_id !== contexto.usuarioId
    ) {

      throw new Error(
        'No se pudo recuperar el estado del carrito.'
      );

    }

    const estado = snapshot.estado;

    // Si la base ya fue conciliada, no repetirla.
    if (estado.basePendiente === null) {

      return;

    }

    const conciliacionId = estado.conciliacionId;

    const formatoUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    // Utilizar exclusivamente el UUID persistente.
    if (
      !conciliacionId ||
      !formatoUUID.test(conciliacionId)
    ) {

      throw new Error(
        'No existe un identificador de conciliación válido.'
      );

    }

    // Preparar los datos requeridos por PostgreSQL.
    const datosBase = estado.basePendiente.map(
      producto => ({

        producto_id: producto.id,

        cantidad: producto.cantidad

      })
    );

    // Validar los productos y sus cantidades.
    if (
      datosBase.some(
        producto =>
          !Number.isInteger(producto.producto_id) ||
          producto.producto_id <= 0 ||
          producto.producto_id > 2147483647 ||
          !Number.isInteger(producto.cantidad) ||
          producto.cantidad <= 0 ||
          producto.cantidad > 2147483647
      )
    ) {

      throw new Error(
        'La base inicial contiene productos o cantidades fuera del rango permitido.'
      );

    }

    // Evitar productos repetidos en la base inicial.
    const identificadores = new Set(
      datosBase.map(producto => producto.producto_id)
    );

    if (identificadores.size !== datosBase.length) {

      throw new Error(
        'La base inicial contiene productos duplicados.'
      );

    }

    // Verificar nuevamente antes de enviar la solicitud.
    this.validarContexto(contexto);

    // Ejecutar la conciliación utilizando el token fijo.
    const { data, error } = await contexto.cliente.rpc(
      'conciliar_carrito_inicial',
      {

        p_conciliacion_id: conciliacionId,

        p_datos_base: datosBase

      }
    );

    // Conservar la base pendiente ante errores.
    if (error) {

      throw new Error(
        'Error de conciliación: no se pudo confirmar la base inicial.'
      );

    }

    // Validar estrictamente la respuesta de PostgreSQL.
    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      data.exito !== true ||
      typeof data.duplicada !== 'boolean' ||
      typeof data.conciliacion_id !== 'string' ||
      data.conciliacion_id.toLowerCase() !==
        conciliacionId.toLowerCase() ||
      typeof data.mensaje !== 'string'
    ) {

      throw new Error(
        'La respuesta de conciliación no es válida.'
      );

    }

    // Verificar que la sesión continúa siendo válida.
    this.validarContexto(contexto);

    // Confirmar y persistir la conciliación local.
    await this.carrito.confirmarConciliacion(

      contexto.usuarioId,

      conciliacionId,

      contexto.version

    );

    // Verificar el contexto después de guardar.
    this.validarContexto(contexto);

    console.log(
      'Conciliación inicial confirmada.',
      'Duplicada:',
      data.duplicada
    );

  }


  // Procesar las operaciones pendientes en orden FIFO.
  private async procesarOperacionesPendientes(
    contexto: ContextoSincronizacion
  ): Promise<{
    procesadas: number;
    pendientes: number;
  }> {

    const formatoUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    const tiposPermitidos = [

      'agregar',

      'aumentar',

      'disminuir',

      'eliminar',

      'vaciar'

    ];

    // Limitar las operaciones por ejecución.
    const limiteOperaciones = 100;

    let operacionesProcesadas = 0;

    // Procesar una operación a la vez.
    while (operacionesProcesadas < limiteOperaciones) {

      // Verificar sesión, conexión y contexto.
      this.validarContexto(contexto);

      // Recuperar el estado local más reciente.
      const snapshot =
        this.carrito.obtenerEstadoSincronizacion();

      if (
        !snapshot ||
        snapshot.version !== contexto.version ||
        snapshot.estado.usuario_id !== contexto.usuarioId
      ) {

        throw new Error(
          'El contexto del carrito no es válido.'
        );

      }

      const estado = snapshot.estado;

      // La conciliación debe completarse primero.
      if (estado.basePendiente !== null) {

        throw new Error(
          'La conciliación inicial todavía está pendiente.'
        );

      }

      // Obtener exclusivamente la primera operación.
      const operacion = estado.operacionesPendientes[0];

      // Finalizar cuando no existan operaciones.
      if (!operacion) {

        return {
          procesadas: operacionesProcesadas,
          pendientes: 0
        };

      }

      // Validar propietario e identificador.
      if (
        operacion.usuario_id !== contexto.usuarioId ||
        typeof operacion.operacion_id !== 'string' ||
        !formatoUUID.test(operacion.operacion_id)
      ) {

        throw new Error(
          'La operación pendiente no es válida.'
        );

      }

      // Validar el tipo de operación.
      if (
        !tiposPermitidos.includes(
          operacion.tipo_operacion
        )
      ) {

        throw new Error(
          'Tipo de operación no permitido.'
        );

      }

      // Validar los datos de la operación.
      if (
        !operacion.datos ||
        typeof operacion.datos !== 'object' ||
        Array.isArray(operacion.datos)
      ) {

        throw new Error(
          'Los datos de la operación no son válidos.'
        );

      }

      // Validar cantidades unitarias de las operaciones.
      const requiereCantidadUnitaria =
        operacion.tipo_operacion === 'agregar' ||
        operacion.tipo_operacion === 'aumentar' ||
        operacion.tipo_operacion === 'disminuir';

      if (
        requiereCantidadUnitaria &&
        operacion.datos.cantidad !== 1
      ) {

        throw new Error(
          'La operación debe contener una cantidad unitaria.'
        );

      }

      let productoId: number | null = null;

      // Vaciar no requiere un identificador de producto.
      if (operacion.tipo_operacion !== 'vaciar') {

        const id = operacion.datos.producto_id;

        if (
          typeof id !== 'number' ||
          !Number.isInteger(id) ||
          id <= 0 ||
          id > 2147483647
        ) {

          throw new Error(
            'El identificador del producto no es válido.'
          );

        }

        productoId = id;

      }

      // Verificar el contexto antes de enviar.
      this.validarContexto(contexto);

      // Ejecutar la operación con el token fijo.
      const { data, error } =
        await contexto.cliente.rpc(
          'sincronizar_carrito',
          {

            p_operacion_id: operacion.operacion_id,

            p_tipo_operacion: operacion.tipo_operacion,

            p_producto_id: productoId

          }
        );

      // Detener el procesamiento ante cualquier error.
      if (error) {

        throw new Error(
          'Error de sincronización: no se pudo confirmar la operación.'
        );

      }

      // Validar la confirmación del servidor.
      if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data) ||
        data.exito !== true ||
        typeof data.duplicada !== 'boolean' ||
        typeof data.operacion_id !== 'string' ||
        data.operacion_id.toLowerCase() !==
          operacion.operacion_id.toLowerCase() ||
        typeof data.mensaje !== 'string'
      ) {

        throw new Error(
          'La respuesta de sincronización no es válida.'
        );

      }

      // Verificar nuevamente la sesión.
      this.validarContexto(contexto);

      // Confirmar exclusivamente la primera operación.
      await this.carrito.confirmarOperacion(

        contexto.usuarioId,

        operacion.operacion_id,

        contexto.version

      );

      // Verificar el contexto después de persistir.
      this.validarContexto(contexto);

      // Contabilizar únicamente operaciones confirmadas.
      operacionesProcesadas++;

      console.log(

        'Operación confirmada:',

        operacion.operacion_id,

        'Duplicada:',

        data.duplicada

      );

    }

    // Verificar el contexto al finalizar el lote.
    this.validarContexto(contexto);

    const snapshotFinal =
      this.carrito.obtenerEstadoSincronizacion();

    if (
      !snapshotFinal ||
      snapshotFinal.version !== contexto.version ||
      snapshotFinal.estado.usuario_id !== contexto.usuarioId ||
      snapshotFinal.estado.basePendiente !== null
    ) {

      throw new Error(
        'No se pudo verificar el resultado de la sincronización.'
      );

    }

    // Devolver el resultado real del procesamiento.
    return {

      procesadas: operacionesProcesadas,

      pendientes:
        snapshotFinal.estado.operacionesPendientes.length

    };

  }


  // Verificar que el contexto continúa siendo válido.
  private validarContexto(
    contexto: ContextoSincronizacion
  ): void {

    const sesion = this.auth.sesion();

    if (
      !this.auth.inicializado() ||
      !sesion ||
      sesion.user.id !== contexto.usuarioId ||
      sesion.access_token !== contexto.accessToken
    ) {

      throw new Error(
        'La sesión cambió durante la sincronización.'
      );

    }

    if (
      sesion.expires_at !== undefined &&
      sesion.expires_at <= Math.floor(Date.now() / 1000)
    ) {

      throw new Error(
        'El token de acceso ha expirado.'
      );

    }

    if (this.network.conectado() !== true) {

      throw new Error(
        'Se perdió la conexión durante la sincronización.'
      );

    }

    const snapshot =
      this.carrito.obtenerEstadoSincronizacion();

    if (
      !snapshot ||
      snapshot.version !== contexto.version ||
      snapshot.estado.usuario_id !== contexto.usuarioId
    ) {

      throw new Error(
        'El contexto del carrito cambió.'
      );

    }

  }

}
