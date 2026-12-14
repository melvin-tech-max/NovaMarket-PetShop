import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class SupabaseService {

  private readonly supabase: SupabaseClient;

  constructor() {
    this.supabase = createClient(
      environment.supabaseUrl,
      environment.supabaseKey
    );
  }

  // Cliente principal para autenticación y operaciones habituales.
  get cliente(): SupabaseClient {
    return this.supabase;
  }

  // Crea un cliente independiente con un token de acceso fijo.
  crearClienteSincronizacion(
    accessToken: string
  ): SupabaseClient {

    if (!accessToken || !accessToken.trim()) {
      throw new Error(
        'Se requiere un token de acceso válido para sincronizar.'
      );
    }

    const tokenFijo = accessToken.trim();

    return createClient(
      environment.supabaseUrl,
      environment.supabaseKey,
      {
        accessToken: async () => tokenFijo,

        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      }
    );
  }

}