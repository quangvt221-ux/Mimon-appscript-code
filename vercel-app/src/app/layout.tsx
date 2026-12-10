import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Minimon Battle — Vercel',
  description: 'Bản frontend Vercel của Minimon Battle.'
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
