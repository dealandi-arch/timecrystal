import type { Metadata } from 'next';

export const metadata: Metadata = { title: "World Tour" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
