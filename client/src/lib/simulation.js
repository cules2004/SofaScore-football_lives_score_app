// Các phép tính thuần trên kết quả mô phỏng từ /api/simulations (không gọi mạng, không dùng React).

// 10.000 lần chơi thử không đủ để nói "chắc chắn" hay "không thể", nên hai đầu chỉ ghi dưới 1% và trên 99%
export const formatChance = (p) => (p < 0.01 ? 'dưới 1%' : p > 0.99 ? 'trên 99%' : `${Math.round(p * 100)}%`);

export const latestOf = (reports) => reports?.find((r) => r.round === null) ?? null;

// Các đội có cơ hội vô địch cao nhất lúc này, bỏ đội dưới 1%. teams: [{ id, name }]
export const titleRace = (reports, teams, limit) => {
  const now = latestOf(reports);
  if (!now) return [];
  return teams
    .map(({ id, name }) => ({ id, name, p: now.teams[id]?.title ?? 0 }))
    .filter((t) => t.p >= 0.01)
    .sort((a, b) => b.p - a.p)
    .slice(0, limit);
};

// Mỗi đội một đường: khả năng vô địch sau từng vòng đã đá, điểm cuối là lúc này
export const titleHistory = (reports, race) => {
  const rounds = reports.filter((r) => r.round !== null).sort((a, b) => a.round - b.round);
  const points = [...rounds, latestOf(reports)];
  return {
    labels: points.map((r) => (r.round === null ? 'Bây giờ' : `Vòng ${r.round}`)),
    lines: race.map(({ id, name }) => ({ id, name, values: points.map((r) => r.teams[id]?.title ?? 0) })),
  };
};

// Đẩy các nhãn sát nhau ra cho khỏi đè lên nhau, giữ nguyên thứ tự và không vượt khỏi [low, high]
export const spreadLabels = (positions, gap, low, high) => {
  const order = positions.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  order.forEach((item, k) => { item.y = Math.max(item.y, k ? order[k - 1].y + gap : low); });
  for (let k = order.length - 1; k >= 0; k--) {
    order[k].y = Math.min(order[k].y, k === order.length - 1 ? high : order[k + 1].y - gap);
  }
  return order.sort((a, b) => a.i - b.i).map((item) => item.y);
};
