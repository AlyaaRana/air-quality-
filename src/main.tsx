import { createRoot } from 'react-dom/client';
import AirQualityForecastPage from './features/air-quality-forecast';
import './index.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root was not found');
}

createRoot(rootElement).render(<AirQualityForecastPage />);
