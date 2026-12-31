import { useState } from 'react';
import { Bar, Card, Placeholder, Stat, Tabs } from '../components.jsx';
import { backtest } from '../lib/backtest.js';

const number = (n, digits) => n.toLocaleString('vi-VN', { minimumFractionDigits: digits });

function Backtest() {
  return (
    <>
      <div className="thirds">
        <Stat label="Tỉ lệ đoán đúng" value={`${number(backtest.model, 1)}%`} note={`Trên ${number(backtest.matches)} trận của 5 giải`} />
        <Stat label="Sai số RPS" value={number(backtest.rps, 4)} note="Càng thấp càng tốt" />
        <Stat label="Hơn cách đoán đơn giản" value={`+${number(backtest.model - backtest.alwaysHome, 1)} điểm`} note="So với luôn đoán đội nhà thắng" />
      </div>
      <div className="columns">
        <div>
          <Card title="So với hai mốc đơn giản">
            <Bar label="Mô hình của đồ án" percent={backtest.model} />
            <Bar label="Chỉ dùng điểm Elo" percent={backtest.elo} />
            <Bar label="Luôn đoán đội nhà" percent={backtest.alwaysHome} />
          </Card>
          <Card title="Những trận đoán sai nhất">
            <Placeholder>Bảng trận, kết quả, mô hình nghiêng về đội nào, vì sao sai. Chờ phần dự đoán.</Placeholder>
          </Card>
        </div>
        <aside>
          <Card title="Khi báo 60% thì có đúng 60% không?">
            <Placeholder>Biểu đồ phần trăm mô hình báo so với phần trăm xảy ra thật. Chờ phần dự đoán.</Placeholder>
          </Card>
          <Card title="Đúng theo từng giải">
            <Placeholder>Tỉ lệ đúng của từng giải trong 5 giải. Chờ phần dự đoán.</Placeholder>
          </Card>
        </aside>
      </div>
      <Card title="Toàn bộ dự đoán">
        <Placeholder>Bảng ngày, trận, phần trăm thắng / hòa / thua, kết quả, đúng hay sai. Chờ phần dự đoán.</Placeholder>
      </Card>
    </>
  );
}

export default function Accuracy() {
  const [mode, setMode] = useState('backtest');
  return (
    <>
      <h1>Mô hình đoán đúng bao nhiêu?</h1>
      <Tabs label="Nguồn số liệu" value={mode} onChange={setMode}
        options={[{ value: 'live', label: 'Dự đoán thật mùa này' }, { value: 'backtest', label: 'Chạy thử lại mùa 2025/26' }]} />
      {mode === 'backtest' ? <Backtest /> : (
        <Card><Placeholder>Chưa có dự đoán thật nào. Web chưa bắt đầu dự đoán trước trận.</Placeholder></Card>
      )}
    </>
  );
}
