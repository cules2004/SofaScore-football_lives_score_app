# ⚽ Real-Time Live-Score & Standings Platform

Hệ thống theo dõi tỷ số và bảng xếp hạng bóng đá trực tuyến thời gian thực (Full-stack SPA).

## 🚀 Tính năng chính
- **Real-time Live Updates:** Tự động đồng bộ tỷ số, phút thi đấu và trạng thái trận đấu (PENDING/LIVE/FINISHED) từ dữ liệu thật của football-data.org qua **Socket.io** không cần F5.
- **Trang quản trị:** Xem số trận theo từng giải. API thêm, sửa, xóa trận vẫn có ở server nhưng chưa có màn hình.
- **Bảng xếp hạng:** Lấy bảng chính thức từ nguồn dữ liệu, cập nhật ngay khi có trận kết thúc.
- **Bảo mật & Phân quyền:** Xác thực qua **JWT Token**, băm mật khẩu bằng **Bcrypt**, tích hợp **Google OAuth 2.0**.
- **Giao diện:** Khung bố cục đen trắng gồm trang trận đấu theo ngày, chi tiết trận, bảng xếp hạng (cả mùa, sân nhà, sân khách), chấm điểm mô hình, đội bóng, tài khoản, quản trị, trận mẫu.
- **Mô hình dự đoán:** Phần trăm thắng, hòa, thua và tỉ số dễ xảy ra cho 5 giải, kèm cách tính. Web lưu dự đoán trước giờ đá, khóa khi trận bắt đầu và tự chấm điểm khi có tỉ số. Xem [model/README.md](model/README.md).
- **Mô phỏng mùa giải:** Khả năng vô địch, top 4, xuống hạng của từng đội, và khả năng vô địch thay đổi thế nào qua các vòng.

## 🛠️ Công nghệ sử dụng
- **Frontend:** React, React Router, Socket.io-client, CSS thuần.
- **Backend:** Node.js, Express.js, Socket.io, JWT, Bcrypt.
- **Database:** MySQL.
- **Mô hình dự đoán:** Python.

## ⚙️ Hướng dẫn cài đặt & Chạy cục bộ

### 1. Yêu cầu hệ thống
- Node.js 20.19 trở lên
- MySQL Server
- Khóa API miễn phí của [football-data.org](https://www.football-data.org/client/register)
- Python 3.9 trở lên, để server tự dự đoán. Không có Python thì web vẫn chạy, chỉ thiếu dự đoán

### 2. Cài đặt Backend
```bash
npm install
cp .env.example .env   # rồi điền mật khẩu MySQL và FOOTBALL_DATA_API_KEY
npm run db:setup       # tạo database football_live và các bảng
npm run dev
```

Khi lấy bản mới về, chạy lại `npm run db:setup` để thêm bảng còn thiếu. Dữ liệu đang có không mất.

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

## 🔮 Dự đoán các trận sắp đá
Khi server đang bật và có `FOOTBALL_DATA_API_KEY`:
- Sau mỗi lượt đồng bộ có tỉ số hoặc lịch mới (và ít nhất mỗi giờ), server tính lại dự đoán cho các trận trong 14 ngày tới rồi lưu vào bảng `predictions`.
- Tới giờ đá thì dự đoán giữ nguyên. Trận nào server chưa kịp dự đoán trước giờ đá thì để trống, không tạo bù.
- Đúng hay sai được tính từ tỉ số thật, nên tắt server lúc trận kết thúc cũng không sao, lần bật sau sẽ chấm.
- Chỉ chấm dự đoán có thời điểm lưu sớm hơn giờ đá. Nếu nguồn báo muộn là trận đã đá sớm hơn lịch, dự đoán đó bị loại.

Xem nhanh trong cửa sổ lệnh:
```bash
npm run predict          # các trận trong 7 ngày tới
npm run predict -- 14    # 14 ngày tới
```
Cần chạy server ít nhất một lần trước đó để có lịch và tỉ số mùa này trong database. Lệnh này chỉ đọc database, không ghi gì.

## 🎲 Mô phỏng mùa giải
- Mỗi khi có tỉ số hoặc lịch mới, server chơi thử phần còn lại của mùa giải 10.000 lần rồi lưu khả năng vô địch, top 4, xuống hạng vào bảng `season_simulations`. Trang bảng xếp hạng hiện các con số này.
- Lần đầu, server tính lại cả các vòng đã đá để vẽ biểu đồ theo vòng, mất khoảng một hai phút và chạy nền. Mỗi vòng cũ chỉ dùng tỉ số có đến lúc đó.
- Cách làm, kết quả kiểm chứng và luật xếp hạng của từng giải: xem [model/README.md](model/README.md).

## 🧪 Kiểm thử
```bash
npm test                                # kiểm tra phần xử lý dữ liệu
TEST_DB_NAME=football_test npm test     # kiểm tra thêm phần ghi vào MySQL (các database football_test, football_test_du_doan và football_test_mo_phong bị xóa và tạo lại)
python -m unittest discover -s model/tests -t .   # kiểm tra mô hình dự đoán
```
