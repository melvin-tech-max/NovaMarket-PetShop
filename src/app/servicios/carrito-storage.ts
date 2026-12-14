import {
  Injectable,
  inject
} from '@angular/core';

import { StorageService } from './storage.service';

import type {
  EstadoCarrito,
  ProductoCarrito
} from '../modelos/estado-carrito';

@Injectable({
  providedIn: 'root'
})
export class CarritoStorage {

  private readonly storage = inject(StorageService);

  // Obtener la clave correspondiente al usuario.
  obtenerClave(usuarioId: string | null): string {

    return usuarioId
      ? `novamarket_carrito_${usuarioId}`
      : 'novamarket_carrito_visitante';

  }

  // Crear un estado inicial del carrito.
  private crearEstado(
    usuarioId: string | null,
    productos: ProductoCarrito[] = []
  ): EstadoCarrito {

    return {

      version: 1,

      usuario_id: usuarioId,

      productos,

      basePendiente: usuarioId
        ? productos.map(producto => ({ ...producto }))
        : null,

      conciliacionId: null,

      operacionesPendientes: [],

      actualizado_en: new Date().toISOString()

    };

  }

  // Validar la estructura y el propietario del estado.
  private validarEstado(
    usuarioId: string | null,
    estado: EstadoCarrito
  ): void {

    if (
      estado.version !== 1 ||
      estado.usuario_id !== usuarioId ||
      !Array.isArray(estado.productos) ||
      !Array.isArray(estado.operacionesPendientes) ||
      (
        estado.basePendiente !== null &&
        !Array.isArray(estado.basePendiente)
      )
    ) {

      throw new Error(
        'El estado almacenado del carrito no es válido.'
      );

    }

    if (
      estado.operacionesPendientes.some(
        operacion =>
          operacion.usuario_id !== usuarioId
      )
    ) {

      throw new Error(
        'Se encontraron operaciones de otro usuario.'
      );

    }

    if (
      usuarioId === null &&
      (
        estado.basePendiente !== null ||
        estado.operacionesPendientes.length > 0 ||
        estado.conciliacionId != null
      )
    ) {

      throw new Error(
        'El carrito visitante contiene datos de sincronización.'
      );

    }

    // Validar el identificador cuando ya existe.
    if (estado.conciliacionId != null) {

      const formatoUUID =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      if (
        typeof estado.conciliacionId !== 'string' ||
        !formatoUUID.test(estado.conciliacionId)
      ) {

        throw new Error(
          'El identificador de conciliación no es válido.'
        );

      }

    }

  }

  // Preparar y persistir el identificador de conciliación.
  private async prepararConciliacion(
    usuarioId: string | null,
    estado: EstadoCarrito
  ): Promise<EstadoCarrito> {

    this.validarEstado(usuarioId, estado);

    // Los visitantes no necesitan conciliación.
    if (usuarioId === null) {

      return estado;

    }

    // Si no existe una base pendiente, no generar otro UUID.
    if (estado.basePendiente === null) {

      return estado;

    }

    // Conservar el identificador previamente almacenado.
    if (estado.conciliacionId != null) {

      return estado;

    }

    // Generar el identificador una sola vez.
    const nuevoEstado: EstadoCarrito = {

      ...estado,

      conciliacionId: crypto.randomUUID(),

      actualizado_en: new Date().toISOString()

    };

    // Persistir antes de entregar el estado al servicio Carrito.
    await this.guardar(
      usuarioId,
      nuevoEstado
    );

    console.log(
      'Identificador de conciliación generado y almacenado.'
    );

    return nuevoEstado;

  }

  // Recuperar el estado persistente del usuario.
  async cargar(
    usuarioId: string | null
  ): Promise<EstadoCarrito> {

    const clave = this.obtenerClave(usuarioId);

    const datos = await this.storage.obtener<
      EstadoCarrito | ProductoCarrito[]
    >(clave);

    // Si no existe un carrito, preparar uno vacío.
    if (datos === null) {

      return this.prepararConciliacion(
        usuarioId,
        this.crearEstado(usuarioId)
      );

    }

    // Compatibilidad con el formato anterior.
    if (Array.isArray(datos)) {

      console.log(
        'Carrito anterior recuperado para migración:',
        datos.length,
        'registros'
      );

      return this.prepararConciliacion(
        usuarioId,
        this.crearEstado(
          usuarioId,
          datos
        )
      );

    }

    // Validar y preparar el estado recuperado.
    const estado = await this.prepararConciliacion(
      usuarioId,
      datos
    );

    console.log(
      'Estado persistente recuperado:',
      estado.productos.length,
      'productos y',
      estado.operacionesPendientes.length,
      'operaciones pendientes'
    );

    return estado;

  }

  // Guardar productos y operaciones conjuntamente.
  async guardar(
    usuarioId: string | null,
    estado: EstadoCarrito
  ): Promise<void> {

    this.validarEstado(usuarioId, estado);

    const clave = this.obtenerClave(usuarioId);

    const datos: EstadoCarrito = {

      ...estado,

      actualizado_en: new Date().toISOString()

    };

    await this.storage.guardar(clave, datos);

    console.log(
      'Estado del carrito guardado:',
      datos.productos.length,
      'productos y',
      datos.operacionesPendientes.length,
      'operaciones pendientes'
    );

  }

}