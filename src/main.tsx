import './lib/english-only';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import { AuthProvider } from './lib/auth';
import { isSupabaseConfigured } from './lib/supabase';
import { DatabaseNotConnected } from './pages/database-not-connected';
import './index.css';
import { AppErrorBoundary } from '@/components/error-boundary';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, gcTime: 600_000, retry: 1, refetchOnWindowFocus: false } } });

createRoot(document.getElementById('root')!).render(
  isSupabaseConfigured ? (
    <StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><AuthProvider><AppErrorBoundary><App /></AppErrorBoundary></AuthProvider></BrowserRouter></QueryClientProvider></StrictMode>
  ) : (
    <DatabaseNotConnected />
  )
);
