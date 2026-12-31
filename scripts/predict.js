// In dự đoán các trận sắp đá, kèm cách tính. Chỉ đọc database, không ghi gì.
// Chạy: npm run predict            các trận trong 7 ngày tới
//       npm run predict -- 14      14 ngày tới
import db from '../config/db.js';
import { isUpcoming, predictMatches } from '../services/predictionService.js';

const days = Number(process.argv[2]) || 7;
const percent = (p) => `${(p * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
const number = (n) => n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formula = ([average, attack, defence], goals) =>
  `${number(average)} × ${number(attack)} × ${number(defence)} = ${number(goals)}`;

try {
  const upcoming = (await predictMatches(db)).filter((m) => isUpcoming(m, new Date(), days));
  if (upcoming.length === 0) console.log(`Không có trận nào trong ${days} ngày tới. Nếu lạ thì chạy server để đồng bộ dữ liệu trước.`);
  else console.log('Bàn dự kiến = trung bình của giải × sức tấn công × phòng ngự đối thủ. Chỉ số 1 là mức trung bình.');
  let league;
  for (const m of upcoming) {
    if (m.league_name !== league) console.log(`\n=== ${league = m.league_name} ===`);
    const { probs, expectedGoals, scores, why } = m.prediction;
    const kickoff = m.kickoff_at.toLocaleString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    console.log(`\n${kickoff}  ${m.home} - ${m.away}`);
    console.log(`  ${m.home} thắng ${percent(probs[0])}, hòa ${percent(probs[1])}, ${m.away} thắng ${percent(probs[2])}`);
    console.log(`  Tỉ số dễ xảy ra: ${scores.map((s) => `${s.home}-${s.away} (${percent(s.p)})`).join(', ')}`);
    console.log(`  Bàn dự kiến của ${m.home}: ${formula(why.home, expectedGoals[0])}`);
    console.log(`  Bàn dự kiến của ${m.away}: ${formula(why.away, expectedGoals[1])}`);
  }
} catch (err) {
  console.error('❌ Không dự đoán được:', err.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
