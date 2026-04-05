import 'dotenv/config';
import { createServer } from 'http';
import { createApp } from './app.js';
import { initializeDatabase } from './database/index.js';
import { setupWebSocket } from './websocket/handler.js';
import { createNovelsRouter } from './routes/novels.js';
import { createChaptersRouter } from './routes/chapters.js';
import { createOutlinesRouter } from './routes/outlines.js';
import { createCharactersRouter } from './routes/characters.js';
import { createSettingsRouter } from './routes/settings.js';

const PORT = process.env.PORT || 3000;
const DATABASE_PATH = process.env.DATABASE_PATH || './data/novel-flow.db';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

// 初始化数据库
const db = initializeDatabase(DATABASE_PATH);

// 创建Express应用 (先创建基础app，后续会添加WebSocket相关路由)
const app = createApp(db);
const httpServer = createServer(app);

// 设置WebSocket服务器
const io = setupWebSocket(httpServer, CORS_ORIGIN);

// 创建并挂载novels路由 (需要WebSocket支持)
if (db && io) {
  const novelsRouter = createNovelsRouter(db, io);
  app.use('/api/novels', novelsRouter);
}

// 挂载其他API路由
if (db) {
  const chaptersRouter = createChaptersRouter(db);
  const outlinesRouter = createOutlinesRouter(db);
  const charactersRouter = createCharactersRouter(db);
  const settingsRouter = createSettingsRouter(db);

  app.use('/api/chapters', chaptersRouter);
  app.use('/api/outlines', outlinesRouter);
  app.use('/api/characters', charactersRouter);
  app.use('/api/settings', settingsRouter);
}

// 404处理 - 必须在所有路由之后
app.use((req: any, res: any) => {
  res.status(404).json({ error: 'Not Found' });
});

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