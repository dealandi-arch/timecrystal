import { getSupabase } from './supabase';
import { logAdmin } from './admin';
import { addNotification } from './notify';
import { keepReplay } from './cheatCatcher';

export interface ReportRow {
  id: number;
  profile_id: string;
  level_id: number;
  level_name: string;
  time_ms: number;
  status: string;
  replay: unknown;
}

// "No cheat": a held-back run goes on the list if it's the player's best, and they're told it counts.
export async function clearReport(r: ReportRow, adminId: string): Promise<{ counted: boolean }> {
  const supabase = getSupabase();
  let counted = false;
  if (r.status === 'open') {
    const { data: best } = await supabase.from('best_runs').select('time_ms').eq('profile_id', r.profile_id).eq('level_id', r.level_id).maybeSingle();
    if (!best || r.time_ms < (best as { time_ms: number }).time_ms) {
      await supabase.from('best_runs').upsert({ profile_id: r.profile_id, level_id: r.level_id, time_ms: r.time_ms, kills: 0, secrets: 0, completed_at: new Date().toISOString() });
      if (r.replay) await keepReplay(r.profile_id, r.level_id, r.time_ms, r.replay);
      counted = true;
    }
    await addNotification(r.profile_id, 'info', 'Your run counts', `An admin checked your ${(r.time_ms / 1000).toFixed(2)}s run on ${r.level_name}. It’s fine${counted ? ', and it’s now on the list' : ''}.`);
  }
  await supabase.from('cheat_reports').update({ status: 'cleared', reviewed_by: adminId, reviewed_at: new Date().toISOString() }).eq('id', r.id);
  await logAdmin(adminId, r.profile_id, 'noCheat', `report #${r.id} (${r.level_name}, ${(r.time_ms / 1000).toFixed(2)}s)${counted ? ', run put on the list' : ''}`);
  return { counted };
}
