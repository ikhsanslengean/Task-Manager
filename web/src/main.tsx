import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { AuthError } from './api';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import './index.css';

// iOS memperbesar layar saat kolom ketik < 16px difokus. maximum-scale=1 mencegah itu;
// di iOS cubit-zoom manual tetap bisa (Safari mengabaikannya untuk gerakan pengguna).
// Hanya untuk iOS/iPadOS: di Android pengaturan ini akan mematikan cubit-zoom.
// interactive-widget=resizes-content (index.html): di Android, tinggi halaman menyusut saat keyboard muncul
// sehingga sheet dan tombolnya tidak tertutup keyboard.
if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
  document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content');
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) => !(err instanceof AuthError) && count < 2,
      refetchOnWindowFocus: true,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>
);
