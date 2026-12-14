import {
  Component,
  computed,
  inject,
  signal,
  ChangeDetectorRef
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButtons,
  IonBackButton,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonList,
  IonItem,
  IonItemSliding,
  IonItemOptions,
  IonItemOption,
  IonThumbnail,
  IonLabel,
  IonButton,
  IonIcon,
  IonFab,
  IonFabButton,
  ToastController,
  AlertController
} from '@ionic/angular';

import { addIcons } from 'ionicons';

import {
  cartOutline,
  addOutline,
  removeOutline,
  trashOutline,
  bagHandleOutline,
  arrowBackOutline
} from 'ionicons/icons';

import { Carrito } from '../servicios/carrito';
import { Auth } from '../servicios/auth';
import { NetworkService } from '../servicios/network.service';
import { Sincronizacion } from '../servicios/sincronizacion';

@Component({
  selector: 'app-carrito',
  templateUrl: './carrito.page.html',
  styleUrls: ['./carrito.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButtons,
    IonBackButton,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonList,
    IonItem,
    IonItemSliding,
    IonItemOptions,
    IonItemOption,
    IonThumbnail,
    IonLabel,
    IonButton,
    IonIcon,
    IonFab,
    IonFabButton
  ]
})
export class CarritoPage {

  // Servicio centralizado del carrito.
  public readonly carrito = inject(Carrito);

  // Servicio de autenticación.
  private readonly auth = inject(Auth);

  readonly network = inject(NetworkService);
  readonly sincronizacion = inject(Sincronizacion);
  readonly usuarioAutenticado = this.auth.autenticado;


  readonly puedeSincronizar = computed(() =>
    this.auth.inicializado() &&
    this.usuarioAutenticado() &&
    this.carrito.inicializado() &&
    this.network.conectado() === true &&
    !this.sincronizacion.ejecutando() &&
    !this.vaciandoCarrito() &&
    (this.carrito.basePendiente() || this.carrito.cantidadPendientes() > 0)
  );

  async sincronizarAhora(): Promise<void> {
    if (!this.puedeSincronizar()) return;
    await this.sincronizacion.sincronizar();
  }


  // Controlador de notificaciones.
  private readonly toastCtrl = inject(ToastController);

  // Controlador de confirmaciones.
  private readonly alertCtrl = inject(AlertController);

  // Detector de cambios de Angular.
  private readonly cdr = inject(ChangeDetectorRef);

  // Evitar múltiples confirmaciones simultáneas.
  readonly vaciandoCarrito = signal(false);

  // Evitar eliminaciones simultáneas del mismo producto.
  private readonly eliminandoProductos = new Set<number>();

  constructor() {

    addIcons({
      cartOutline,
      addOutline,
      removeOutline,
      trashOutline,
      bagHandleOutline,
      arrowBackOutline
    });

  }

  // Actualizar al entrar al carrito.
  ionViewWillEnter() {

    this.actualizarPantalla();

  }

  // Actualizar después de la navegación.
  ionViewDidEnter() {

    this.actualizarPantalla();

  }

  // Actualizar la interfaz.
  private actualizarPantalla(): void {

    this.cdr.markForCheck();

    console.log(
      'Cantidad del carrito:',
      this.carrito.cantidadTotal()
    );

    console.log(
      'Total del pedido:',
      this.carrito.total()
    );

  }

  // Mostrar notificaciones al cliente.
  private async mostrarMensaje(
    texto: string,
    color: string = 'success',
    duracion: number = 1500
  ): Promise<void> {

    const mensaje = await this.toastCtrl.create({

      message: texto,
      duration: duracion,
      color: color,
      position: 'bottom'

    });

    await mensaje.present();

  }

  // Verificar disponibilidad del carrito.
  private async verificarCarrito(): Promise<boolean> {

    if (this.carrito.inicializado()) {
      return true;
    }

    await this.mostrarMensaje(

      this.carrito.error() ||
      'Estamos preparando tu carrito. Inténtalo nuevamente.',

      'warning',
      2000

    );

    return false;

  }

  // Aumentar cantidad de un producto.
  async aumentar(id: number): Promise<void> {

    if (this.vaciandoCarrito()) {
      return;
    }

    if (!this.carrito.inicializado()) {

      await this.verificarCarrito();
      return;

    }

    try {

      await this.carrito.aumentar(id);

      this.actualizarPantalla();

    } catch (error) {

      console.error(
        'Error al aumentar cantidad:', error
      );

      await this.mostrarMensaje(
        'No se pudo aumentar la cantidad. Revisa tu carrito.',
        'danger',
        2500
      );

    }

  }

