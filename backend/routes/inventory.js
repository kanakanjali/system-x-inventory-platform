const express = require('express');
const InventoryModel = require('../models/inventoryModel');
const { validateBatchPayload } = require('../utils/batchValidator');
const {
  INVENTORY_CACHE_TTL_SECONDS,
  getCache,
  setCache,
  delCache,
  getInventoryCacheKey,
  getZonesCacheKey
} = require('../config/redis');
const { nsToMs } = require('../middleware/profiler');

const router = express.Router();

async function handleInventoryRead(req, res, next, zoneId = null) {
  try {
    const cacheKey = getInventoryCacheKey(zoneId);
    const cached = await getCache(cacheKey);
    if (cached !== null) {
      req.perf?.setCache('HIT');
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('X-Cache-Key', cacheKey);
      return res.json({ data: cached });
    }

    req.perf?.setCache('MISS');
    const dbStartNs = process.hrtime.bigint();
    const items = await InventoryModel.findInventory(zoneId);
    req.perf?.recordDb(nsToMs(process.hrtime.bigint() - dbStartNs));

    await setCache(cacheKey, items, INVENTORY_CACHE_TTL_SECONDS);
    res.setHeader('X-Cache', 'MISS');
    res.setHeader('X-Cache-Key', cacheKey);
    res.setHeader('X-Cache-TTL', String(INVENTORY_CACHE_TTL_SECONDS));
    return res.json({ data: items });
  } catch (err) {
    return next(err);
  }
}

router.get('/', async (req, res, next) => {
  const { zoneId } = req.query;
  if (zoneId !== undefined) {
    const parsedId = Number(zoneId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return res.status(400).json({ error: 'Invalid zoneId query parameter.' });
    }
    return handleInventoryRead(req, res, next, parsedId);
  }
  return handleInventoryRead(req, res, next, null);
});

router.get('/zone/:zoneId', async (req, res, next) => {
  const zoneId = Number(req.params.zoneId);
  if (!Number.isInteger(zoneId) || zoneId <= 0) {
    return res.status(400).json({ error: 'Invalid zoneId parameter.' });
  }
  return handleInventoryRead(req, res, next, zoneId);
});

router.post('/batch', async (req, res, next) => {
  try {
    const validation = validateBatchPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const dbStartNs = process.hrtime.bigint();
    const result = await InventoryModel.processBatchUpdate(validation.data);
    req.perf?.recordDb(nsToMs(process.hrtime.bigint() - dbStartNs));

    const keysToInvalidate = [
      getInventoryCacheKey(null),
      getZonesCacheKey(),
      ...result.affectedZoneIds.map((id) => getInventoryCacheKey(id))
    ];
    await delCache(...keysToInvalidate);

    req.perf?.setCache('INVALIDATED');
    res.setHeader('X-Cache', 'INVALIDATED');
    return res.status(200).json({
      data: result,
      cacheInvalidated: keysToInvalidate
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
