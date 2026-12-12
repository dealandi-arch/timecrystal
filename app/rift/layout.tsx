import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Rift Run" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
