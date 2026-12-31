import test from 'node:test';
import assert from 'node:assert/strict';
import { toModelMatch, runModel, isUpcoming } from '../services/predictionService.js';

const row = (over = {}) => ({
  id: 7, league: 'fd:2021', season: 2026, kickoff_at: new Date('2026-12-30T20:00:00Z'),
  home: 'Arsenal FC', away: 'Chelsea FC', source_status: 'FINISHED', home_score: 2, away_score: 1,
  ...over,
});

test('trận đã xong được đưa cho mô hình kèm tỉ số', () => {
  assert.deepEqual(toModelMatch(row()), {
    id: 7, league: 'en', season: 2026, date: '2026-12-30', home: 'Arsenal FC', away: 'Chelsea FC', homeGoals: 2, awayGoals: 1,
  });
});

test('trận chưa xong hoặc bị xử thua không có tỉ số, dù database ghi 0-0 hay 3-0', () => {
  for (const source_status of ['TIMED', 'IN_PLAY', 'PAUSED', 'POSTPONED', 'CANCELLED', 'AWARDED']) {
    const m = toModelMatch(row({ source_status }));
    assert.deepEqual([m.homeGoals, m.awayGoals], [null, null], source_status);
  }
});

test('trận sắp đá: chưa bắt đầu, trong khoảng ngày cần xem, không bị hoãn', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const upcoming = (over) => isUpcoming(row({ source_status: 'TIMED', ...over }), now, 7);
  assert.equal(upcoming(), true);
  assert.equal(upcoming({ source_status: 'SCHEDULED' }), true);
  assert.equal(upcoming({ source_status: 'POSTPONED' }), false);
  assert.equal(upcoming({ kickoff_at: new Date('2026-12-30T11:00:00Z') }), false);
  assert.equal(upcoming({ kickoff_at: new Date('2027-01-20T20:00:00Z') }), false);
});

test('gọi mô hình Python thật', async (t) => {
  let result;
  try {
    result = await runModel([toModelMatch(row()), toModelMatch(row({ id: 8, source_status: 'TIMED', kickoff_at: new Date('2027-01-02T15:00:00Z') }))]);
  } catch (err) {
    if (err.code === 'NO_PYTHON') return t.skip(err.message);
    throw err;
  }
  assert.deepEqual(result.map((p) => p.id), [7, 8]);
  for (const p of result) assert.ok(Math.abs(p.probs[0] + p.probs[1] + p.probs[2] - 1) < 0.001);
});

test('báo rõ khi tên đội không khớp với dữ liệu của mô hình', async (t) => {
  const strange = [1, 2].map((id) => toModelMatch(row({ id, home: `Lạ ${id}`, away: `Lạ ${id + 2}` })));
  try {
    await runModel(strange);
    assert.fail('phải báo lỗi');
  } catch (err) {
    if (err.code === 'NO_PYTHON') return t.skip(err.message);
    assert.match(err.message, /Tên đội không khớp.*Lạ 1/);
  }
});
