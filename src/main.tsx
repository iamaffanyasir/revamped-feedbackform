import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import '@fontsource/caveat/500.css';
import '@fontsource/caveat/700.css';
import '@fontsource-variable/inter';
import './index.css';
import Home from './app/Home';
import ShortLink from './app/ShortLink';

const Kiosk = lazy(() => import('./app/Kiosk'));
const Board = lazy(() => import('./app/Board'));
const Admin = lazy(() => import('./admin/Admin'));
const Super = lazy(() => import('./super/Super'));

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<div className="grid h-dvh place-items-center bg-black text-white/50">Loading…</div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/kiosk" element={<Kiosk />} />
          <Route path="/board" element={<Board />} />
          <Route path="/t/:code?" element={<ShortLink role="kiosk" />} />
          <Route path="/b/:code?" element={<ShortLink role="board" />} />
          <Route path="/admin/*" element={<Admin />} />
          <Route path="/super" element={<Super />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
