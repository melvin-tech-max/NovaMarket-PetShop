// Tipos de operaciones permitidas para el carrito.
export type TipoOperacionSync =
  | 'agregar'
  | 'aumentar'
  | 'disminuir'
  | 'eliminar'
  | 'vaciar';

// Datos necesarios según el tipo de operación.
export interface DatosOperacionSync {
  producto_id?: number;
  cantidad?: number;
}

// Representa una operación pendiente de sincronización.
export interface OperacionSync {

  operacion_id: string;

  usuario_id: string;

  tipo_operacion: TipoOperacionSync;

  datos: DatosOperacionSync;

  creado_en: string;

}