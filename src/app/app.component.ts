
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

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
  cloudOfflineOutline
} from 'ionicons/icons';

import { NetworkService } from './servicios/network.service';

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
  public network = inject(NetworkService);

  constructor() {

    addIcons({
      pawOutline,
      homeOutline,
      gridOutline,
      cartOutline,
      locationOutline,
      wifiOutline,
      cloudOfflineOutline
    });

  }

}
