import {
  Injectable,
  signal,
  computed,
  inject,
  effect
} from '@angular/core';

import type { Producto } from '../datos/productos';

import type {
  EstadoCarrito,
  ProductoCarrito
} from '../modelos/estado-carrito';

import type {
  OperacionSync,
  TipoOperacionSync,
  DatosOperacionSync
} from '../modelos/operacion-sync';

import { StorageService } from './storage.service';
import { CarritoStorage } from './carrito-storage';
import { Auth } from './auth';

// Mantener compatibilidad con las pantallas existentes.
export type { ProductoCarrito } from '../modelos/estado-carrito';

@Injectable({
  providedIn: 'root'
})
export class Carrito {

  private readonly storage = inject(StorageService);
  private readonly carritoStorage = inject(CarritoStorage);
  private readonly auth = inject(Auth);

  private readonly claveAnterior = 'novamarket_carrito';

  private readonly claveActual = computed(() => {

    if (!this.auth.inicializado()) {
      return null;
    }

    return this.carritoStorage.obtenerClave(
      this.auth.usuarioId()
    );

  });

  // Estado interno del carrito.
  private readonly estado = signal<EstadoCarrito | null>(null);

  private readonly claveCargada = signal<string | null>(null);

  private readonly listo = signal(false);

  private readonly estadoError = signal('');

  readonly error = this.estadoError.asReadonly();

  // Control de operaciones consecutivas.
  private cola: Promise<void> = Promise.resolve();

  private versionCarga = 0;

  // Verificar que el carrito corresponde a la sesión actual.
  readonly inicializado = computed(() =>

    this.listo() &&
    this.claveActual() !== null &&
    this.claveActual() === this.claveCargada()

  );

  // Productos disponibles para las pantallas.
  readonly productos = computed(() =>

    this.inicializado()
      ? this.estado()?.productos ?? []
      : []

  );

  // Operaciones pendientes del usuario actual.
  readonly operacionesPendientes = computed(() =>

    this.inicializado()
      ? this.estado()?.operacionesPendientes ?? []
      : []

  );

  readonly cantidadPendientes = computed(() =>

    this.operacionesPendientes().length

  );

  // Indicar si existe una base inicial por reconciliar.
  readonly basePendiente = computed(() =>

    this.inicializado() &&
    this.estado() !== null &&
    this.estado()?.basePendiente !== null

  );

  // Cantidad total de productos.
  readonly cantidadTotal = computed(() =>

    this.productos().reduce(
      (total, producto) => total + producto.cantidad,
      0
    )

  );

  // Importe total del carrito.
  readonly total = computed(() =>

    this.productos().reduce(
      (total, producto) =>
        total + producto.precio * producto.cantidad,
      0
    )

  );

  constructor() {

    // Recuperar el carrito cuando cambia la sesión.
    effect(() => {

      const clave = this.claveActual();

      const usuarioId = this.auth.usuarioId();

      const version = ++this.versionCarga;

      this.listo.set(false);

      this.claveCargada.set(null);

      this.estado.set(null);

      this.estadoError.set('');

      if (clave === null) {
        return;
      }

      void this.encolar(async () => {

        try {

          await this.cargarCarrito(
            usuarioId,
            clave,
            version
          );

        } catch (error) {

          if (
            version === this.versionCarga &&
            clave === this.claveActual()
          ) {

            this.estadoError.set(
              'No se pudo recuperar el carrito.'
            );

          }

          console.error(
            'Error al cargar carrito:'
        );

        }

      });

    });

  }

  // Ejecutar las operaciones locales de forma ordenada.
  private encolar(
    operacion: () => Promise<void>
  ): Promise<void> {

    const resultado = this.cola.then(operacion);

    this.cola = resultado.catch(error => {

      console.error(
        'Error en operación del carrito:'
        );

    });

    return resultado;

  }

  // Recuperar el estado persistente.
  private async cargarCarrito(
    usuarioId: string | null,
    clave: string,
    version: number
  ): Promise<void> {

    const estado = await this.carritoStorage.cargar(
      usuarioId
    );

    // Validar la base inicial antes de utilizar el estado.
    if (
      estado.basePendiente !== null &&
      !Array.isArray(estado.basePendiente)
    ) {

      throw new Error(
        'La base inicial del carrito no es válida.'
      );

    }

    if (
      usuarioId === null &&
      (
        estado.basePendiente !== null ||
        estado.operacionesPendientes.length > 0
      )
    ) {

      throw new Error(
        'El carrito visitante contiene datos de sincronización.'
      );

    }

    // Evitar mostrar datos de una sesión anterior.
    if (
      version !== this.versionCarga ||
      clave !== this.claveActual()
    ) {
      return;
    }

    this.estado.set(estado);

    this.claveCargada.set(clave);

    this.listo.set(true);

    console.log(
      'Carrito recuperado:',
      estado.productos.length,
      'productos y',
      estado.operacionesPendientes.length,
      'operaciones pendientes'
    );

  }

