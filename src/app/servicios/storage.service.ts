
import { Injectable, inject } from '@angular/core';
import { Storage } from '@ionic/storage-angular';

@Injectable({
  providedIn: 'root'
})
export class StorageService {

  private storage = inject(Storage);

  // Esperar a que el almacenamiento esté disponible
  private inicializacion: Promise<Storage>;

  constructor() {

    this.inicializacion = this.inicializar();

  }

  // Inicializar Ionic Storage
  private async inicializar(): Promise<Storage> {

    const db = await this.storage.create();

    console.log('Ionic Storage inicializado');

    return db;

  }

  // Guardar información
  async guardar<T>(clave: string, valor: T): Promise<void> {

    const db = await this.inicializacion;

    await db.set(clave, valor);

    console.log('Datos guardados:', clave);

  }

  // Recuperar información
  async obtener<T>(clave: string): Promise<T | null> {

    const db = await this.inicializacion;

    const datos = await db.get(clave);

    return datos ?? null;

  }

  // Eliminar información
  async eliminar(clave: string): Promise<void> {

    const db = await this.inicializacion;

    await db.remove(clave);

  }

}
