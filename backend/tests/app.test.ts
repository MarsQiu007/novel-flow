import { test, expect, describe } from 'bun:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('Express App', () => {
  test('should return 200 on health check', async () => {
    const app = createApp();
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  test('should return 404 on unknown route', async () => {
    const app = createApp();
    const response = await request(app).get('/unknown');

    expect(response.status).toBe(404);
  });
});