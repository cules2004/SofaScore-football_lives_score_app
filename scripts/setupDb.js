// Tạo database và các bảng. Chạy lại nhiều lần không mất dữ liệu.
import { readFile } from 'fs/promises';
import mysql from 'mysql2/promise';
import { dbConfig } from '../config/env.js';

const { database, ...server } = dbConfig;
const conn = await mysql.createConnection({ ...server, multipleStatements: true });

try {
  await conn.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4', [database]);
  await conn.query('USE ??', [database]);

  // Database cũ của bản giả lập có bảng matches nhưng thiếu cột mới: dừng lại thay vì trộn dữ liệu.
  const [tables] = await conn.query("SHOW TABLES LIKE 'matches'");
  if (tables.length > 0) {
    const [columns] = await conn.query("SHOW COLUMNS FROM matches LIKE 'external_id'");
    if (columns.length === 0) {
      throw new Error(`Database "${database}" đang dùng cấu trúc cũ. Hãy đặt DB_NAME trong .env thành tên khác, ví dụ football_live.`);
    }
  }

  await conn.query(await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8'));
  console.log(`✅ Database "${database}" đã sẵn sàng.`);
} catch (err) {
  console.error('❌ Không tạo được database:', err.message);
  process.exitCode = 1;
} finally {
  await conn.end();
}
