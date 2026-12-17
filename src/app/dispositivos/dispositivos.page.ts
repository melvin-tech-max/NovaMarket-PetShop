import { Component, inject, signal } from '@angular/core';

import { IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonButton, IonIcon } from '@ionic/angular';

import { addIcons } from 'ionicons';

import {
  bluetoothOutline,
  checkmarkCircleOutline
} from 'ionicons/icons';

import { Bluetooth } from '../servicios/bluetooth';
import { PRODUCTOS } from '../datos/productos';

@Component({
  selector: 'app-dispositivos',
  templateUrl: './dispositivos.page.html',
  styleUrls: ['./dispositivos.page.scss'],
  standalone: true,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonButton, IonIcon]
})
export class DispositivosPage {

  readonly bluetooth = inject(Bluetooth);

  readonly productos = PRODUCTOS;

  readonly productoSeleccionado =
    signal<number | null>(null);

  constructor() {
    addIcons({
      bluetoothOutline,
      checkmarkCircleOutline
    });
  }

  seleccionarProducto(evento: Event): void {

    const valor =
      (evento.target as HTMLSelectElement).value;

    const id = Number(valor);

    const existe = this.productos.some(
      producto => producto.id === id
    );

    this.productoSeleccionado.set(
      valor !== '' && existe ? id : null
    );

  }

  async enviar(): Promise<void> {

    const id = this.productoSeleccionado();

    if (id === null || this.bluetooth.ocupado()) {
      return;
    }

    await this.bluetooth.enviarProducto(id);

  }

  ionViewWillLeave(): void {
    this.bluetooth.cancelar();
  }

}
