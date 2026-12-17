import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { Bluetooth } from './bluetooth';

describe('Bluetooth', () => {

  const SERVICIO = 'a87e1000-7c42-4d81-9b31-82e5a143c901';
  const ESCRITURA = 'a87e1001-7c42-4d81-9b31-82e5a143c901';
  const LECTURA = 'a87e1002-7c42-4d81-9b31-82e5a143c901';

  const DISPOSITIVO = 'servidor-prueba';

  const propiedades = {
    broadcast: false,
    read: false,
    writeWithoutResponse: false,
    write: false,
    notify: false,
    indicate: false,
    authenticatedSignedWrites: false
  };

  function respuesta(id: number): DataView {
    const datos = new DataView(new ArrayBuffer(4));
    datos.setInt32(0, id, true);
    return datos;
  }

  beforeEach(() => {

    vi.spyOn(Capacitor, 'getPlatform')
      .mockReturnValue('android');

    vi.spyOn(BleClient, 'initialize')
      .mockResolvedValue(undefined);

    vi.spyOn(BleClient, 'isEnabled')
      .mockResolvedValue(true);

    vi.spyOn(BleClient, 'requestDevice')
      .mockResolvedValue({
        deviceId: DISPOSITIVO,
        name: 'MELVIN2508'
      });

    vi.spyOn(BleClient, 'connect')
      .mockResolvedValue(undefined);

    vi.spyOn(BleClient, 'disconnect')
      .mockResolvedValue(undefined);

    vi.spyOn(BleClient, 'getServices')
      .mockResolvedValue([
        {
          uuid: SERVICIO,
          characteristics: [
            {
              uuid: ESCRITURA,
              properties: { ...propiedades, write: true },
              descriptors: []
            },
            {
              uuid: LECTURA,
              properties: { ...propiedades, read: true },
              descriptors: []
            }
          ]
        }
      ]);

    vi.spyOn(BleClient, 'write')
      .mockResolvedValue(undefined);

    vi.spyOn(BleClient, 'read')
      .mockResolvedValue(respuesta(4));

  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. evita utilizar Bluetooth desde la web', async () => {

    vi.mocked(Capacitor.getPlatform).mockReturnValue('web');

    const servicio = new Bluetooth();

    expect(await servicio.enviarProducto(1)).toBe(false);
    expect(BleClient.initialize).not.toHaveBeenCalled();

  });

  it('2. rechaza identificadores invalidos', async () => {

    const servicio = new Bluetooth();

    expect(await servicio.enviarProducto(0)).toBe(false);
    expect(await servicio.enviarProducto(-1)).toBe(false);
    expect(await servicio.enviarProducto(1.5)).toBe(false);
    expect(BleClient.initialize).not.toHaveBeenCalled();

  });

  it('3. envia y confirma un producto correctamente', async () => {

    const servicio = new Bluetooth();

    expect(await servicio.enviarProducto(4)).toBe(true);

    expect(servicio.productoConfirmado()).toBe(4);
    expect(servicio.ocupado()).toBe(false);

    const datos = vi.mocked(BleClient.write).mock.calls[0]?.[3];

    expect(datos?.byteLength).toBe(4);
    expect(datos?.getInt32(0, true)).toBe(4);

    expect(BleClient.disconnect).toHaveBeenCalledWith(DISPOSITIVO);

  });

  it('4. rechaza una confirmacion incorrecta', async () => {

    vi.mocked(BleClient.read).mockResolvedValue(respuesta(6));

    const servicio = new Bluetooth();

    expect(await servicio.enviarProducto(4)).toBe(false);
    expect(servicio.productoConfirmado()).toBeNull();
    expect(servicio.ocupado()).toBe(false);

  });

  it('5. rechaza una respuesta de longitud incorrecta', async () => {

    vi.mocked(BleClient.read)
      .mockResolvedValue(new DataView(new ArrayBuffer(2)));

    const servicio = new Bluetooth();

    expect(await servicio.enviarProducto(4)).toBe(false);
    expect(servicio.productoConfirmado()).toBeNull();

  });

  it('6. maneja errores de conexion', async () => {

    vi.mocked(BleClient.connect)
      .mockRejectedValue(new Error('Conexion fallida'));

    const servicio = new Bluetooth();

    expect(await servicio.enviarProducto(4)).toBe(false);
    expect(servicio.ocupado()).toBe(false);
    expect(BleClient.write).not.toHaveBeenCalled();

  });

  it('7. maneja la cancelacion del selector', async () => {

    vi.mocked(BleClient.requestDevice)
      .mockRejectedValue(new Error('Busqueda cancelada'));

    const servicio = new Bluetooth();

    expect(await servicio.enviarProducto(4)).toBe(false);
    expect(servicio.ocupado()).toBe(false);
    expect(BleClient.connect).not.toHaveBeenCalled();

  });

  it('8. evita transferencias simultaneas', async () => {

    const servicio = new Bluetooth();

    const primera = servicio.enviarProducto(4);
    const segunda = servicio.enviarProducto(6);

    expect(await segunda).toBe(false);
    expect(await primera).toBe(true);

    expect(BleClient.write).toHaveBeenCalledTimes(1);

  });

});
