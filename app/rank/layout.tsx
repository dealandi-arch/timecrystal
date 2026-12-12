import type { Metadata } from 'next';

export const metadata: Metadata = { title: "World Rank" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
