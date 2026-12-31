import React from 'react';
import { createRoot } from 'react-dom/client';
import { applyReducedAnimations } from './lib/performanceMode.js';
import { HashRouter } from 'react-router-dom';
// Les styles communs d'abord : ceux d'une page passent par-dessus.
import './styles/global.css';
import '../../shared/ui/universes.css';
import './ui/ui.css';
import './App.css';
import App from './App.jsx';

applyReducedAnimations();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
);
