const { createClient } = require('redis');
require('dotenv').config();

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const INVENTORY_CACHE_TTL_SECONDS = Number(process.env.INVENTORY_CACHE_TTL_SECONDS || 300);
const useMemoryFallback = process.env.USE_MOCK_DB === 'true';
const memoryCache = new Map();

const client = createClient({
  url: REDIS_URL,
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 3) {
        return false;
      }
      return Math.min(retries * 100, 1000);
    }
  }
});

let isConnected = false;

client.on('ready', () => {
  isConnected = true;
});

client.on('end', () => {
  isConnected = false;
});

client.on('error', () => {
  isConnected = false;
});

async function connectRedis() {
  if (useMemoryFallback) {
    return true;
  }
  if (isConnected || client.isOpen) {
    return true;
  }
  try {
    await client.connect();
    isConnected = true;
    return true;
  } catch (err) {
    isConnected = false;
    return false;
  }
}

async function getCache(key) {
  if (useMemoryFallback) {
    const entry = memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return JSON.parse(entry.value);
  }
  if (!isConnected) {
    return null;
  }
  try {
    const raw = await client.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

async function setCache(key, value, ttlSeconds = INVENTORY_CACHE_TTL_SECONDS) {
  if (useMemoryFallback) {
    memoryCache.set(key, {
      value: JSON.stringify(value),
      expiresAt: Date.now() + ttlSeconds * 1000
    });
    return true;
  }
  if (!isConnected) {
    return false;
  }
  try {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    return true;
  } catch (err) {
    return false;
  }
}

async function delCache(...keys) {
  if (useMemoryFallback) {
    let deleted = 0;
    for (const key of keys) {
      if (memoryCache.delete(key)) deleted += 1;
    }
    return deleted;
  }
  if (!isConnected || keys.length === 0) {
    return 0;
  }
  try {
    return await client.del(keys);
  } catch (err) {
    return 0;
  }
}

function getInventoryCacheKey(zoneId) {
  return zoneId ? `systemx:inventory:zone:${zoneId}` : 'systemx:inventory:all';
}

function getZonesCacheKey() {
  return 'systemx:zones:all';
}

module.exports = {
  client,
  INVENTORY_CACHE_TTL_SECONDS,
  connectRedis,
  getCache,
  setCache,
  delCache,
  getInventoryCacheKey,
  getZonesCacheKey,
  isRedisConnected: () => isConnected || useMemoryFallback
};
