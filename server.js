import footballRoutes from './routes/footballRoutes.js'; // Nhập biển chỉ đường
import express from 'express';
import cors from 'cors';
import { createServer } from 'http'; // (Thư viện có sẵn của Node)
import { Server } from 'socket.io'; // (Mới cài)
import db from './config/db.js'; // Nhập Database từ nhà mới vào
import authRoutes from './routes/authRoutes.js';
import { footballDataConfig } from './config/env.js';
import { createFootballDataProvider } from './services/footballDataProvider.js';
import { createRateLimiter } from './services/rateLimiter.js';
import { createPredictionJob } from './services/predictionService.js';
import { createSimulationJob } from './services/simulationService.js';
import { createScheduler, createSyncService } from './services/syncService.js';
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:5173", // Chỉ cho phép React kết nối
    methods: ["GET", "POST"]
  }
});

io.on('connection', (socket) => {
  console.log('⚡ Một khán giả vừa vào xem live-score, ID:', socket.id);
  
  socket.on('disconnect', () => {
    console.log('❌ Khán giả đã thoát:', socket.id);
  });
});
app.use(cors());
app.use(express.json());
app.use('/api', footballRoutes); // Mọi request bắt đầu bằng /api sẽ giao cho footballRoutes xử lý
app.use('/api/auth', authRoutes); // Mọi request bắt đầu bằng /api/auth sẽ giao cho authRoutes xử lý

// Đồng bộ dữ liệu trận đấu thật từ football-data.org
if (footballDataConfig.apiKey) {
  // Gói miễn phí cho 10 lượt gọi mỗi phút, chừa lại 1 lượt cho an toàn
  const beforeRequest = createRateLimiter({ limit: 9, windowMs: 60_000 });
  const leagues = footballDataConfig.competitions.map((competition) => ({
    name: competition,
    service: createSyncService({
      db, io, provider: createFootballDataProvider({ ...footballDataConfig, competition, beforeRequest }),
    }),
  }));
  const savePredictions = createPredictionJob({ db, io });
  const simulateSeasons = createSimulationJob({ db, io });
  createScheduler({
    leagues,
    afterRound: async (round) => {
      await savePredictions(round);
      simulateSeasons(round); // Không chờ, vì lần đầu mất khoảng một phút và không được làm chậm tỉ số
    },
  }).start();
} else {
  console.warn('⚠️ Chưa có FOOTBALL_DATA_API_KEY trong file .env nên không đồng bộ dữ liệu thật.');
}

// 3. Khởi động máy bơm
httpServer.listen(3000, () => {
  console.log('🚀 Server đang quẩy tại: http://localhost:3000');
});