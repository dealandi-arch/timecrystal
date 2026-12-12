import type { Metadata } from 'next';

export const metadata: Metadata = { title: "Daily Wheel & Quests" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
