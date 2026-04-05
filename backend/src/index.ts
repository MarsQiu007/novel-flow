import 'dotenv/config';
import { createServer } from 'http';
import { createApp } from './app.js';
import { initializeDatabase } from './database/index.js';
import { setupWebSocket } from './websocket/handler.js';

const PORT = process.env.PORT || 3000;
const DATABASE_PATH = process.env.DATABASE_PATH || './data/novel-flow.db';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

// 初始化数据库
const db = initializeDatabase(DATABASE_PATH);

// 创建Express应用
const app = createApp(db);
const httpServer = createServer(app);

// 设置WebSocket服务器
const io = setupWebSocket(httpServer, CORS_ORIGIN);

// 启动服务器
httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📚 Database: ${DATABASE_PATH}`);
  console.log(`🔌 WebSocket enabled`);
});

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');
  httpServer.close(() => {
    io.close(() => {
      db.close();
      console.log('Server closed');
    });
  });
});

export { app, httpServer, db, io };