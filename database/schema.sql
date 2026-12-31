-- Chạy bằng: npm run db:setup
-- external_id là mã của nguồn dữ liệu, có tiền tố theo nguồn (vd "fd:57" = đội 57 của football-data.org).
-- Dòng do admin tự tạo có external_id = NULL và không bị phần đồng bộ đụng tới.

CREATE TABLE IF NOT EXISTS tournaments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  external_id VARCHAR(40) UNIQUE,
  name VARCHAR(150) NOT NULL,
  logo_url VARCHAR(500),
  synced_at DATETIME
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS teams (
  id INT AUTO_INCREMENT PRIMARY KEY,
  external_id VARCHAR(40) UNIQUE,
  tournament_id INT,
  name VARCHAR(150) NOT NULL,
  stadium VARCHAR(150),
  manager_name VARCHAR(150),
  logo_url VARCHAR(500),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE SET NULL
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS players (
  id INT AUTO_INCREMENT PRIMARY KEY,
  external_id VARCHAR(40) UNIQUE,
  team_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  position VARCHAR(10), -- G, D, M, F
  nationality VARCHAR(100),
  jersey_number INT,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS matches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  external_id VARCHAR(40) UNIQUE,
  tournament_id INT,
  season INT,             -- Năm bắt đầu mùa giải
  matchday INT,
  kickoff_at DATETIME,    -- Giờ bóng lăn, theo UTC
  home_team_id INT NOT NULL,
  away_team_id INT NOT NULL,
  status ENUM('PENDING', 'LIVE', 'FINISHED') NOT NULL DEFAULT 'PENDING',
  source_status VARCHAR(20), -- Trạng thái gốc: PAUSED, POSTPONED, CANCELLED...
  home_score INT NOT NULL DEFAULT 0,
  away_score INT NOT NULL DEFAULT 0,
  live_minute INT,        -- NULL khi nguồn không cho biết phút thi đấu
  INDEX (kickoff_at),
  INDEX (status),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE SET NULL,
  FOREIGN KEY (home_team_id) REFERENCES teams(id) ON DELETE CASCADE,
  FOREIGN KEY (away_team_id) REFERENCES teams(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

-- Dự đoán của mô hình, mỗi trận một dòng. Được tính lại cho đến giờ đá, sau đó giữ nguyên.
-- Đúng hay sai không lưu ở đây mà tính từ tỉ số trong bảng matches, nên nguồn sửa tỉ số thì điểm tự đúng theo.
CREATE TABLE IF NOT EXISTS predictions (
  match_id INT PRIMARY KEY,
  predicted_at DATETIME NOT NULL, -- Lúc tính ra dự đoán, theo UTC. Chỉ chấm điểm khi sớm hơn kickoff_at
  locked BOOLEAN NOT NULL DEFAULT FALSE, -- Trận đã bắt đầu: không ghi đè nữa, kể cả khi bị dừng rồi xếp lại ngày
  p_home DOUBLE NOT NULL,
  p_draw DOUBLE NOT NULL,
  p_away DOUBLE NOT NULL,
  home_goals DOUBLE NOT NULL,     -- Số bàn dự kiến
  away_goals DOUBLE NOT NULL,
  detail TEXT NOT NULL,           -- JSON: scores (tỉ số dễ xảy ra), why (các số nhân ra bàn dự kiến)
  FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

-- Kết quả mô phỏng phần còn lại của mùa giải: tỉ lệ số lần chơi thử mà đội đạt được từng việc.
-- round = 0 là mô phỏng từ bây giờ, được ghi đè khi có kết quả mới. round = 10 là tính từ thời điểm sau vòng 10.
CREATE TABLE IF NOT EXISTS season_simulations (
  tournament_id INT NOT NULL,
  season INT NOT NULL,
  round INT NOT NULL,
  team_id INT NOT NULL,
  p_title DOUBLE NOT NULL,
  p_top4 DOUBLE NOT NULL,
  p_playoff DOUBLE NOT NULL,      -- Phải đá play-off trụ hạng, chỉ có ở giải 18 đội
  p_relegation DOUBLE NOT NULL,   -- Xuống hạng thẳng
  simulated_at DATETIME NOT NULL, -- Theo UTC
  PRIMARY KEY (tournament_id, season, round, team_id),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS standings (
  tournament_id INT NOT NULL,
  team_id INT NOT NULL,
  matches_played INT NOT NULL DEFAULT 0,
  wins INT NOT NULL DEFAULT 0,
  draws INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  scores_for INT NOT NULL DEFAULT 0,
  scores_against INT NOT NULL DEFAULT 0,
  points INT NOT NULL DEFAULT 0,
  PRIMARY KEY (tournament_id, team_id),
  FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
  FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  email VARCHAR(190) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'user'
) CHARACTER SET utf8mb4;
