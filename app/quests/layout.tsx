import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Rank Quests" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
