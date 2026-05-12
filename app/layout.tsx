import type { Metadata } from 'next';
import './globals.css';
import { FlowProvider } from './context/FlowContext';
import { AdminAccessButton } from './components/AdminAccessButton';

export const metadata: Metadata = {
  title: 'Mooein Snap',
  description: 'Capture your fun moments with Mooein Snap!',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&family=Fredoka:wght@300..700&family=Luckiest+Guy&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased overflow-hidden select-none bg-black text-white">
        <FlowProvider>
          <AdminAccessButton />
          {children}
        </FlowProvider>
      </body>
    </html>
  );
}
