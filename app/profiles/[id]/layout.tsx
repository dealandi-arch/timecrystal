import type { Metadata } from 'next';
import { getSupabase, isBackendConfigured } from '../../../lib/supabase';

// the tab (and search results) show the player's name
export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const id = String(params.id ?? '');
  if (!/^\d{1,12}$/.test(id) || !isBackendConfigured()) return { title: 'Player' };
  try {
    const { data } = await getSupabase().from('profiles').select('nickname, display_name').eq('id', id).maybeSingle();
    const row = data as { nickname?: string; display_name?: string | null } | null;
    const name = row?.display_name?.trim() || row?.nickname;
    return { title: name ? `${name} · Players` : 'Player' };
  } catch {
    return { title: 'Player' };
  }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
