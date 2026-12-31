import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { flushQueue } from './flushQueue.js';
import { installFlushFallback } from './sync.js';
import { installUpdates } from './version.js';
import './styles/global.css';

installUpdates();

installFlushFallback();
flushQueue(); // pick up anything queued from a previous offline session

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
