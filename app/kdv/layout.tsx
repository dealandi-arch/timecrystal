import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Cup of Unity" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
