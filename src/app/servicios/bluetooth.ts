import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';

@Injectable({
  providedIn: 'root'
})
export class Bluetooth {

  private readonly servicioUUID =
    'a87e1000-7c42-4d81-9b31-82e5a143c901';

  private readonly escrituraUUID =
    'a87e1001-7c42-4d81-9b31-82e5a143c901';

  private readonly lecturaUUID =
    'a87e1002-7c42-4d81-9b31-82e5a143c901';

  readonly disponible =
    Capacitor.getPlatform() === 'android';

  private readonly _ocupado = signal(false);
  readonly ocupado = this._ocupado.asReadonly();

  private readonly _mensaje = signal(
    'Bluetooth preparado para iniciar.'
  );
  readonly mensaje = this._mensaje.asReadonly();

  private readonly _productoConfirmado =
    signal<number | null>(null);

  readonly productoConfirmado =
    this._productoConfirmado.asReadonly();

  private cancelado = false;

  cancelar(): void {
    if (this._ocupado()) {
      this.cancelado = true;
    }
  }

  async enviarProducto(productoId: number): Promise<boolean> {

    if (this._ocupado()) {
      return false;
    }

    this._productoConfirmado.set(null);

    if (!this.disponible) {
      this._mensaje.set(
        'Esta funcion requiere la aplicacion nativa Android.'
      );
      return false;
    }

    if (
      !Number.isInteger(productoId) ||
      productoId <= 0 ||
      productoId > 2147483647
    ) {
      this._mensaje.set('Identificador de producto invalido.');
      return false;
    }

    this._ocupado.set(true);
    this.cancelado = false;

    let dispositivoId: string | null = null;
    let conexionPerdida = false;

    const verificarOperacion = (): void => {
      if (this.cancelado) {
        throw new Error('Operacion cancelada.');
      }

      if (conexionPerdida) {
        throw new Error('Se perdio la conexion Bluetooth.');
      }
    };

    try {

      this._mensaje.set('Inicializando Bluetooth...');

      await BleClient.initialize({
        androidNeverForLocation: true
      });

      verificarOperacion();

      if (!(await BleClient.isEnabled())) {
        verificarOperacion();
        await BleClient.requestEnable();
      }

      verificarOperacion();

      if (!(await BleClient.isEnabled())) {
        throw new Error('Bluetooth esta desactivado.');
      }

      verificarOperacion();

      this._mensaje.set('Buscando servidor PetLoversRD...');

      const dispositivo = await BleClient.requestDevice({
        services: [this.servicioUUID]
      });

      verificarOperacion();

      dispositivoId = dispositivo.deviceId;

      this._mensaje.set('Conectando con el dispositivo...');

      await BleClient.connect(
        dispositivoId,
        () => {
          conexionPerdida = true;
        },
        { timeout: 10000 }
      );

      verificarOperacion();

      const servicios = await BleClient.getServices(
        dispositivoId
      );

      verificarOperacion();

      const servicio = servicios.find(
        s => s.uuid.toLowerCase() === this.servicioUUID
      );

      const escritura = servicio?.characteristics.find(
        c => c.uuid.toLowerCase() === this.escrituraUUID
      );

      const lectura = servicio?.characteristics.find(
        c => c.uuid.toLowerCase() === this.lecturaUUID
      );

      if (!escritura?.properties.write ||
          !lectura?.properties.read) {

        throw new Error(
          'El dispositivo no ofrece las funciones BLE requeridas.'
        );

      }

      verificarOperacion();

      const datos = new DataView(new ArrayBuffer(4));

      datos.setInt32(0, productoId, true);

      this._mensaje.set('Enviando producto por Bluetooth...');

      await BleClient.write(
        dispositivoId,
        this.servicioUUID,
        this.escrituraUUID,
        datos,
        { timeout: 5000 }
      );

      verificarOperacion();

      this._mensaje.set('Verificando respuesta del servidor...');

      const respuesta = await BleClient.read(
        dispositivoId,
        this.servicioUUID,
        this.lecturaUUID,
        { timeout: 5000 }
      );

      verificarOperacion();

      if (
        respuesta.byteLength !== 4 ||
        respuesta.getInt32(0, true) !== productoId
      ) {
        throw new Error(
          'El servidor devolvio una confirmacion incorrecta.'
        );
      }

      this._productoConfirmado.set(productoId);

      this._mensaje.set(
        'Producto recibido y confirmado correctamente.'
      );

      return true;

    } catch (error) {

      this._mensaje.set(
        error instanceof Error
          ? error.message
          : 'No se pudo completar la comunicacion Bluetooth.'
      );

      return false;

    } finally {

      if (dispositivoId !== null) {
        try {
          await BleClient.disconnect(dispositivoId);
        } catch {
          console.warn('No se pudo confirmar la desconexion BLE.');
        }
      }

      this._ocupado.set(false);

    }

  }

}
