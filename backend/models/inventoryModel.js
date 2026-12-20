const { executeQuery, withTransaction } = require('../config/db');
const {
  findAllZonesMock,
  findInventoryMock,
  processBatchUpdateMock
} = require('../config/mockStore');

class InventoryModel {
  static async findAllZones() {
    if (process.env.USE_MOCK_DB === 'true') {
      return findAllZonesMock();
    }
    const sql = `
      SELECT
        z.zone_id,
        z.zone_code,
        z.zone_name,
        z.region,
        z.is_active,
        COUNT(DISTINCT b.branch_id) AS branch_count,
        COALESCE(SUM(ii.quantity), 0) AS total_units
      FROM zones z
      LEFT JOIN branches b ON b.zone_id = z.zone_id AND b.is_active = ?
      LEFT JOIN inventory_items ii ON ii.branch_id = b.branch_id
      WHERE z.is_active = ?
      GROUP BY z.zone_id, z.zone_code, z.zone_name, z.region, z.is_active
      ORDER BY z.zone_id ASC
    `;
    return executeQuery(sql, [true, true]);
  }

  static async findInventory(zoneId = null) {
    if (process.env.USE_MOCK_DB === 'true') {
      return findInventoryMock(zoneId);
    }
    const params = [true, true];
    let zoneFilter = '';
    if (zoneId !== null) {
      zoneFilter = 'AND z.zone_id = ?';
      params.push(zoneId);
    }

    const sql = `
      SELECT
        ii.item_id,
        ii.sku,
        ii.item_name,
        ii.category,
        ii.quantity,
        ii.reorder_level,
        ii.unit_cost,
        ii.updated_at,
        b.branch_id,
        b.branch_code,
        b.branch_name,
        z.zone_id,
        z.zone_code,
        z.zone_name
      FROM inventory_items ii
      INNER JOIN branches b ON b.branch_id = ii.branch_id
      INNER JOIN zones z ON z.zone_id = b.zone_id
      WHERE b.is_active = ?
        AND z.is_active = ?
        ${zoneFilter}
      ORDER BY z.zone_id ASC, b.branch_id ASC, ii.item_name ASC
    `;
    return executeQuery(sql, params);
  }

  static async processBatchUpdate({ batchId, sourceNode, updates }) {
    if (process.env.USE_MOCK_DB === 'true') {
      return processBatchUpdateMock({ batchId, sourceNode, updates });
    }
    return withTransaction(async (connection) => {
      const processed = [];
      const affectedZoneIds = new Set();

      for (const { itemId, deltaQuantity } of updates) {
        const [rows] = await connection.execute(
          `SELECT ii.item_id, ii.quantity, b.zone_id
           FROM inventory_items ii
           INNER JOIN branches b ON b.branch_id = ii.branch_id
           WHERE ii.item_id = ? FOR UPDATE`,
          [itemId]
        );

        if (!rows || rows.length === 0) {
          const err = new Error(`Inventory item ${itemId} not found.`);
          err.statusCode = 404;
          throw err;
        }

        const current = rows[0];
        const nextQuantity = current.quantity + deltaQuantity;
        if (nextQuantity < 0) {
          const err = new Error(`Insufficient stock for item ${itemId}.`);
          err.statusCode = 409;
          throw err;
        }

        await connection.execute(
          'UPDATE inventory_items SET quantity = ? WHERE item_id = ?',
          [nextQuantity, itemId]
        );

        await connection.execute(
          'INSERT INTO batch_updates (batch_id, item_id, delta_quantity, source_node) VALUES (?, ?, ?, ?)',
          [batchId, itemId, deltaQuantity, sourceNode]
        );

        affectedZoneIds.add(current.zone_id);
        processed.push({
          itemId,
          previousQuantity: current.quantity,
          newQuantity: nextQuantity,
          deltaQuantity
        });
      }

      return {
        batchId,
        sourceNode,
        processedCount: processed.length,
        affectedZoneIds: Array.from(affectedZoneIds),
        items: processed
      };
    });
  }
}

module.exports = InventoryModel;
