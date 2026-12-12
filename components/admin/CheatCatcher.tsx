'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import ReplayViewer from './ReplayViewer';
import type { Replay } from '../rpg/replay';
import { formatTime } from '../profile/formatTime';

interface ReportRow {
  id: number;
  profileId: string;
  player: string;
  levelName: string;
  timeMs: number;
  reason: string;
  status: string;
  createdAt: string;
  hasReplay: boolean;
}

const STATUS_LABEL: Record<string, string> = { open: 'Held back, waiting for you', review: 'Counted, check it', confirmed: 'Cheat', cleared: 'No cheat' };

// The Cheat catcher's reports for admins: runs it refused, records that look suspicious, and a scan of old records.
export default function CheatCatcher() {
  const [tab, setTab] = useState<'todo' | 'done'>('todo');
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const [notReady, setNotReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/reports?status=${tab}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    setNotReady(!!data.notReady);
    setReports(data.reports ?? []);
  }, [tab]);

  useEffect(() => {
    setReports(null);
    load();
  }, [load]);

  async function scan() {
    setScanning(true);
    setMessage(null);
    const res = await fetch('/api/admin/scan', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    setScanning(false);
    setMessage(res.ok ? `Scanned ${data.scanned} records: ${data.suspicious} look suspicious, ${data.newReports} new report${data.newReports === 1 ? '' : 's'}.` : data?.error ?? 'Scan failed.');
    load();
  }

  async function allClear() {
    if (!window.confirm('Mark every report waiting for review as No cheat? Held-back runs will count and the players are told.')) return;
    setClearing(true);
    setMessage(null);
    const res = await fetch('/api/admin/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'allClear' }) });
    const data = await res.json().catch(() => ({}));
    setClearing(false);
    setMessage(data?.message ?? data?.error ?? (res.ok ? 'All clear.' : 'That didn’t work.'));
    load();
  }

  return (
    <section className="cheat-catcher">
      <h2>🚨 Cheat catcher</h2>
      <p className="gacha-fine">
        Every run is checked as it’s sent in. Runs it holds back and suspicious records show up here with their replay. Players aren’t told anything until
        you choose Cheat (they get a reminder) or No cheat (the run counts). Scan the records already on the lists to catch older cheating.
      </p>
      <div className="rank3d-tabs">
        <button className={tab === 'todo' ? 'on' : ''} onClick={() => setTab('todo')}>
          To review
        </button>
        <button className={tab === 'done' ? 'on' : ''} onClick={() => setTab('done')}>
          Decided
        </button>
        <button className="ability-btn" onClick={scan} disabled={scanning}>
          {scanning ? 'Scanning…' : '🔎 Scan all records'}
        </button>
        {tab === 'todo' && !!reports?.length && (
          <button className="ability-btn" onClick={allClear} disabled={clearing}>
            {clearing ? 'Clearing…' : '✅ All clear'}
          </button>
        )}
      </div>
      {message && <p className="event-ok">{message}</p>}
      {notReady && <p className="event-error">The Cheat catcher isn’t set up yet. Run the latest supabase/schema.sql.</p>}
      {reports === null ? (
        <p>Loading…</p>
      ) : reports.length === 0 ? (
        <p>{tab === 'todo' ? 'Nothing to review. 🎉' : 'No decided reports yet.'}</p>
      ) : (
        <div className="report-list">
          {reports.map((r) => (
            <Link key={r.id} href={`/admin/reports/${r.id}`} className={`report-row status-${r.status}`}>
              <strong>
                #{r.id} · {r.player} · {r.levelName} · {formatTime(r.timeMs)}
              </strong>
              <span className="report-status">{STATUS_LABEL[r.status] ?? r.status}</span>
              <span className="report-reason">{r.reason}</span>
              <small>
                {new Date(r.createdAt).toLocaleString()} · {r.hasReplay ? '🎬 replay' : 'no replay'}
              </small>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function ReportView({ id }: { id: number }) {
  const [report, setReport] = useState<{
    id: number;
    profileId: string;
    player: string;
    levelName: string;
    timeMs: number;
    reason: string;
    status: string;
    createdAt: string;
    replay: Replay | null;
    level: { grid: number[][]; start: { x: number; y: number }; enemies: { x: number; y: number; hp: number }[]; crystalPath: { x: number; y: number }[] } | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/reports/${id}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data?.error ?? 'Could not load the report.');
    else setReport(data.report);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(decision: 'confirm' | 'clear') {
    const res = await fetch(`/api/admin/reports/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data?.error ?? 'That didn’t work.');
    else {
      setDone(decision === 'confirm' ? `Marked as cheat. The player has been sent a reminder${data.removed ? ' and the time removed' : ''}.` : `Marked as no cheat. The player has been told${data.counted ? ' and the run is on the list' : ''}.`);
      load();
    }
  }

  if (error) return <p className="event-error">{error}</p>;
  if (!report) return <p>Loading…</p>;
  return (
    <div className="report-view">
      <h2>
        Report #{report.id}: <Link href={`/profiles/${report.profileId}`}>{report.player}</Link> on {report.levelName}
      </h2>
      <p>
        <strong>{formatTime(report.timeMs)}</strong> · {STATUS_LABEL[report.status] ?? report.status} · {new Date(report.createdAt).toLocaleString()}
      </p>
      <p className="report-reason">
        <strong>How it was caught:</strong> {report.reason}
      </p>
      <ReplayViewer replay={report.replay} level={report.level} claimedMs={report.timeMs} />
      {done && <p className="event-ok">{done}</p>}
      {(report.status === 'open' || report.status === 'review') && (
        <p className="report-decide">
          <button className="ability-btn notice-confirm" onClick={() => window.confirm('Cheat? The player gets a reminder to play fair and, if this time is on a list, it’s removed.') && decide('confirm')}>
            🚫 Cheat
          </button>
          <button className="ability-btn report-fine" onClick={() => window.confirm('No cheat? The run counts and the player is told.') && decide('clear')}>
            ✅ No cheat
          </button>
        </p>
      )}
    </div>
  );
}
