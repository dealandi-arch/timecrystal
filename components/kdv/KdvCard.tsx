import { KDV_PLAYER_BY_ID, KDV_TEAM_BY_ID, POSITION_BY_ID, tierOf } from './database';

// One player card: overall, position, name and club.
export default function KdvCard({ playerId, selected, disabled, onClick, note }: { playerId: string; selected?: boolean; disabled?: boolean; onClick?: () => void; note?: string }) {
  const player = KDV_PLAYER_BY_ID.get(playerId);
  if (!player) return null;
  const team = KDV_TEAM_BY_ID.get(player.teamId)!;
  const position = POSITION_BY_ID[player.pos];
  return (
    <button type="button" className={`kdv-card ${tierOf(player.ovr)}${selected ? ' selected' : ''}`} onClick={onClick} disabled={disabled} aria-pressed={selected}>
      <span className="kdv-ovr">{player.ovr}</span>
      <span className="kdv-pos">
        {position.icon} {position.name}
      </span>
      <span className="kdv-crest" style={{ background: team.color }} aria-hidden="true">
        {team.crest}
      </span>
      <strong>{player.name}</strong>
      <small>{team.name}</small>
      {note && <small className="kdv-note">{note}</small>}
    </button>
  );
}
