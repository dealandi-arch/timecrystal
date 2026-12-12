import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Summon Heroes" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
