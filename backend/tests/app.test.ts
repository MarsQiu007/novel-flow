import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Express App', () => {
  it('should return 200 on health check', async () => {
    const app = createApp();
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('should return 404 on unknown route', async () => {
    const app = createApp();
    const response = await request(app).get('/unknown');

    expect(response.status).toBe(404);
  });
});