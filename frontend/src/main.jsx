import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { ToastProvider, ConfirmProvider } from './components/ui.jsx';
import { LangProvider } from './i18n.jsx';
import { registerSW } from './pwa.jsx';
import './index.css';
registerSW();

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <LangProvider><ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider></LangProvider>
  </BrowserRouter>
);
