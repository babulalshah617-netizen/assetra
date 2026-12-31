import { AvronBrand } from '@/components/brand';

export default function Splash() {
  return <SplashScreen />;
}

export function SplashScreen() {
  return <div className="app-splash"><AvronBrand /><div className="splash-line"><span /></div></div>;
}
