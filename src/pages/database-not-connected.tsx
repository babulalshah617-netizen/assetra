import { Database, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AvronBrand, PartnerCredit } from '@/components/brand';

export function DatabaseNotConnected() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0b2447]/10 dark:bg-white/10">
            <Database className="h-7 w-7 text-[#0b2447] dark:text-white" />
          </div>
        </div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Database not connected</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          AVRON 360 loads normally once its database connection is restored. The connection settings are not
          available in this environment, so the app paused here instead of showing an error.
        </p>
        <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          In your Bolt project, open the database settings (the database icon at the top) and reconnect or
          verify the database connection. The app then picks up the connection automatically.
        </p>
        <Button
          className="mt-6 w-full bg-[#0b2447] text-white hover:bg-[#0b2447]/90"
          onClick={() => window.location.reload()}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Try again
        </Button>
        <div className="mt-8 border-t border-slate-100 pt-4 dark:border-slate-800">
          <AvronBrand />
          <div className="mt-2">
            <PartnerCredit />
          </div>
        </div>
      </div>
    </div>
  );
}
