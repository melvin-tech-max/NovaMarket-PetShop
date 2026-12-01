
import {
  provideZoneChangeDetection,
  importProvidersFrom
} from '@angular/core';

import { bootstrapApplication } from '@angular/platform-browser';

import {
  RouteReuseStrategy,
  provideRouter,
  withComponentInputBinding,
  withPreloading,
  PreloadAllModules,
  withHashLocation
} from '@angular/router';

import {
  IonicRouteStrategy,
  provideIonicAngular
} from '@ionic/angular';

// SEMANA 4 - Almacenamiento local
import { IonicStorageModule } from '@ionic/storage-angular';

import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';

bootstrapApplication(AppComponent, {
  providers: [

    // Detección de cambios mediante Zone.js
    provideZoneChangeDetection(),

    {
      provide: RouteReuseStrategy,
      useClass: IonicRouteStrategy
    },

    provideIonicAngular(),

    // SEMANA 4 - Configuración de Ionic Storage
    importProvidersFrom(
      IonicStorageModule.forRoot({
        name: 'novamarket_db'
      })
    ),

    provideRouter(
      routes,
      withPreloading(PreloadAllModules),
      withComponentInputBinding(),
      withHashLocation()
    ),

  ],
});
