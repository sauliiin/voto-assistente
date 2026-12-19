import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { aquecerModulos } from './app/servicos/modulos';

bootstrapApplication(App, appConfig)
  .then(() => aquecerModulos())
  .catch((err) => console.error(err));
