
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  IonApp,
  IonRouterOutlet,
  IonSplitPane,
  IonMenu,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonMenuToggle
} from '@ionic/angular';

import { addIcons } from 'ionicons';

import {
  pawOutline,
  homeOutline,
  gridOutline,
  cartOutline,
  locationOutline,
  wifiOutline,
  cloudOfflineOutline,
  logInOutline,
  logOutOutline,
  personCircleOutline
} from 'ionicons/icons';

// Servicios de la aplicación
import { NetworkService } from './servicios/network.service';
import { SupabaseService } from './servicios/supabase.service';
import { Auth } from './servicios/auth';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: true,
  imports: [
    RouterLink,
    IonApp,
    IonRouterOutlet,
    IonSplitPane,
    IonMenu,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonMenuToggle
  ]
})
export class AppComponent {

  // Servicio de conectividad - Semana 4
  public readonly network = inject(NetworkService);

  // Servicio centralizado de autenticación
  public readonly auth = inject(Auth);

  // Servicio de Supabase
  private readonly supabaseService = inject(SupabaseService);

  // Servicio de navegación
  private readonly router = inject(Router);

  // Estado del cierre de sesión
  public readonly cerrandoSesion = signal(false);

  // Mensaje de error de autenticación
  public readonly errorSesion = signal('');

  constructor() {

    addIcons({
      pawOutline,
      homeOutline,
      gridOutline,
      cartOutline,
      locationOutline,
      wifiOutline,
      cloudOfflineOutline,
      logInOutline,
      logOutOutline,
      personCircleOutline
    });

    // Ejecutar prueba temporal de conexión
    void this.probarConexionSupabase();

  }

  // Cerrar la sesión del usuario actual
  public async cerrarSesion(): Promise<void> {

    if (this.cerrandoSesion()) {
      return;
    }

    this.cerrandoSesion.set(true);
    this.errorSesion.set('');

    try {

      const { error } = await this.auth.cerrarSesion();

      if (error) {
        this.errorSesion.set(
          'No se pudo cerrar la sesión. Inténtalo nuevamente.'
        );

        console.error('Error al cerrar sesión:', error.message);
        return;
      }

      console.log('Sesión cerrada correctamente');

      // Regresar a la pantalla principal
      await this.router.navigateByUrl('/home', {
        replaceUrl: true
      });

    } catch (error) {

      this.errorSesion.set(
        'Ocurrió un error al cerrar la sesión.'
      );

      console.error('Error inesperado:', error);

    } finally {

      this.cerrandoSesion.set(false);

    }

  }

  // Consultar productos desde PostgreSQL
  private async probarConexionSupabase(): Promise<void> {

    try {

      console.log('Probando conexión con Supabase...');

      const { data, error } = await this.supabaseService.cliente
        .from('productos')
        .select('id, nombre, precio')
        .order('id');

      if (error) {
        console.error('Error de Supabase:', error);
        return;
      }

      console.log('Conexión exitosa con Supabase');
      console.log('Productos recuperados:', data?.length ?? 0);
      console.table(data ?? []);

    } catch (error) {

      console.error('Error de conexión:', error);

    }

  }

}
