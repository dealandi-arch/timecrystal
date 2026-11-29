import { KDV_PLAYER_BY_ID, KDV_TEAM_BY_ID, POSITION_BY_ID, tierOf } from './database';
import { type CardProgress, EVOS, boostedOvr } from './economy';
import KdvPortrait from './KdvPortrait';

// One player card: overall, position, name and club.
export default function KdvCard({ playerId, selected, disabled, onClick, note, progress, frame }: { playerId: string; selected?: boolean; disabled?: boolean; onClick?: () => void; note?: string; progress?: CardProgress; frame?: string }) {
  const player = KDV_PLAYER_BY_ID.get(playerId);
  if (!player) return null;
  const team = KDV_TEAM_BY_ID.get(player.teamId)!;
  const position = POSITION_BY_ID[player.pos];
  const ovr = boostedOvr(player.ovr, progress);
  const evo = EVOS.find((e) => e.stage === progress?.evo);
  return (
    <button type="button" className={`kdv-card ${tierOf(ovr)}${selected ? ' selected' : ''}${evo ? ` evo-${evo.stage}` : ''}${frame ? ` frame-${frame}` : ''}`} onClick={onClick} disabled={disabled} aria-pressed={selected}>
      <span className="kdv-ovr">
        {ovr}
        {ovr > player.ovr && <sup>+{ovr - player.ovr}</sup>}
      </span>
      {evo && <span className="kdv-evo">✨ {evo.name}</span>}
      <span className="kdv-pos">
        {position.icon} {position.name}
      </span>
      <span className="kdv-face" style={{ background: team.color }}>
        <KdvPortrait playerId={playerId} size={58} />
        <span className="kdv-badge" aria-hidden="true">
          {team.crest}
        </span>
      </span>
      <strong>{player.name}</strong>
      <small>{team.name}</small>
      {note && <small className="kdv-note">{note}</small>}
    </button>
  );
}