  // Disminuir cantidad de un producto.
  async disminuir(id: number): Promise<void> {

    if (this.vaciandoCarrito()) {
      return;
    }

    if (!this.carrito.inicializado()) {

      await this.verificarCarrito();
      return;

    }

    const producto = this.carrito.productos()
      .find(item => item.id === id);

    // Evitar operaciones innecesarias.
    if (!producto || producto.cantidad <= 1) {
      return;
    }

    try {

      await this.carrito.disminuir(id);

      this.actualizarPantalla();

    } catch (error) {

      console.error(
        'Error al disminuir cantidad:', error
      );

      await this.mostrarMensaje(
        'No se pudo disminuir la cantidad. Revisa tu carrito.',
        'danger',
        2500
      );

    }

  }

  // Eliminar mediante botón o deslizamiento.
  async eliminar(id: number): Promise<void> {

    if (
      this.vaciandoCarrito() ||
      this.eliminandoProductos.has(id)
    ) {
      return;
    }

    if (!this.carrito.inicializado()) {

      await this.verificarCarrito();
      return;

    }

    const producto = this.carrito.productos()
      .find(item => item.id === id);

    if (!producto) {
      return;
    }

    this.eliminandoProductos.add(id);

    try {

      await this.carrito.eliminar(id);

      this.actualizarPantalla();

      await this.mostrarMensaje(
        'Producto eliminado del carrito.',
        'success'
      );

    } catch (error) {

      console.error(
        'Error al eliminar producto:', error
      );

      await this.mostrarMensaje(
        'No se pudo eliminar el producto. Revisa tu carrito.',
        'danger',
        2500
      );

    } finally {

      this.eliminandoProductos.delete(id);

    }

  }

  // Solicitar confirmación para vaciar el carrito.
  async confirmarVaciarCarrito(): Promise<void> {

    if (this.vaciandoCarrito()) {
      return;
    }

    if (!this.carrito.inicializado()) {

      await this.verificarCarrito();
      return;

    }

    if (this.carrito.productos().length === 0) {
      return;
    }

    const usuarioId = this.auth.usuarioId();

    this.vaciandoCarrito.set(true);

    try {

      const alerta = await this.alertCtrl.create({

        header: '¿Vaciar carrito?',

        message:
          'Se eliminarán todos los productos de tu carrito de compras. ¿Deseas continuar?',

        backdropDismiss: false,

        buttons: [
          {
            text: 'Cancelar',
            role: 'cancel'
          },
          {
            text: 'Vaciar',
            role: 'confirm'
          }
        ]

      });

      await alerta.present();

      const resultado = await alerta.onDidDismiss();

      if (resultado.role !== 'confirm') {
        return;
      }

      // Verificar que la sesión no haya cambiado.
      if (
        !this.carrito.inicializado() ||
        usuarioId !== this.auth.usuarioId()
      ) {

        await this.mostrarMensaje(
          'La sesión cambió. Inténtalo nuevamente.',
          'warning',
          2500
        );

        return;

      }

      if (this.carrito.productos().length === 0) {
        return;
      }

      await this.carrito.vaciar();

      this.actualizarPantalla();

      await this.mostrarMensaje(
        'Tu carrito se ha vaciado correctamente.',
        'success',
        2000
      );

    } catch (error) {

      console.error(
        'Error al vaciar el carrito:', error
      );

      await this.mostrarMensaje(
        'No se pudo vaciar el carrito. Inténtalo nuevamente.',
        'danger',
        2500
      );

    } finally {

      this.vaciandoCarrito.set(false);

    }

  }

  // Simulación de finalización del pedido.
  async finalizarPedido(): Promise<void> {

    if (this.vaciandoCarrito()) {
      return;
    }

    if (!await this.verificarCarrito()) {
      return;
    }

    if (this.carrito.cantidadTotal() === 0) {

      await this.mostrarMensaje(
        'Tu carrito está vacío.',
        'warning',
        2000
      );

      return;

    }

    this.actualizarPantalla();

    await this.mostrarMensaje(
      'Simulación de pedido completada.',
      'success',
      2500
    );

  }

}
