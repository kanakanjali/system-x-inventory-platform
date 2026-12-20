CREATE DATABASE IF NOT EXISTS system_x;
USE system_x;

CREATE TABLE IF NOT EXISTS zones (
    zone_id INTEGER PRIMARY KEY AUTO_INCREMENT,
    zone_code VARCHAR(32) NOT NULL UNIQUE,
    zone_name VARCHAR(120) NOT NULL,
    region VARCHAR(80) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS branches (
    branch_id INTEGER PRIMARY KEY AUTO_INCREMENT,
    zone_id INTEGER NOT NULL,
    branch_code VARCHAR(32) NOT NULL UNIQUE,
    branch_name VARCHAR(150) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_branches_zone
        FOREIGN KEY (zone_id) REFERENCES zones(zone_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS inventory_items (
    item_id INTEGER PRIMARY KEY AUTO_INCREMENT,
    branch_id INTEGER NOT NULL,
    sku VARCHAR(64) NOT NULL,
    item_name VARCHAR(150) NOT NULL,
    category VARCHAR(80) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    reorder_level INTEGER NOT NULL DEFAULT 10,
    unit_cost DECIMAL(10, 2) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_inventory_branch
        FOREIGN KEY (branch_id) REFERENCES branches(branch_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT uq_branch_sku UNIQUE (branch_id, sku)
);

CREATE TABLE IF NOT EXISTS batch_updates (
    batch_log_id INTEGER PRIMARY KEY AUTO_INCREMENT,
    batch_id VARCHAR(64) NOT NULL,
    item_id INTEGER NOT NULL,
    delta_quantity INTEGER NOT NULL,
    source_node VARCHAR(64) NOT NULL,
    processed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_batch_item
        FOREIGN KEY (item_id) REFERENCES inventory_items(item_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
);

CREATE INDEX idx_branches_zone_active ON branches (zone_id, is_active);
CREATE INDEX idx_inventory_branch_sku ON inventory_items (branch_id, sku);
CREATE INDEX idx_batch_updates_batch_id ON batch_updates (batch_id);
