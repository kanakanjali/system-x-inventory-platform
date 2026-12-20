const http = require('http');

const SIMULATED_DB_DELAY_MS = 25;
const CACHE_ITERATIONS = 30;
const CONCURRENT_BATCHES = 25;

const sampleInventory = [
  { item_id: 1, sku: 'SX-101', item_name: 'Thermal Scanner Unit', quantity: 140, zone_id: 1, zone_code: 'ZONE-A' },
  { item_id: 2, sku: 'SX-102', item_name: 'RFID Tag Pack', quantity: 420, zone_id: 1, zone_code: 'ZONE-A' },
  { item_id: 4, sku: 'SX-201', item_name: 'Edge Gateway Router', quantity: 64, zone_id: 2, zone_code: 'ZONE-B' },
  { item_id: 6, sku: 'SX-301', item_name: 'Cold-Chain Probe', quantity: 185, zone_id: 3, zone_code: 'ZONE-C' }
];

const dbPath = require.resolve('../config/db');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    pool: {},
    executeQuery: async () => {
      await new Promise((resolve) => setTimeout(resolve, SIMULATED_DB_DELAY_MS));
      return sampleInventory;
    },
    withTransaction: async (cb) => {
      await new Promise((resolve) => setTimeout(resolve, SIMULATED_DB_DELAY_MS));
      return cb({
        execute: async (sql) => {
          if (sql.includes('SELECT')) {
            return [[{ item_id: 1, quantity: 140, zone_id: 1 }]];
          }
          return [{ affectedRows: 1, insertId: 1 }];
        }
      });
    },
    testConnection: async () => true
  }
};

const cacheStore = new Map();
const redisPath = require.resolve('../config/redis');
require.cache[redisPath] = {
  id: redisPath,
  filename: redisPath,
  loaded: true,
  exports: {
    INVENTORY_CACHE_TTL_SECONDS: 300,
    connectRedis: async () => true,
    isRedisConnected: () => true,
    getZonesCacheKey: () => 'systemx:zones:all',
    getInventoryCacheKey: (zoneId) => (zoneId ? `systemx:inventory:zone:${zoneId}` : 'systemx:inventory:all'),
    getCache: async (key) => (cacheStore.has(key) ? JSON.parse(cacheStore.get(key)) : null),
    setCache: async (key, value) => {
      cacheStore.set(key, JSON.stringify(value));
      return true;
    },
    delCache: async (...keys) => {
      let deleted = 0;
      for (const k of keys) {
        if (cacheStore.delete(k)) deleted += 1;
      }
      return deleted;
    }
  }
};

process.env.NODE_ENV = 'test';
const app = require('../server');
const { getPerformanceMetrics, resetPerformanceMetrics } = require('../middleware/profiler');

function requestJson(port, method, path, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : {}
      },
      (res) => {
        res.on('data', () => {});
        res.on('end', () => resolve({ statusCode: res.statusCode, cacheHeader: res.headers['x-cache'] }));
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  const server = app.listen(0);
  const { port } = server.address();

  try {
    resetPerformanceMetrics();

    for (let i = 0; i < CACHE_ITERATIONS; i += 1) {
      cacheStore.clear();
      await requestJson(port, 'GET', '/api/inventory');
    }

    cacheStore.clear();
    await requestJson(port, 'GET', '/api/inventory/zone/1');
    for (let i = 0; i < CACHE_ITERATIONS; i += 1) {
      await requestJson(port, 'GET', '/api/inventory/zone/1');
    }

    const batchRequests = Array.from({ length: CONCURRENT_BATCHES }, (_, i) =>
      requestJson(port, 'POST', '/api/inventory/batch', {
        batchId: `CONC-${i + 1}`,
        sourceNode: `NODE-${(i % 3) + 1}`,
        updates: [{ itemId: 1, deltaQuantity: 2 }]
      })
    );
    const batchResults = await Promise.all(batchRequests);
    const batchSuccessCount = batchResults.filter((r) => r.statusCode === 200).length;

    console.log(
      JSON.stringify(
        {
          concurrentBatchesAttempted: CONCURRENT_BATCHES,
          concurrentBatchesSucceeded: batchSuccessCount,
          metrics: getPerformanceMetrics()
        },
        null,
        2
      )
    );
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
