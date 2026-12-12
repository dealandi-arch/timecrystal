import type { Metadata } from 'next';

export const metadata: Metadata = { title: "The Island" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
