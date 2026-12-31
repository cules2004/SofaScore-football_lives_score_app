import { fileURLToPath } from 'url';

// Nạp file .env ở thư mục gốc (Node >= 20.12 có sẵn, không cần thư viện dotenv).
// Biến môi trường đã đặt sẵn luôn được ưu tiên hơn giá trị trong file.
try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

export const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'football_live',
  timezone: 'Z', // Ngày giờ trận luôn lưu và đọc theo UTC
};

export const footballDataConfig = {
  apiKey: process.env.FOOTBALL_DATA_API_KEY || '',
  baseUrl: process.env.FOOTBALL_DATA_BASE_URL || 'https://api.football-data.org/v4',
  // Mặc định là 5 giải hàng đầu châu Âu
  competitions: (process.env.COMPETITION_CODES || 'PL,PD,BL1,SA,FL1')
    .split(',').map((code) => code.trim()).filter(Boolean),
};
