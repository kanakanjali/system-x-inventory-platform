USE system_x;

INSERT INTO zones (zone_code, zone_name, region, is_active) VALUES
  ('ZONE-A', 'North Logistics Zone', 'North', TRUE),
  ('ZONE-B', 'Central Fulfillment Zone', 'Central', TRUE),
  ('ZONE-C', 'South Distribution Zone', 'South', TRUE);

INSERT INTO branches (zone_id, branch_code, branch_name, is_active) VALUES
  (1, 'BR-N01', 'North Hub Alpha', TRUE),
  (1, 'BR-N02', 'North Hub Beta', TRUE),
  (2, 'BR-C01', 'Central Core Hub', TRUE),
  (2, 'BR-C02', 'Central Annex', TRUE),
  (3, 'BR-S01', 'South Port Depot', TRUE),
  (3, 'BR-S02', 'South Express Node', TRUE);

INSERT INTO inventory_items (branch_id, sku, item_name, category, quantity, reorder_level, unit_cost) VALUES
  (1, 'SX-101', 'Thermal Scanner Unit', 'Hardware', 140, 25, 129.99),
  (1, 'SX-102', 'RFID Tag Pack (100x)', 'Supplies', 420, 50, 24.50),
  (2, 'SX-101', 'Thermal Scanner Unit', 'Hardware', 95, 25, 129.99),
  (3, 'SX-201', 'Edge Gateway Router', 'Networking', 64, 15, 249.00),
  (4, 'SX-202', 'Smart Shelf Sensor', 'IoT', 310, 40, 45.00),
  (5, 'SX-301', 'Cold-Chain Probe', 'Sensors', 185, 30, 79.50),
  (6, 'SX-302', 'Pallet Barcode Printer', 'Hardware', 52, 10, 315.00);
