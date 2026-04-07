import express, { Application, Request, Response } from 'express';
import { Database } from 'bun:sqlite';
import cors from 'cors';

export function createApp(db?: Database): Application {
  const app = express();

  // CORS配置 - 允许跨域访问
  app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  }));

  // 中间件
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // 健康检查路由
  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // API路由将在index.ts中注册（需要WebSocket实例）
  // projects路由需要io参数来启动工作流

  return app;
}