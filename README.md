# ⚽ Real-Time Live-Score & Standings Platform

Hệ thống theo dõi tỷ số và bảng xếp hạng bóng đá trực tuyến thời gian thực (Full-stack SPA).

## 🚀 Tính năng chính
- **Real-time Live Updates:** Tự động đồng bộ tỷ số, phút thi đấu và trạng thái trận đấu (PENDING/LIVE/FINISHED) từ dữ liệu thật của football-data.org qua **Socket.io** không cần F5.
- **Trang quản trị:** Xem số trận theo từng giải. API thêm, sửa, xóa trận vẫn có ở server nhưng chưa có màn hình.
- **Bảng xếp hạng:** Lấy bảng chính thức từ nguồn dữ liệu, cập nhật ngay khi có trận kết thúc.
- **Bảo mật & Phân quyền:** Xác thực qua **JWT Token**, băm mật khẩu bằng **Bcrypt**, tích hợp **Google OAuth 2.0**.
- **Giao diện:** Khung bố cục đen trắng gồm trang trận đấu theo ngày, chi tiết trận, bảng xếp hạng (cả mùa, sân nhà, sân khách), chấm điểm mô hình, đội bóng, tài khoản, quản trị, trận mẫu. Phần dự đoán và mô phỏng mới là chỗ trống.

## 🛠️ Công nghệ sử dụng
- **Frontend:** React, React Router, Socket.io-client, CSS thuần.
- **Backend:** Node.js, Express.js, Socket.io, JWT, Bcrypt.
- **Database:** MySQL.

## ⚙️ Hướng dẫn cài đặt & Chạy cục bộ

### 1. Yêu cầu hệ thống
- Node.js 20.19 trở lên
- MySQL Server
- Khóa API miễn phí của [football-data.org](https://www.football-data.org/client/register)

### 2. Cài đặt Backend
```bash
npm install
cp .env.example .env   # rồi điền mật khẩu MySQL và FOOTBALL_DATA_API_KEY
npm run db:setup       # tạo database football_live và các bảng
npm run dev
```

Muốn có tài khoản admin: đăng ký trên web, rồi chạy
`UPDATE users SET role = 'admin' WHERE username = '...';` trong MySQL và đăng nhập lại.

### 3. Cài đặt Frontend
```bash
cd client
npm install
npm run dev
```

## 🔄 Đồng bộ dữ liệu
- Mặc định lấy 5 giải: Premier League, La Liga, Bundesliga, Serie A và Ligue 1.
- Mỗi giải được cập nhật mỗi phút khi có trận đang đá hoặc sắp đá, và mỗi 10 phút khi không có trận.
- Lần đầu bật server mất khoảng 1 đến 2 phút mới đủ cả 5 giải, vì phải chờ giới hạn lượt gọi.
- Gói miễn phí của football-data.org cho 10 lượt gọi mỗi phút và **tỉ số có độ trễ**, không phải tức thời.
- Đổi giải: sửa `COMPETITION_CODES` trong `.env` rồi khởi động lại server.
- V.League không có trong gói miễn phí này. Muốn dùng, viết một nguồn mới có cùng ba hàm như `services/footballDataProvider.js`.

## 🧪 Kiểm thử
```bash
npm test                                # kiểm tra phần xử lý dữ liệu
TEST_DB_NAME=football_test npm test     # kiểm tra thêm phần ghi vào MySQL (database này bị xóa và tạo lại)
```
