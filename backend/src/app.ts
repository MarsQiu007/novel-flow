import express, { Application, Request, Response } from 'express';
import Database from 'better-sqlite3';
import { createProjectsRouter } from './routes/projects.js';

export function createApp(db?: Database.Database): Application {
  const app = express();

  // 中间件
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // 健康检查路由
  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // API路由
  if (db) {
    app.use('/api/projects', createProjectsRouter(db));
  }

  // 404处理
  app.use((req: Request, res: Response) => {
    res.status(404).json({ error: 'Not Found' });
  });

  return app;
}