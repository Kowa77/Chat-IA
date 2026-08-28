import ClipboardJS from 'clipboard';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app';

// Inyecta ClipboardJS en el contexto global de la ventana
(window as any)['ClipboardJS'] = ClipboardJS;

bootstrapApplication(AppComponent, appConfig)
  .catch((err) => console.error(err));
