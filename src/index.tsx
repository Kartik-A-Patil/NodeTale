import React from 'react';
import ReactDOM from 'react-dom/client';
// Before the app's own CSS, so its .react-flow overrides still win.
import 'reactflow/dist/style.css';
import './index.css';
import 'prismjs/themes/prism-dark.css';
import App from './App';
import { loadCore } from './core/rust';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

await loadCore();
const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);