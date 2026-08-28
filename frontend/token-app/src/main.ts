import ClipboardJS from 'clipboard';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Inyecta ClipboardJS en el contexto global de la ventana
(window as any)['ClipboardJS'] = ClipboardJS;

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
