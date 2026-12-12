import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Multienemy Craze" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
