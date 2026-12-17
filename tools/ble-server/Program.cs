using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Storage.Streams;

internal static class Program
{
    private static readonly Guid ServicioUuid =
        Guid.Parse("a87e1000-7c42-4d81-9b31-82e5a143c901");

    private static readonly Guid EscrituraUuid =
        Guid.Parse("a87e1001-7c42-4d81-9b31-82e5a143c901");

    private static readonly Guid LecturaUuid =
        Guid.Parse("a87e1002-7c42-4d81-9b31-82e5a143c901");

    private static int ultimoProducto = 0;

    private static async Task Main()
    {
        Console.Title = "PetLoversRD - Servidor BLE";

        Console.WriteLine("======================================");
        Console.WriteLine(" PETLOVERSRD - SERVIDOR BLUETOOTH LE");
        Console.WriteLine("======================================");

        GattServiceProvider? proveedor = null;

        try
        {
            var adaptador = await BluetoothAdapter.GetDefaultAsync();

            if (adaptador is null ||
                !adaptador.IsLowEnergySupported ||
                !adaptador.IsPeripheralRoleSupported)
            {
                Console.WriteLine("Adaptador BLE no compatible.");
                return;
            }

            var resultado =
                await GattServiceProvider.CreateAsync(ServicioUuid);

            if (resultado.Error != BluetoothError.Success)
            {
                Console.WriteLine($"Error del servicio: {resultado.Error}");
                return;
            }

            proveedor = resultado.ServiceProvider;

            var escritura =
                await proveedor.Service.CreateCharacteristicAsync(
                    EscrituraUuid,
                    new GattLocalCharacteristicParameters
                    {
                        CharacteristicProperties =
                            GattCharacteristicProperties.Write,

                        WriteProtectionLevel =
                            GattProtectionLevel.Plain,

                        UserDescription = "Recibir producto"
                    });

            if (escritura.Error != BluetoothError.Success)
            {
                Console.WriteLine($"Error de escritura: {escritura.Error}");
                return;
            }

            escritura.Characteristic.WriteRequested += RecibirProducto;

            var lectura =
                await proveedor.Service.CreateCharacteristicAsync(
                    LecturaUuid,
                    new GattLocalCharacteristicParameters
                    {
                        CharacteristicProperties =
                            GattCharacteristicProperties.Read,

                        ReadProtectionLevel =
                            GattProtectionLevel.Plain,

                        UserDescription = "Confirmar producto"
                    });

            if (lectura.Error != BluetoothError.Success)
            {
                Console.WriteLine($"Error de lectura: {lectura.Error}");
                return;
            }

            lectura.Characteristic.ReadRequested += ConfirmarProducto;

            proveedor.AdvertisementStatusChanged += (sender, args) =>
            {
                Console.WriteLine(
                    $"Estado BLE: {sender.AdvertisementStatus}");
            };

            proveedor.StartAdvertising(
                new GattServiceProviderAdvertisingParameters
                {
                    IsDiscoverable = true,
                    IsConnectable = true
                });

            Console.WriteLine($"Servicio UUID: {ServicioUuid}");
            Console.WriteLine($"Estado actual: {proveedor.AdvertisementStatus}");
            Console.WriteLine("Esperando solicitudes Bluetooth...");
            Console.WriteLine("Presiona ENTER para detener el servidor.");

            Console.ReadLine();
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error: {ex.Message}");
        }
        finally
        {
            proveedor?.StopAdvertising();
            Console.WriteLine("Servidor finalizado.");
        }
    }

    private static async void RecibirProducto(
        GattLocalCharacteristic sender,
        GattWriteRequestedEventArgs args)
    {
        var deferral = args.GetDeferral();

        try
        {
            var solicitud = await args.GetRequestAsync();

            if (solicitud is null)
                return;

            if (solicitud.Value.Length != 4)
            {
                if (solicitud.Option == GattWriteOption.WriteWithResponse)
                    solicitud.RespondWithProtocolError(0x0D);

                return;
            }

            using var lector = DataReader.FromBuffer(solicitud.Value);

            lector.ByteOrder = ByteOrder.LittleEndian;

            int productoId = lector.ReadInt32();

            if (productoId <= 0)
            {
                if (solicitud.Option == GattWriteOption.WriteWithResponse)
                    solicitud.RespondWithProtocolError(0x13);

                return;
            }

            Interlocked.Exchange(ref ultimoProducto, productoId);

            if (solicitud.Option == GattWriteOption.WriteWithResponse)
                solicitud.Respond();

            Console.WriteLine(
                $"[{DateTime.Now:HH:mm:ss}] Producto recibido: ID {productoId}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error de recepcion: {ex.Message}");
        }
        finally
        {
            deferral.Complete();
        }
    }

    private static async void ConfirmarProducto(
        GattLocalCharacteristic sender,
        GattReadRequestedEventArgs args)
    {
        var deferral = args.GetDeferral();

        try
        {
            var solicitud = await args.GetRequestAsync();

            if (solicitud is null)
                return;

            using var escritor = new DataWriter();

            escritor.ByteOrder = ByteOrder.LittleEndian;

            int productoId = Volatile.Read(ref ultimoProducto);

            escritor.WriteInt32(productoId);

            solicitud.RespondWithValue(escritor.DetachBuffer());

            Console.WriteLine(
                $"[{DateTime.Now:HH:mm:ss}] Confirmacion enviada: ID {productoId}");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Error de confirmacion: {ex.Message}");
        }
        finally
        {
            deferral.Complete();
        }
    }
}