import { useState } from 'react';
import { formatChance, spreadLabels } from './lib/simulation.js';

const WIDTH = 560;
const HEIGHT = 280;
const LEFT = 40;
const RIGHT = 400; // Bên phải để chỗ cho tên đội
const TOP = 12;
const BOTTOM = 246;
const DASHES = ['', '8 4', '2 4', '10 3 2 3']; // Phân biệt được cả khi in đen trắng

const shorten = (name) => (name.length > 19 ? `${name.slice(0, 18).trimEnd()}…` : name);

// Biểu đồ đường: mỗi đội một đường, trục ngang là vòng đấu. Tối đa 4 đội.
export default function TitleChart({ labels, lines }) {
  const [active, setActive] = useState(null);
  const last = labels.length - 1;
  const x = (i) => LEFT + (i / last) * (RIGHT - LEFT);
  const y = (p) => BOTTOM - p * (BOTTOM - TOP);
  const labelY = spreadLabels(lines.map((l) => y(l.values[last])), 18, TOP + 4, BOTTOM);
  const every = Math.ceil(last / 6);
  const shown = active ?? last;

  const follow = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    setActive(Math.min(last, Math.max(0, Math.round(((at - LEFT) / (RIGHT - LEFT)) * last))));
  };

  return (
    <>
      <div className="scroll">
        <svg className="line-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Khả năng vô địch sau từng vòng, số liệu ở bảng bên dưới"
          onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setActive(null)}>
          {[0, 0.25, 0.5, 0.75, 1].map((p) => (
            <g key={p}>
              <line x1={LEFT} x2={RIGHT} y1={y(p)} y2={y(p)} stroke="#ddd" />
              <text x={LEFT - 6} y={y(p) + 4} textAnchor="end">{p * 100}%</text>
            </g>
          ))}
          {labels.map((label, i) => (i < last && i % every === 0 && last - i >= every / 2 ? (
            <text key={label} x={x(i)} y={BOTTOM + 20} textAnchor="middle">{label.replace('Vòng ', '')}</text>
          ) : null))}
          <text x={x(last)} y={BOTTOM + 20} textAnchor="middle">Nay</text>
          {active !== null && <line x1={x(active)} x2={x(active)} y1={TOP} y2={BOTTOM} stroke="#8c8c8c" />}
          {lines.map((line, i) => (
            <g key={line.id}>
              <polyline points={line.values.map((p, k) => `${x(k)},${y(p)}`).join(' ')} fill="none" stroke="#222" strokeWidth="2"
                strokeDasharray={DASHES[i]} strokeLinejoin="round" />
              <circle cx={x(shown)} cy={y(line.values[shown])} r="4" fill="#222" stroke="#fff" strokeWidth="2" />
              <line x1={RIGHT + 6} x2={RIGHT + 18} y1={y(line.values[last])} y2={labelY[i]} stroke="#8c8c8c" />
              <text x={RIGHT + 22} y={labelY[i] + 4}>{shorten(line.name)}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="legend-lines" aria-live="off">
        <b>{labels[shown]}</b>
        {lines.map((line, i) => (
          <span key={line.id}>
            <svg width="28" height="8" aria-hidden="true"><line x1="0" x2="28" y1="4" y2="4" stroke="#222" strokeWidth="2" strokeDasharray={DASHES[i]} /></svg>
            {line.name}: {formatChance(line.values[shown])}
          </span>
        ))}
      </div>
      <details>
        <summary>Xem dạng bảng</summary>
        <div className="scroll">
          <table>
            <thead><tr><th>Thời điểm</th>{lines.map((l) => <th key={l.id} className="num">{l.name}</th>)}</tr></thead>
            <tbody>
              {labels.map((label, k) => (
                <tr key={label}><td>{label}</td>{lines.map((l) => <td key={l.id} className="num">{formatChance(l.values[k])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
