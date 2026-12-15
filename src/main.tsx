import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import ChristmasTheme from './components/christmas/ChristmasTheme';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChristmasTheme variant="light" />
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
