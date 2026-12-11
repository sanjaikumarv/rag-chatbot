import type { Metadata } from 'next';
import { AuthProvider } from '@/stores/auth-store';
import './globals.css';

export const metadata: Metadata = {
  title: 'Enterprise RAG Chatbot',
  description:
    'Production Retrieval-Augmented Generation workspace with live ingestion and multi-layer caching',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-950 text-slate-100 font-sans">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
