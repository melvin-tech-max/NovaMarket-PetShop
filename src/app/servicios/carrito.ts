
import {
  Injectable,
  signal,
  computed,
  inject
} from '@angular/core';

import type { Producto } from '../datos/productos';
import { StorageService } from './storage.service';

export interface ProductoCarrito extends Producto {
  cantidad: number;
}

@Injectable({
  providedIn: 'root'
})
export class Carrito {

  private storage = inject(StorageService);

  private readonly clave = 'novamarket_carrito';

  private items = signal<ProductoCarrito[]>([]);

  productos = this.items.asReadonly();

  private listo = signal(false);

  inicializado = this.listo.asReadonly();

  private inicializacion: Promise<void>;

  private colaGuardado: Promise<void> = Promise.resolve();

  // Cantidad total de productos
  cantidadTotal = computed(() =>
    this.items().reduce(
      (total, p) => total + p.cantidad, 0
    )
  );

  // Precio total
  total = computed(() =>
    this.items().reduce(
      (total, p) => total + p.precio * p.cantidad, 0
    )
  );

  constructor() {

    this.inicializacion = this.cargarCarrito();

    void this.inicializacion.catch(error => {
      console.error('Error al inicializar carrito:', error);
    });

  }

  // Recuperar productos guardados
  private async cargarCarrito(): Promise<void> {

    const datos = await this.storage.obtener<ProductoCarrito[]>(
      this.clave
    );

    if (Array.isArray(datos)) {

      this.items.set(datos);

    } else {

      // Migrar datos anteriores de localStorage
      const anteriores = localStorage.getItem(this.clave);

      if (anteriores) {

        const productos = JSON.parse(anteriores);

        if (Array.isArray(productos)) {

          await this.storage.guardar(
            this.clave,
            productos
          );

          this.items.set(productos);

          console.log('Carrito migrado a Ionic Storage');

        }

      }

    }

    this.listo.set(true);

    console.log('Carrito recuperado:', this.items());

  }

  // Guardar cambios en orden
  private guardarCarrito(): Promise<void> {

    const datos = this.items().map(p => ({ ...p }));

    const guardado = this.colaGuardado.then(() =>
      this.storage.guardar(this.clave, datos)
    );

    this.colaGuardado = guardado.catch(error => {
      console.error('Error al guardar carrito:', error);
    });

    return guardado;

  }

  // Agregar producto
  async agregar(producto: Producto): Promise<void> {

    await this.inicializacion;

    const existente = this.items().find(
      p => p.id === producto.id
    );

    if (existente) {

      await this.aumentar(producto.id);

    } else {

      this.items.update(lista => [
        ...lista,
        { ...producto, cantidad: 1 }
      ]);

      await this.guardarCarrito();

    }

  }

  // Aumentar cantidad
  async aumentar(id: number): Promise<void> {

    await this.inicializacion;

    this.items.update(lista =>
      lista.map(p =>
        p.id === id
          ? { ...p, cantidad: p.cantidad + 1 }
          : p
      )
    );

    await this.guardarCarrito();

  }

  // Disminuir cantidad
  async disminuir(id: number): Promise<void> {

    await this.inicializacion;

    this.items.update(lista =>
      lista.map(p =>
        p.id === id
          ? {
              ...p,
              cantidad: Math.max(1, p.cantidad - 1)
            }
          : p
      )
    );

    await this.guardarCarrito();

  }

  // Eliminar producto
  async eliminar(id: number): Promise<void> {

    await this.inicializacion;

    this.items.update(lista =>
      lista.filter(p => p.id !== id)
    );

    await this.guardarCarrito();

  }

  // Vaciar carrito
  async vaciar(): Promise<void> {

    await this.inicializacion;

    this.items.set([]);

    await this.guardarCarrito();

  }

}
