import type { Producto } from '../datos/productos';
import type { OperacionSync } from './operacion-sync';

// Producto almacenado en el carrito.
export interface ProductoCarrito {

  id: Producto['id'];

  nombre: Producto['nombre'];

  categoria: Producto['categoria'];

  descripcion: Producto['descripcion'];

  precio: Producto['precio'];

  imagen: Producto['imagen'];

  cantidad: number;

}

// Estado persistente del carrito.
export interface EstadoCarrito {

  version: 1;

  usuario_id: string | null;

  productos: ProductoCarrito[];

  // Estado inicial pendiente de reconciliar con Supabase.
  basePendiente: ProductoCarrito[] | null;

  // Identificador persistente de la conciliación inicial.
  // Opcional para mantener compatibilidad con registros anteriores.
  conciliacionId?: string | null;

  // Operaciones pendientes de sincronización.
  operacionesPendientes: OperacionSync[];

  actualizado_en: string;

}