import { getSupabase } from './supabase';
import { type Topic, pushTo, topicOf, urlFor } from './push';

// Messages shown to a player the next time they open the site (warnings about rejected runs, etc.). Players who turned
// on notifications also get them on their phone or computer straight away.
export type NoticeKind = 'warning' | 'info';

export async function addNotification(profileId: string, kind: NoticeKind, title: string, message: string, topic?: Topic): Promise<boolean> {
  try {
    const { error } = await getSupabase().from('notifications').insert({ profile_id: profileId, kind, title, message });
    const t = topic ?? topicOf(title);
    await pushTo([profileId], t, { title, body: message, url: urlFor(t, title) });
    return !error;
  } catch {
    return false; // notifications table not set up yet: the run is still refused
  }
}

// The same notice for many players at once (a notice from the admins).
export async function notifyMany(profileIds: string[], kind: NoticeKind, title: string, message: string, topic: Topic = 'notice'): Promise<number> {
  const supabase = getSupabase();
  let saved = 0;
  for (let i = 0; i < profileIds.length; i += 500) {
    const { error } = await supabase.from('notifications').insert(profileIds.slice(i, i + 500).map((id) => ({ profile_id: id, kind, title, message })));
    if (!error) saved += Math.min(500, profileIds.length - i);
  }
  await pushTo(profileIds, topic, { title, body: message, url: '/' });
  return saved;
}
