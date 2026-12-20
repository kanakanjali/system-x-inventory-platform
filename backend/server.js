const path = require('path');
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { testConnection } = require('./config/db');
const { connectRedis, isRedisConnected, INVENTORY_CACHE_TTL_SECONDS } = require('./config/redis');
const { profilerMiddleware, getPerformanceMetrics } = require('./middleware/profiler');
const zoneRoutes = require('./routes/zones');
const inventoryRoutes = require('./routes/inventory');

const app = express();
const PORT = Number(process.env.PORT || 4100);

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:4100,http://127.0.0.1:4100,http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (process.env.RENDER_EXTERNAL_URL) {
  allowedOrigins.push(process.env.RENDER_EXTERNAL_URL);
}

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    const err = new Error(`CORS policy blocked request from unauthorized origin: ${origin}`);
    err.statusCode = 403;
    return callback(err);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
};

app.use(cors(corsOptions));
app.use(express.json());
app.use(profilerMiddleware);
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.get('/api/health', async (req, res) => {
  try {
    await testConnection();
    res.json({
      status: 'ok',
      database: 'connected',
      redis: isRedisConnected() ? 'connected' : 'disconnected'
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      message: err.message
    });
  }
});

app.get('/api/metrics', (req, res) => {
  res.json({
    redis: isRedisConnected() ? 'connected' : 'disconnected',
    ttlSeconds: INVENTORY_CACHE_TTL_SECONDS,
    metrics: getPerformanceMetrics()
  });
});

app.use('/api/zones', zoneRoutes);
app.use('/api/inventory', inventoryRoutes);

app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal server error'
  });
});

if (require.main === module) {
  connectRedis();
  app.listen(PORT, () => {
    console.log(`System X API listening on http://localhost:${PORT}`);
  });
}

module.exports = app;
