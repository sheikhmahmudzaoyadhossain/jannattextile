import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WeaveStudio Pro - Textile CAD, Fabric Scanner & 3D Draping Software',
  description: 'Browser-based Textile CAD, Fabric Scanner & 3D Draping Software (similar to WveCAD)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">{children}</body>
    </html>
  );
}
