import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'fs/promises';
import { backtest } from '../client/src/lib/backtest.js';
import { backtestRows, calibration, explain, grade, isLocked, liveRows, summarise, worstMisses } from '../client/src/lib/predictions.js';
import { readBacktest } from '../services/predictionService.js';

const kickoff = '2027-01-02T15:00:00.000Z';
const match = (over = {}) => ({
  id: 1, tournament_id: 1, kickoff_at: kickoff, status: 'FINISHED', source_status: 'FINISHED',
  home_team_name: 'A', away_team_name: 'B', home_score: 2, away_score: 0, ...over,
});
const prediction = (over = {}) => ({ match_id: 1, predicted_at: '2027-01-02T14:50:00.000Z', probs: [0.5, 0.3, 0.2], ...over });

test('chấm đúng, sai, và chờ kết quả', () => {
  assert.equal(grade(prediction(), match()), 'right');
  assert.equal(grade(prediction(), match({ away_score: 2 })), 'wrong');
  assert.equal(grade(prediction(), match({ status: 'LIVE', source_status: 'IN_PLAY' })), 'waiting');
});

test('không chấm dự đoán có từ giờ đá trở đi, vd nguồn báo muộn là trận đá sớm hơn', () => {
  assert.equal(grade(prediction(), match({ kickoff_at: '2027-01-02T14:30:00.000Z' })), 'late');
  assert.equal(grade(prediction({ predicted_at: kickoff }), match()), 'late');
});

test('không chấm trận xử thắng thua hoặc hủy', () => {
  assert.equal(grade(prediction(), match({ source_status: 'AWARDED' })), 'void');
  assert.equal(grade(prediction(), match({ status: 'PENDING', source_status: 'CANCELLED' })), 'void');
});

test('khóa khi tới giờ đá, kể cả lúc nguồn chưa báo trận bắt đầu', () => {
  const pending = match({ status: 'PENDING', source_status: 'TIMED' });
  assert.equal(isLocked(pending, new Date('2027-01-02T14:59:00Z')), false);
  assert.equal(isLocked(pending, new Date(kickoff)), true);
  assert.equal(isLocked({ ...pending, source_status: 'POSTPONED' }, new Date(kickoff)), false);
  assert.equal(isLocked({ ...pending, kickoff_at: null }, new Date(kickoff)), false);
});

test('chỉ trận đã chấm mới có kết quả trong bảng', () => {
  const matches = [match(), match({ id: 2, status: 'PENDING', source_status: 'TIMED' }), match({ id: 3 })];
  const rows = liveRows(matches, new Map([[1, prediction()], [2, prediction()]]), [{ id: 1, name: 'Giải' }]);
  assert.deepEqual(rows.map((r) => [r.id, r.status, r.result]), [[1, 'right', 0], [2, 'waiting', null]]);
});

test('chấm lại mùa 2025/26 ra đúng các số của mô hình Python', async () => {
  const rows = backtestRows(await readBacktest());
  const python = JSON.parse(await readFile(new URL('../model/results/test.json', import.meta.url), 'utf8'))
    .models.find((m) => m.name === 'Poisson')['2025'];
  const total = summarise(rows);
  assert.equal(total.matches, python.matches);
  assert.ok(Math.abs(total.accuracy - python.accuracy) < 1e-9);
  assert.ok(Math.abs(total.rps - python.rps) < 1e-4);
  assert.equal((total.accuracy * 100).toFixed(1), backtest.model.toFixed(1));
  assert.equal((total.alwaysHome * 100).toFixed(1), backtest.alwaysHome.toFixed(1));
  assert.equal(calibration(rows).reduce((sum, g) => sum + g.count, 0), 3 * total.matches);
  assert.ok(worstMisses(rows).every((r) => r.status === 'wrong'));
});

test('lý do chỉ nêu những yếu tố thật sự nghiêng về đội đó', () => {
  const why = { home: [1.5, 0.9, 1.1], away: [1.2, 1.3, 1.2] };
  assert.equal(explain({ expectedGoals: [1.49, 1.87], why }, 'A', 'B'), 'B được đánh giá cao hơn vì tấn công mạnh hơn và thủng lưới ít hơn.');
  assert.equal(explain({ expectedGoals: [1.7, 1.2], why: { home: [1.5, 1, 1.1], away: [1.2, 1, 1] } }, 'A', 'B'),
    'A được đánh giá cao hơn vì thủng lưới ít hơn và được đá sân nhà.');
});
