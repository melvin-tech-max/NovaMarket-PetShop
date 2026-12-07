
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
      operacionesPendientes: [],

      actualizado_en: new Date().toISOString()

    };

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

      return this.crearEstado(usuarioId);

    }

    // Compatibilidad con el formato anterior.
    if (Array.isArray(datos)) {

      console.log(
        'Carrito anterior recuperado para migración:',
        datos.length,
        'registros'
      );

      return this.crearEstado(
        usuarioId,
        datos
      );

    }

    // Verificar la estructura del nuevo formato.
    if (
      datos.version !== 1 ||
      datos.usuario_id !== usuarioId ||
      !Array.isArray(datos.productos) ||
      !Array.isArray(datos.operacionesPendientes)
    ) {

      throw new Error(
        'El estado almacenado del carrito no es válido.'
      );

    }

    // Verificar el propietario de las operaciones.
    if (
      datos.operacionesPendientes.some(
        operacion =>
          operacion.usuario_id !== usuarioId
      )
    ) {

      throw new Error(
        'Se encontraron operaciones de otro usuario.'
      );

    }

    console.log(
      'Estado persistente recuperado:',
      datos.productos.length,
      'productos y',
      datos.operacionesPendientes.length,
      'operaciones pendientes'
    );

    return datos;

  }

  // Guardar productos y operaciones conjuntamente.
  async guardar(
    usuarioId: string | null,
    estado: EstadoCarrito
  ): Promise<void> {

    if (estado.usuario_id !== usuarioId) {

      throw new Error(
        'El carrito no pertenece al usuario indicado.'
      );

    }

    if (
      estado.operacionesPendientes.some(
        operacion =>
          operacion.usuario_id !== usuarioId
      )
    ) {

      throw new Error(
        'No se pueden guardar operaciones de otro usuario.'
      );

    }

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
