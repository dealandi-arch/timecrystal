import { KDV_MEANING, KDV_NAME, KDV_WORDS, POSITIONS } from './database';
import { KO_WEIGHT, MAX_ROUNDS, SHOUTS } from './engine';
import { EVOS, LEAGUE_REWARD, MARO, MAX_UPGRADE, OVR_PER_UPGRADE, TOURNAMENT_REWARD } from './economy';
import { MATCHDAYS } from './league';

// The rules of the Cup, kept next to the numbers they describe.
export default function KdvRules() {
  return (
    <div className="kdv-rules">
      <h2>📖 Rules of the {KDV_NAME}</h2>
      <p>
        <em>{KDV_MEANING}.</em>
      </p>

      <h3>1. Your team</h3>
      <ul>
        <li>7 starters, one in each position, and 3 subs of any position.</li>
        <li>Each spot offers 5 cards. Pick one, or redraw for Emerald Shards or Aizodon. Every redraw costs more; prices reset each new season.</li>
        <li>Cards are rated 60 to 140. A higher number means more health, harder hits and stronger healing.</li>
        <li>You can’t change your team while a match is being played.</li>
      </ul>

      <h3>2. Positions</h3>
      <ul>
        {POSITIONS.map((p) => (
          <li key={p.id}>
            {p.icon} <strong>{p.name}:</strong> {p.role}
          </li>
        ))}
      </ul>

      <h3>3. A match</h3>
      <ul>
        <li>A match lasts up to {MAX_ROUNDS} rounds. In each round both teams attack at the same time.</li>
        <li>A knockout is a score. The scoreboard counts knockouts, and the scorer list shows who got each one.</li>
        <li>A match ends early if a whole team is knocked out and has no subs left.</li>
        <li>
          At full time, the winner is decided by the health each team has left, plus {Math.round(KO_WEIGHT * 100)}% for every knockout it scored. If it’s very close, it’s a draw. So the team with
          fewer knockouts can still win if it has kept much more of its health.
        </li>
      </ul>

      <h3>4. Your orders, before each round</h3>
      <ul>
        {SHOUTS.map((s) => (
          <li key={s.id}>
            {s.icon} <strong>{s.label}</strong> {s.effect}
          </li>
        ))}
        <li>
          💥 <strong>Unleash:</strong> one player hits much harder for a round, but takes more damage. Once per player per match.
        </li>
        <li>
          🎯 <strong>Target:</strong> tell your team to go after one opponent. Not every attack will listen.
        </li>
        <li>
          🔁 <strong>Substitution:</strong> bring a sub on with full health. The player taken off can’t return.
        </li>
        <li>The rest is chance. You can also let the computer play out the rest of the match, and watch it.</li>
      </ul>

      <h3>5. League and tournaments</h3>
      <ul>
        <li>
          League: 20 teams. You meet each of the other {MATCHDAYS} once. <strong>Win 3 points, draw 1, loss 0.</strong> Ties are split by knockout difference, then knockouts scored.
        </li>
        <li>The AI teams play each other on every matchday and earn points too. You can watch their matches.</li>
        <li>Only the Godly Admin organises tournaments: a league, a knockout, or groups then a knockout, with or without computer teams. Your squad is locked when the tournament starts.</li>
        <li><strong>Live tournaments:</strong> the matchups are drawn as soon as it starts and each round follows the last. Press Join within the time shown (3 to 5 minutes) or you lose automatically. If neither side arrives, both lose (in a knockout, the higher seed goes through).</li>
        <li>A knockout match can’t be drawn: the healthier side at full time goes through, then the higher seed.</li>
        <li>If someone takes too long over their orders (30 to 90 seconds, set by the organiser), the computer gives them for that round.</li>
      </ul>

      <h3>6. Maromono</h3>
      <ul>
        <li>
          Earned by playing (it can’t be bought with real money; a little can be swapped at the currency exchange). League: {MARO}
          {LEAGUE_REWARD.win} / {MARO}
          {LEAGUE_REWARD.draw} / {MARO}
          {LEAGUE_REWARD.loss} for a win, draw or loss (half if you simulate), plus a season bonus. Tournament: {MARO}
          {TOURNAMENT_REWARD.win} / {MARO}
          {TOURNAMENT_REWARD.draw} / {MARO}
          {TOURNAMENT_REWARD.loss}.
        </li>
        <li>
          Upgrades add {OVR_PER_UPGRADE} overall, up to {MAX_UPGRADE} times. Evolutions: {EVOS.map((e) => `${e.name} (${e.matches} matches${e.wins ? `, ${e.wins} wins` : ''})`).join(', ')}.
          No card goes above 140.
        </li>
        <li>Upgrades and evolutions count in tournaments unless the organiser turns them off. Walkovers pay nothing. Boosts work only in the league. Merch changes looks only.</li>
      </ul>

      <h3>The Time Crystal words in the club names</h3>
      <ul>
        {KDV_WORDS.map(([word, meaning]) => (
          <li key={word}>
            <strong>{word}</strong>: {meaning}
          </li>
        ))}
      </ul>
    </div>
  );
}
