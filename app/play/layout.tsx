import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Basic Levels" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
