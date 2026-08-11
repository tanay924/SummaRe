import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { StartupErrorBoundary } from './StartupErrorBoundary';
import './style.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('The Research Skimmer viewer root element is missing.');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <StartupErrorBoundary>
      <App />
    </StartupErrorBoundary>
  </React.StrictMode>,
);
