import { createRoot } from 'react-dom/client';
import { App } from './App';
import { api, startupLocale } from './bridge';
import { Controller } from './controller';
import { t } from './locale.ts';
import './style.css';

async function render() {
  document.documentElement.lang = await startupLocale();
  document.title = `MuxRay · ${t('码流透镜')}`;
  const controller = new Controller(api);
  createRoot(document.getElementById('root')!).render(<App controller={controller} />);
}

void render();
