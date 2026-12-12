import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Choose Your Path" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
