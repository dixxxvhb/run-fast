import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
void navigator.storage?.persist?.().catch(() => {}); // ask the phone not to clear the sign-in to save space
createRoot(document.getElementById('root')!).render(<App />);
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