  // Consultar el carrito original sin modificarlo.
  async consultarCarritoAnterior(): Promise<ProductoCarrito[]> {

    const datos = await this.storage.obtener<
      ProductoCarrito[]
    >(this.claveAnterior);

    if (Array.isArray(datos)) {
      return datos;
    }

    const anteriores = localStorage.getItem(
      this.claveAnterior
    );

    if (!anteriores) {
      return [];
    }

    try {

      const productos = JSON.parse(anteriores);

      return Array.isArray(productos)
        ? productos
        : [];

    } catch (error) {

      console.error(
        'Error al consultar carrito anterior:'
        );

      return [];

    }

  }

  // Crear una operación única de sincronización.
  private crearOperacion(
    usuarioId: string,
    tipo: TipoOperacionSync,
    datos: DatosOperacionSync
  ): OperacionSync {

    return {

      operacion_id: crypto.randomUUID(),

      usuario_id: usuarioId,

      tipo_operacion: tipo,

      datos: { ...datos },

      creado_en: new Date().toISOString()

    };

  }

  // Modificar productos y registrar la operación.
  private modificar(
    tipo: TipoOperacionSync,
    datos: DatosOperacionSync,
    cambio: (
      lista: ProductoCarrito[]
    ) => ProductoCarrito[]
  ): Promise<void> {

    const clave = this.claveActual();

    const usuarioId = this.auth.usuarioId();

    const version = this.versionCarga;

    if (!clave || !this.inicializado()) {

      return Promise.reject(
        new Error(
          'El carrito todavía no está disponible.'
        )
      );

    }

    return this.encolar(async () => {

      if (
        clave !== this.claveActual() ||
        version !== this.versionCarga ||
        !this.inicializado()
      ) {

        throw new Error(
          'La sesión cambió durante la operación.'
        );

      }

      const actual = this.estado();

      if (
        !actual ||
        actual.usuario_id !== usuarioId
      ) {

        throw new Error(
          'No se encontró el estado del usuario.'
        );

      }

      const productos = cambio(
        actual.productos.map(producto => ({
          ...producto
        }))
      );

      // Evitar registrar acciones sin cambios reales.
      if (
        JSON.stringify(productos) ===
        JSON.stringify(actual.productos)
      ) {
        return;
      }

      const pendientes = [
        ...actual.operacionesPendientes
      ];

      // Solo los clientes autenticados generan operaciones.
      if (usuarioId !== null) {

        pendientes.push(

          this.crearOperacion(
            usuarioId,
            tipo,
            datos
          )

        );

      }

      const nuevoEstado: EstadoCarrito = {

        ...actual,

        productos,

        operacionesPendientes: pendientes,

        actualizado_en: new Date().toISOString()

      };

      // Guardar productos y cola en una misma escritura.
      await this.carritoStorage.guardar(
        usuarioId,
        nuevoEstado
      );

      // Actualizar la interfaz si continúa la misma sesión.
      if (
        clave === this.claveActual() &&
        version === this.versionCarga
      ) {

        this.estado.set(nuevoEstado);

        console.log(
          'Operaciones pendientes:',
          pendientes.length
        );

      }

    });

  }
    // Obtener una copia segura del estado para sincronizar.
  obtenerEstadoSincronizacion(): {
    estado: EstadoCarrito;
    version: number;
  } | null {

    const usuarioId = this.auth.usuarioId();
    const actual = this.estado();

    if (
      !usuarioId ||
      !this.inicializado() ||
      !actual ||
      actual.usuario_id !== usuarioId
    ) {
      return null;
    }

    return {
      estado: structuredClone(actual),
      version: this.versionCarga
    };

  }

  // Validar que continúa el mismo contexto del carrito.
  private contextoSincronizacionValido(
    usuarioId: string,
    version: number
  ): boolean {

    return (
      this.auth.inicializado() &&
      this.auth.usuarioId() === usuarioId &&
      this.inicializado() &&
      this.versionCarga === version &&
      this.claveActual() ===
        this.carritoStorage.obtenerClave(usuarioId) &&
      this.estado()?.usuario_id === usuarioId
    );

  }

