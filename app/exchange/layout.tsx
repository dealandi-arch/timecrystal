import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Currency Exchange" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
