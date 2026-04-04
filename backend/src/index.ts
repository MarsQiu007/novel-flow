import 'dotenv/config';
import { createServer } from 'http';
import { createApp } from './app.js';
import { initializeDatabase } from './database/index.js';

const PORT = process.env.PORT || 3000;
const DATABASE_PATH = process.env.DATABASE_PATH || './data/novel-flow.db';

// 初始化数据库
const db = initializeDatabase(DATABASE_PATH);

// 创建Express应用
const app = createApp(db);
const server = createServer(app);

// 启动服务器
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📚 Database: ${DATABASE_PATH}`);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');
  server.close(() => {
    db.close();
    console.log('Server closed');
  });
});

export { app, server, db };