  // Persistir una confirmación sin sobrescribir otra sesión.
  private async persistirConfirmacion(
    usuarioId: string,
    version: number,
    nuevoEstado: EstadoCarrito
  ): Promise<void> {

    if (
      !this.contextoSincronizacionValido(
        usuarioId,
        version
      )
    ) {
      throw new Error(
        'El contexto del carrito cambió.'
      );
    }

    await this.carritoStorage.guardar(
      usuarioId,
      nuevoEstado
    );

    if (
      this.contextoSincronizacionValido(
        usuarioId,
        version
      )
    ) {
      this.estado.set(nuevoEstado);
    }

  }

  // Confirmar una conciliación inicial exitosa.
  confirmarConciliacion(
    usuarioId: string,
    conciliacionId: string,
    version: number
  ): Promise<void> {

    return this.encolar(async () => {

      if (
        !this.contextoSincronizacionValido(
          usuarioId,
          version
        )
      ) {
        throw new Error(
          'La sesión cambió durante la conciliación.'
        );
      }

      const actual = this.estado();

      if (
        !actual ||
        !conciliacionId ||
        actual.conciliacionId !== conciliacionId
      ) {
        throw new Error(
          'El identificador de conciliación no coincide.'
        );
      }

      // La conciliación ya fue confirmada localmente.
      if (actual.basePendiente === null) {
        return;
      }

      const nuevoEstado: EstadoCarrito = {

        ...actual,

        basePendiente: null,

        actualizado_en: new Date().toISOString()

      };

      await this.persistirConfirmacion(
        usuarioId,
        version,
        nuevoEstado
      );

    });

  }

  // Confirmar exclusivamente la primera operación pendiente.
  confirmarOperacion(
    usuarioId: string,
    operacionId: string,
    version: number
  ): Promise<void> {

    return this.encolar(async () => {

      if (
        !this.contextoSincronizacionValido(
          usuarioId,
          version
        )
      ) {
        throw new Error(
          'La sesión cambió durante la sincronización.'
        );
      }

      const actual = this.estado();

      if (!actual) {
        throw new Error(
          'No se encontró el estado del carrito.'
        );
      }

      if (actual.basePendiente !== null) {
        throw new Error(
          'La conciliación inicial todavía está pendiente.'
        );
      }

      const primera =
        actual.operacionesPendientes[0];

      if (
        !primera ||
        !operacionId ||
        primera.operacion_id !== operacionId ||
        primera.usuario_id !== usuarioId
      ) {
        throw new Error(
          'La operación confirmada no coincide con la cola.'
        );
      }

      const nuevoEstado: EstadoCarrito = {

        ...actual,

        operacionesPendientes:
          actual.operacionesPendientes.slice(1),

        actualizado_en: new Date().toISOString()

      };

      await this.persistirConfirmacion(
        usuarioId,
        version,
        nuevoEstado
      );

    });

  }

  // Agregar un producto.
  async agregar(producto: Producto): Promise<void> {

    await this.modificar(

      'agregar',

      {
        producto_id: producto.id,
        cantidad: 1
      },

      lista => {

        const existente = lista.find(
          item => item.id === producto.id
        );

        if (existente) {

          return lista.map(item =>

            item.id === producto.id

              ? {
                  ...item,
                  cantidad: item.cantidad + 1
                }

              : item

          );

        }

        return [
          ...lista,
          {
            ...producto,
            cantidad: 1
          }
        ];

      }

    );

  }

  // Aumentar una unidad.
  async aumentar(id: number): Promise<void> {

    await this.modificar(

      'aumentar',

      {
        producto_id: id,
        cantidad: 1
      },

      lista => lista.map(producto =>

        producto.id === id

          ? {
              ...producto,
              cantidad: producto.cantidad + 1
            }

          : producto

      )

    );

  }

  // Disminuir una unidad sin bajar de uno.
  async disminuir(id: number): Promise<void> {

    await this.modificar(

      'disminuir',

      {
        producto_id: id,
        cantidad: 1
      },

      lista => lista.map(producto =>

        producto.id === id

          ? {
              ...producto,
              cantidad: Math.max(
                1,
                producto.cantidad - 1
              )
            }

          : producto

      )

    );

  }

  // Eliminar un producto.
  async eliminar(id: number): Promise<void> {

    await this.modificar(

      'eliminar',

      {
        producto_id: id
      },

      lista => lista.filter(
        producto => producto.id !== id
      )

    );

  }

  // Vaciar el carrito.
  async vaciar(): Promise<void> {

    await this.modificar(

      'vaciar',

      {},

      () => []

    );

  }

}
