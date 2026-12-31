import { Card, Placeholder } from '../components.jsx';

export default function SampleMatch() {
  return (
    <>
      <h1>Phân tích trận mẫu</h1>
      <div className="columns">
        <div>
          <Card title="Bản đồ cú sút">
            <Placeholder>Sân bóng nhìn từ trên xuống. Mỗi chấm là một cú sút, chấm to là cơ hội ngon, chấm đậm là bàn thắng. Kèm nút phát lại theo phút.</Placeholder>
          </Card>
        </div>
        <aside>
          <Card title="Diễn biến"><Placeholder>Sự kiện hiện dần theo phút khi phát lại.</Placeholder></Card>
          <Card><p className="muted">Đây sẽ là phát lại trận cũ, không phải trực tiếp. Dữ liệu dự kiến lấy từ StatsBomb.</p></Card>
        </aside>
      </div>
    </>
  );
}
