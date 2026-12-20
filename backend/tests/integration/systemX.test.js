jest.mock('../../config/db', () => ({
  pool: {},
  executeQuery: jest.fn(),
  withTransaction: jest.fn(),
  testConnection: jest.fn()
}));

jest.mock('../../config/redis', () => {
  const store = new Map();
  return {
    INVENTORY_CACHE_TTL_SECONDS: 300,
    connectRedis: jest.fn(async () => true),
    isRedisConnected: jest.fn(() => true),
    getZonesCacheKey: () => 'systemx:zones:all',
    getInventoryCacheKey: (zoneId) => (zoneId ? `systemx:inventory:zone:${zoneId}` : 'systemx:inventory:all'),
    getCache: jest.fn(async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null)),
    setCache: jest.fn(async (key, value) => {
      store.set(key, JSON.stringify(value));
      return true;
    }),
    delCache: jest.fn(async (...keys) => {
      let deleted = 0;
      for (const key of keys) {
        if (store.delete(key)) deleted += 1;
      }
      return deleted;
    }),
    __resetStore: () => store.clear()
  };
});

const request = require('supertest');
const app = require('../../server');
const db = require('../../config/db');
const redis = require('../../config/redis');
const { resetPerformanceMetrics } = require('../../middleware/profiler');

describe('System X Full-Stack API Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redis.__resetStore();
    resetPerformanceMetrics();
  });

  test('GET /api/health returns connected DB and Redis status', async () => {
    db.testConnection.mockResolvedValueOnce(true);
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:4100');
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected', redis: 'connected' });
  });

  test('GET /api/health returns 503 when DB fails and 403 for blocked CORS origin', async () => {
    db.testConnection.mockRejectedValueOnce(new Error('DB down'));
    const failRes = await request(app).get('/api/health');
    expect(failRes.statusCode).toBe(503);

    const corsRes = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
    expect(corsRes.statusCode).toBe(403);
  });

  test('GET /api/zones serves MISS from DB then HIT from Redis', async () => {
    const mockZones = [
      { zone_id: 1, zone_code: 'ZONE-A', zone_name: 'North Logistics Zone', branch_count: 2, total_units: 655 }
    ];
    db.executeQuery.mockResolvedValueOnce(mockZones);

    const miss = await request(app).get('/api/zones');
    expect(miss.statusCode).toBe(200);
    expect(miss.headers['x-cache']).toBe('MISS');
    expect(miss.body).toEqual({ data: mockZones });

    const hit = await request(app).get('/api/zones');
    expect(hit.statusCode).toBe(200);
    expect(hit.headers['x-cache']).toBe('HIT');
    expect(db.executeQuery).toHaveBeenCalledTimes(1);
  });

  test('GET /api/inventory and /api/inventory/zone/:zoneId use Cache-Aside', async () => {
    const mockItems = [{ item_id: 1, sku: 'SX-101', quantity: 140, zone_id: 1 }];
    db.executeQuery.mockResolvedValueOnce(mockItems);

    const miss = await request(app).get('/api/inventory/zone/1');
    expect(miss.statusCode).toBe(200);
    expect(miss.headers['x-cache']).toBe('MISS');

    const hit = await request(app).get('/api/inventory?zoneId=1');
    expect(hit.statusCode).toBe(200);
    expect(hit.headers['x-cache']).toBe('HIT');
    expect(db.executeQuery).toHaveBeenCalledTimes(1);

    const bad = await request(app).get('/api/inventory/zone/0');
    expect(bad.statusCode).toBe(400);
  });

  test('POST /api/inventory/batch processes transactionally and invalidates cache', async () => {
    const mockConn = {
      execute: jest.fn()
        .mockResolvedValueOnce([[{ item_id: 1, quantity: 100, zone_id: 1 }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([{ insertId: 1 }])
    };
    db.withTransaction.mockImplementationOnce(async (cb) => cb(mockConn));

    const res = await request(app)
      .post('/api/inventory/batch')
      .send({
        batchId: 'BATCH-900',
        sourceNode: 'ZONE-A-NODE',
        updates: [{ itemId: 1, deltaQuantity: 25 }]
      });

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-cache']).toBe('INVALIDATED');
    expect(res.body.data.processedCount).toBe(1);
    expect(res.body.data.items[0].newQuantity).toBe(125);
    expect(redis.delCache).toHaveBeenCalledWith(
      'systemx:inventory:all',
      'systemx:zones:all',
      'systemx:inventory:zone:1'
    );
  });

  test('POST /api/inventory/batch returns 400 on invalid payload and 409 on insufficient stock', async () => {
    const badRes = await request(app).post('/api/inventory/batch').send({ batchId: 'x' });
    expect(badRes.statusCode).toBe(400);

    const mockConn = {
      execute: jest.fn().mockResolvedValueOnce([[{ item_id: 1, quantity: 5, zone_id: 1 }]])
    };
    db.withTransaction.mockImplementationOnce(async (cb) => cb(mockConn));

    const conflictRes = await request(app)
      .post('/api/inventory/batch')
      .send({
        batchId: 'BATCH-901',
        sourceNode: 'ZONE-A',
        updates: [{ itemId: 1, deltaQuantity: -10 }]
      });
    expect(conflictRes.statusCode).toBe(409);
  });

  test('GET /api/metrics returns Cache Hit vs Miss statistics', async () => {
    db.executeQuery.mockResolvedValueOnce([{ item_id: 1, sku: 'SX-101' }]);
    await request(app).get('/api/inventory');
    await request(app).get('/api/inventory');

    const metricsRes = await request(app).get('/api/metrics');
    expect(metricsRes.statusCode).toBe(200);
    expect(metricsRes.body.metrics.cacheMiss.count).toBe(1);
    expect(metricsRes.body.metrics.cacheHit.count).toBe(1);
  });
});
