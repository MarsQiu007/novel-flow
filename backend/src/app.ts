import express, { Application, Request, Response } from 'express';

export function createApp(): Application {
  const app = express();

  // 中间件
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // 健康检查路由
  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // API路由（稍后添加）
  // app.use('/api/projects', projectsRouter);
  // app.use('/api/agents', agentsRouter);
  // app.use('/api/chapters', chaptersRouter);

  // 404处理
  app.use((req: Request, res: Response) => {
    res.status(404).json({ error: 'Not Found' });
  });

  return app;
}