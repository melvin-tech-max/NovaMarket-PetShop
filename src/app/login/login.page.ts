
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonInput,
  IonButton,
  IonIcon,
  IonSpinner
} from '@ionic/angular';

import { addIcons } from 'ionicons';

import {
  pawOutline,
  mailOutline,
  lockClosedOutline,
  eyeOutline,
  eyeOffOutline,
  logInOutline
} from 'ionicons/icons';

import { Auth } from '../servicios/auth';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonInput,
    IonButton,
    IonIcon,
    IonSpinner
  ],
})
export class LoginPage {

  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  correo = '';
  contrasena = '';
  mostrarContrasena = false;
  cargando = false;
  mensajeError = '';

  constructor() {
    addIcons({
      pawOutline,
      mailOutline,
      lockClosedOutline,
      eyeOutline,
      eyeOffOutline,
      logInOutline
    });
  }

  cambiarVisibilidad(): void {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  async iniciarSesion(): Promise<void> {

    if (this.cargando) return;

    this.mensajeError = '';

    if (!this.correo.trim() || !this.contrasena) {
      this.mensajeError = 'Completa todos los campos.';
      return;
    }

    this.cargando = true;

    try {

      // Autenticación mediante nuestro servicio centralizado.
      const { data, error } = await this.auth.iniciarSesion(
        this.correo,
        this.contrasena
      );

      if (error || !data.session) {
        this.mensajeError =
          'No se pudo iniciar sesión. Verifica tus datos y tu conexión.';
        return;
      }

      console.log('Inicio de sesión exitoso');

      this.contrasena = '';

      await this.router.navigateByUrl('/home', {
        replaceUrl: true
      });

    } catch {

      this.mensajeError =
        'No se pudo conectar. Inténtalo nuevamente.';

    } finally {

      this.cargando = false;

    }
  }

  continuarVisitante(): void {
    void this.router.navigateByUrl('/catalogo');
  }

}
