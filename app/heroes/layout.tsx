import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Best Heroes" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
