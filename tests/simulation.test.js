import test from 'node:test';
import assert from 'node:assert/strict';
import { currentSeasons, toSimulationMatch } from '../services/simulationService.js';
import { formatChance, spreadLabels, titleHistory, titleRace } from '../client/src/lib/simulation.js';

const row = (over = {}) => ({
  id: 1, league: 'fd:2021', tournament_id: 1, season: 2026, kickoff_at: new Date('2026-12-30T20:00:00Z'),
  home: 'A', home_team_id: 10, away: 'B', away_team_id: 20, source_status: 'FINISHED', home_score: 2, away_score: 1, ...over,
});

test('trận xử thua tính vào bảng điểm nhưng mô hình không học từ nó', () => {
  const m = toSimulationMatch(row({ source_status: 'AWARDED', home_score: 3, away_score: 0 }));
  assert.deepEqual([m.homeGoals, m.awayGoals, m.awarded], [null, null, [3, 0]]);
  assert.equal(toSimulationMatch(row()).awarded, null);
});

test('chỉ mô phỏng mùa mới nhất, bỏ trận hủy, đếm số vòng đã đá theo trung bình mỗi đội', () => {
  const [season, ...others] = currentSeasons([
    row({ season: 2025 }),
    row(), row({ home: 'B', home_team_id: 20, away: 'A', away_team_id: 10, source_status: 'AWARDED' }),
    row({ source_status: 'TIMED' }), row({ source_status: 'CANCELLED' }),
  ]);
  assert.equal(others.length, 0);
  assert.deepEqual([season.league, season.season, season.matches.length, season.rounds], ['en', 2026, 3, 2]);
  assert.equal(season.teams.get('A'), 10);
});

const report = (round, a, b) => ({ round, teams: { 10: { title: a }, 20: { title: b } } });

test('biểu đồ: mỗi đội một đường theo vòng, điểm cuối là lúc này', () => {
  const reports = [report(2, 0.6, 0.4), report(1, 0.5, 0.5), report(null, 0.3, 0.7)];
  const race = titleRace(reports, [{ id: 10, name: 'A' }, { id: 20, name: 'B' }, { id: 30, name: 'Mới' }], 4);
  assert.deepEqual(race.map((t) => t.name), ['B', 'A']);
  assert.deepEqual(titleHistory(reports, race), {
    labels: ['Vòng 1', 'Vòng 2', 'Bây giờ'],
    lines: [{ id: 20, name: 'B', values: [0.5, 0.4, 0.7] }, { id: 10, name: 'A', values: [0.5, 0.6, 0.3] }],
  });
  assert.deepEqual(titleRace([], [], 4), []);
});

test('không bao giờ ghi 0% hay 100%', () => {
  assert.deepEqual([0, 0.004, 0.014, 0.5, 1].map(formatChance), ['dưới 1%', 'dưới 1%', '1%', '50%', 'trên 99%']);
});

test('nhãn sát nhau được đẩy ra, không vượt khung', () => {
  assert.deepEqual(spreadLabels([100, 98, 20], 10, 0, 105), [105, 95, 20]);
});
