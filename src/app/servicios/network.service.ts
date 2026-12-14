
import { Injectable, signal } from '@angular/core';
import { Network } from '@capacitor/network';

@Injectable({
  providedIn: 'root'
})
export class NetworkService {

  // Estado actual de la conexión
  private estado = signal<boolean | null>(null);

  conectado = this.estado.asReadonly();

  // Tipo de conexión
  private tipo = signal<string>('unknown');

  tipoConexion = this.tipo.asReadonly();

  constructor() {
    void this.inicializar();
  }

  private async inicializar(): Promise<void> {

    try {

      // Escuchar cambios de conexión
      await Network.addListener(
        'networkStatusChange',
        (status) => {

          this.estado.set(status.connected);
          this.tipo.set(status.connectionType);

          console.log('Conexión:', status.connected);
          console.log('Tipo:', status.connectionType);

        }
      );

      // Obtener el estado inicial
      const status = await Network.getStatus();

      this.estado.set(status.connected);
      this.tipo.set(status.connectionType);

      console.log('Estado inicial:', status);

    } catch (error) {

      console.error(
        'Error al detectar la conexión:',
        error
      );

    }

  }

}
