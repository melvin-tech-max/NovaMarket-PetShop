
import { Injectable, inject, signal, computed } from '@angular/core';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class Auth {

  private readonly supabase = inject(SupabaseService).cliente;

  private readonly estadoSesion = signal<Session | null>(null);
  private readonly estadoInicializado = signal(false);

  readonly sesion = this.estadoSesion.asReadonly();
  readonly inicializado = this.estadoInicializado.asReadonly();

  readonly usuario = computed(() => this.sesion()?.user ?? null);

  readonly autenticado = computed(() => this.usuario() !== null);

  readonly usuarioId = computed(() => this.usuario()?.id ?? null);

  readonly correo = computed(() => this.usuario()?.email ?? null);

  constructor() {

    // Detectar cambios en la sesión del usuario.
    this.supabase.auth.onAuthStateChange((evento, sesion) => {

      this.estadoSesion.set(sesion);
      this.estadoInicializado.set(true);

      console.log('Estado de autenticación:', evento);

    });

  }

  // Iniciar sesión.
  async iniciarSesion(correo: string, contrasena: string) {

    return await this.supabase.auth.signInWithPassword({
      email: correo.trim(),
      password: contrasena
    });

  }

  // Cerrar sesión en el dispositivo actual.
  async cerrarSesion() {

    return await this.supabase.auth.signOut({
      scope: 'local'
    });

  }

}
