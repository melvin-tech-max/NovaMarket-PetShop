# PetLoversRD - Servidor Bluetooth LE

Prototipo GATT en C# desarrollado para la Unidad V.

## Requisitos

- Windows 11 con Bluetooth LE en rol periferico.
- SDK de .NET indicado en global.json.
- Aplicacion PetLoversRD para Android.

## Ejecucion desde la raiz del proyecto

1. Set-Location .\tools\ble-server
2. dotnet build
3. dotnet run --no-build

Esperar el estado BLE Started.

Desde Android, abrir Conectividad Bluetooth,
seleccionar un producto, buscar la computadora y enviarlo.

## Protocolo

Servicio: a87e1000-7c42-4d81-9b31-82e5a143c901
Escritura: a87e1001-7c42-4d81-9b31-82e5a143c901
Lectura: a87e1002-7c42-4d81-9b31-82e5a143c901

Formato: entero de 32 bits little-endian.

## Alcance y seguridad

Prototipo academico para transferir identificadores de productos.
Funciona sin internet.
No transmite datos personales ni credenciales.
No implementa autenticacion propia del protocolo de aplicacion.

Presionar ENTER para detener el servidor.
No ejecutar dos instancias simultaneamente.
