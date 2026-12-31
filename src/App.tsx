import { Suspense } from 'react';
import AppRoutes from '@/pages/app-shell';
import { SplashScreen as Splash } from '@/pages/splash';
import './theme.css';

export default function App() {
  return (
    <Suspense fallback={<Splash />}>
      <AppRoutes />
    </Suspense>
  );
}
