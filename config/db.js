import mysql from 'mysql2/promise';
import { dbConfig } from './env.js';

const db = mysql.createPool({
  ...dbConfig,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

export default db; // Xuất ra để các file khác dùng
