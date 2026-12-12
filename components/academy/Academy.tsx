'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useProfile } from '../profile/ProfileContext';
import { CLASSES, type ClassId, GRADE_CREDITS, GRADUATE_AT, GRADUATION_SHARDS, HOUSES, HOUSE_IDS, type HouseId, SHARDS_PER_CREDIT, YEARS, gradeOf } from './rules';
import { LessonGame } from './Lessons';

interface View {
  day: number;
  timetable: ClassId[];
  student: { house: HouseId; credits: number; year: string; graduated: boolean; today: Record<string, number> } | null;
  cup: Record<HouseId, number>;
  weekEnds: string;
  top: { id: string; name: string; house: HouseId; credits: number; year: string }[];
  message?: string;
  grade?: string;
}

// Daisanshinkan Academy: enrol, take today's classes, climb the years, win the House Cup.
export default function Academy() {
  const { profile } = useProfile();
  const [view, setView] = useState<View | null>(null);
  const [notReady, setNotReady] = useState(false);
  const [playing, setPlaying] = useState<ClassId | null>(null);
  const [result, setResult] = useState<{ score: number; text: string } | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/academy', { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (r.status === 503) setNotReady(true);
    else if (r.ok) setView(d);
  }, []);
  useEffect(() => {
    if (profile) void load();
  }, [profile, load]);

  const post = async (body: Record<string, unknown>) => {
    const r = await fetch('/api/academy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setView(d);
    return { ok: r.ok, text: d.message ?? d.error ?? 'Done.' };
  };
  const finished = useCallback(
    async (id: ClassId, score: number) => {
      const r = await post({ action: 'lesson', classId: id, score });
      setResult({ score, text: r.text });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  if (!profile)
    return (
      <p>
        Sign in at the top of the <Link href="/">home page</Link> to enrol.
      </p>
    );
  if (notReady) return <p className="event-error">The Academy isn’t open yet: the site owner has to run the new SQL.</p>;
  if (!view) return <p>Opening the gates…</p>;

  if (playing) {
    const c = CLASSES[playing];
    return (
      <section className="academy-lesson">
        <h2>
          {c.icon} {c.name} <small>with {c.teacher}</small>
        </h2>
        {!result ? (
          <>
            <p className="gacha-fine">{c.blurb}</p>
            <LessonGame id={playing} day={view.day} done={(s) => void finished(playing, s)} />
          </>
        ) : (
          <div className="lesson-result">
            <div className={`grade grade-${gradeOf(playing, result.score)}`}>{gradeOf(playing, result.score)}</div>
            <p>
              {result.score} {c.unit}
            </p>
            <p className="event-ok">{result.text}</p>
          </div>
        )}
        <p>
          {result && (
            <button
              className="ability-btn"
              onClick={() => {
                setResult(null);
                const again = playing;
                setPlaying(null);
                window.setTimeout(() => setPlaying(again), 0);
              }}
            >
              ↻ Try again
            </button>
          )}{' '}
          <button
            className="ability-btn story-skip"
            onClick={() => {
              setPlaying(null);
              setResult(null);
            }}
          >
            ← Back to the timetable
          </button>
        </p>
      </section>
    );
  }

  const s = view.student;
  const cupOrder = [...HOUSE_IDS].sort((a, b) => view.cup[b] - view.cup[a]);
  return (
    <div className="academy">
      {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
      {!s ? (
        <section className="academy-enrol">
          <h2>🌸 Choose your house</h2>
          <p>Your house is for life. Every credit you earn counts for it in the weekly House Cup.</p>
          <div className="academy-houses">
            {HOUSE_IDS.map((h) => (
              <button
                key={h}
                className="academy-house"
                style={{ borderColor: HOUSES[h].color }}
                onClick={async () => {
                  if (!window.confirm(`Join ${HOUSES[h].kanji} ${HOUSES[h].name} (${HOUSES[h].english})? You can’t change it later.`)) return;
                  const r = await post({ action: 'enrol', house: h });
                  setNote({ ok: r.ok, text: r.text });
                }}
              >
                <span className="academy-kanji" style={{ color: HOUSES[h].color }}>
                  {HOUSES[h].kanji}
                </span>
                <b>{HOUSES[h].name}</b>
                <small>{HOUSES[h].english}</small>
                <em>“{HOUSES[h].motto}”</em>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="academy-card" style={{ borderColor: HOUSES[s.house].color }}>
          <div>
            <span className="academy-kanji" style={{ color: HOUSES[s.house].color }}>
              {HOUSES[s.house].kanji}
            </span>
          </div>
          <div>
            <b>
              {s.graduated ? '🎓 Graduate' : s.year} · {HOUSES[s.house].name} ({HOUSES[s.house].english})
            </b>
            <div className="academy-progress">
              <span style={{ width: `${Math.min(100, (s.credits / GRADUATE_AT) * 100)}%`, background: HOUSES[s.house].color }} />
            </div>
            <small>
              {s.credits} credits{s.graduated ? '' : ` · ${GRADUATE_AT - s.credits} more to graduate (💎 ${GRADUATION_SHARDS} gift)`} · years: {YEARS.map((y) => `${y.name} ${y.from}`).join(' · ')}
            </small>
          </div>
        </section>
      )}

      <section>
        <h2>📅 Today’s timetable</h2>
        <p className="gacha-fine">
          Three classes a day, a new mix tomorrow. Grades: S {GRADE_CREDITS.S} credits, A {GRADE_CREDITS.A}, B {GRADE_CREDITS.B}, C {GRADE_CREDITS.C}, D {GRADE_CREDITS.D}. Your best grade today counts, and every credit pays 💎 {SHARDS_PER_CREDIT}. Try as often as you like.
        </p>
        <div className="academy-classes">
          {view.timetable.map((id) => {
            const c = CLASSES[id];
            const got = s?.today[id] ?? 0;
            return (
              <article key={id} className="academy-class">
                <h3>
                  {c.icon} {c.name}
                </h3>
                <small>{c.teacher}</small>
                <p>{c.blurb}</p>
                <p className="gacha-fine">{got ? `Today: ${got} credit${got === 1 ? '' : 's'}${got === GRADE_CREDITS.S ? ' (top grade!)' : ''}` : 'Not taken yet today'}</p>
                <button className="ability-btn" disabled={!s} onClick={() => setPlaying(id)}>
                  {got ? 'Take it again' : 'Start class'}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section>
        <h2>🏆 House Cup this week</h2>
        <div className="academy-cup">
          {cupOrder.map((h, i) => (
            <div key={h} className="academy-cup-row">
              <span>{i === 0 && view.cup[h] > 0 ? '🏆' : `${i + 1}.`}</span>
              <span className="academy-kanji small" style={{ color: HOUSES[h].color }}>
                {HOUSES[h].kanji}
              </span>
              <b>{HOUSES[h].name}</b>
              <span>{view.cup[h]} credits</span>
            </div>
          ))}
        </div>
        <small className="gacha-fine">The cup starts again every Monday.</small>
      </section>

      {view.top.length > 0 && (
        <section>
          <h2>🌸 Top students</h2>
          <ol className="academy-top">
            {view.top.map((t) => (
              <li key={t.id}>
                <span className="academy-kanji small" style={{ color: HOUSES[t.house].color }}>
                  {HOUSES[t.house].kanji}
                </span>{' '}
                <Link href={`/profiles/${t.id}`}>{t.name}</Link> · {t.year} · {t.credits} credits
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
