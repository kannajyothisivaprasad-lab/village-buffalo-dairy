-- ============================================================================
-- Smart Village Buffalo Milk Dairy Management System
-- Normalized Relational MySQL Schema (Compatible with MySQL 5.7+ and 8.0+)
-- Database: village_buffalo_dairy
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `village_buffalo_dairy`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `village_buffalo_dairy`;

-- ----------------------------------------------------------------------------
-- 1. dairies: Core village dairy collection centre details & receipt settings
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `dairies` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_name` VARCHAR(160) NOT NULL,
  `registration_code` VARCHAR(64) NULL,
  `village` VARCHAR(120) NOT NULL,
  `district` VARCHAR(120) NOT NULL,
  `state` VARCHAR(120) NOT NULL,
  `address` VARCHAR(300) NULL,
  `contact_number` VARCHAR(20) NOT NULL,
  `email` VARCHAR(160) NULL,
  `logo_url` VARCHAR(300) NOT NULL DEFAULT '/images/dairy-logo.jpg',
  `receipt_prefix` VARCHAR(20) NOT NULL DEFAULT 'RCP',
  `receipt_footer` VARCHAR(255) NOT NULL DEFAULT 'Thank you for supplying pure buffalo milk.',
  `default_receipt_format` ENUM('80MM', 'A5') NOT NULL DEFAULT '80MM',
  `show_snf_on_receipt` TINYINT(1) NOT NULL DEFAULT 1,
  `show_cnf_on_receipt` TINYINT(1) NOT NULL DEFAULT 1,
  `financial_year_start` DATE NULL,
  `financial_year_end` DATE NULL,
  `currency_symbol` VARCHAR(8) NOT NULL DEFAULT '₹',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_dairies_registration_code` (`registration_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. users: Only authorized Milk Manager account(s)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `full_name` VARCHAR(150) NOT NULL,
  `mobile_number` VARCHAR(20) NOT NULL,
  `username` VARCHAR(80) NOT NULL,
  `email` VARCHAR(160) NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('MILK_MANAGER') NOT NULL DEFAULT 'MILK_MANAGER',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_mobile` (`mobile_number`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_single_manager` (`role`),
  KEY `idx_users_dairy` (`dairy_id`),
  CONSTRAINT `fk_users_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. farmers: Buffalo milk suppliers managed by the Milk Manager (no logins)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `farmers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `farmer_code` VARCHAR(40) NOT NULL,
  `first_name` VARCHAR(80) NOT NULL,
  `last_name` VARCHAR(80) NOT NULL,
  `mobile_number` VARCHAR(20) NOT NULL,
  `village` VARCHAR(120) NOT NULL,
  `address` VARCHAR(300) NULL,
  `milk_type` ENUM('BUFFALO') NOT NULL DEFAULT 'BUFFALO',
  `shift_availability` ENUM('MORNING', 'EVENING', 'BOTH') NOT NULL DEFAULT 'BOTH',
  `aadhaar_number` VARCHAR(20) NULL,
  `bank_account_number` VARCHAR(40) NULL,
  `ifsc_code` VARCHAR(20) NULL,
  `bank_name` VARCHAR(120) NULL,
  `email` VARCHAR(160) NULL,
  `opening_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_farmers_dairy_code` (`dairy_id`, `farmer_code`),
  KEY `idx_farmers_dairy_active` (`dairy_id`, `is_deleted`, `is_active`),
  KEY `idx_farmers_lookup` (`dairy_id`, `village`, `mobile_number`),
  KEY `idx_farmers_name` (`dairy_id`, `first_name`, `last_name`),
  CONSTRAINT `fk_farmers_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. rate_charts: Historical & active buffalo milk rate configurations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `rate_charts` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `chart_name` VARCHAR(140) NOT NULL,
  `milk_type` ENUM('BUFFALO') NOT NULL DEFAULT 'BUFFALO',
  `calculation_method` ENUM('RATE_FAT_QTY_DIV_10', 'PER_LITRE_STEP') NOT NULL DEFAULT 'RATE_FAT_QTY_DIV_10',
  `base_rate` DECIMAL(10,2) NOT NULL DEFAULT 90.00,
  `min_fat` DECIMAL(4,2) NOT NULL DEFAULT 5.00,
  `max_fat` DECIMAL(4,2) NOT NULL DEFAULT 12.00,
  `standard_snf` DECIMAL(4,2) NOT NULL DEFAULT 9.00,
  `snf_bonus_per_step` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `snf_penalty_per_step` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `high_fat_bonus` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `high_fat_threshold` DECIMAL(4,2) NOT NULL DEFAULT 8.00,
  `low_fat_penalty` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `low_fat_threshold` DECIMAL(4,2) NOT NULL DEFAULT 5.50,
  `effective_date` DATE NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `notes` VARCHAR(255) NULL,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_rate_charts_dairy_active` (`dairy_id`, `is_active`, `effective_date`),
  CONSTRAINT `fk_rate_charts_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rate_charts_user` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. rate_chart_steps: FAT & optional SNF step rules per rate chart
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `rate_chart_steps` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `rate_chart_id` BIGINT UNSIGNED NOT NULL,
  `fat_from` DECIMAL(4,2) NOT NULL,
  `fat_to` DECIMAL(4,2) NOT NULL,
  `snf_from` DECIMAL(4,2) NULL,
  `snf_to` DECIMAL(4,2) NULL,
  `rate_value` DECIMAL(10,2) NOT NULL,
  `bonus_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `penalty_amount` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_rate_steps_chart_fat` (`rate_chart_id`, `fat_from`, `fat_to`),
  CONSTRAINT `fk_rate_steps_chart` FOREIGN KEY (`rate_chart_id`) REFERENCES `rate_charts`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. milk_collections: Daily morning/evening buffalo milk collections
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `milk_collections` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `farmer_id` BIGINT UNSIGNED NOT NULL,
  `rate_chart_id` BIGINT UNSIGNED NULL,
  `collection_date` DATE NOT NULL,
  `shift` ENUM('MORNING', 'EVENING') NOT NULL,
  `milk_type` ENUM('BUFFALO') NOT NULL DEFAULT 'BUFFALO',
  `quantity_litres` DECIMAL(10,2) NOT NULL,
  `fat` DECIMAL(5,2) NOT NULL,
  `snf` DECIMAL(5,2) NULL,
  `cnf` DECIMAL(5,2) NULL,
  `rate` DECIMAL(10,2) NOT NULL,
  `calculation_method` ENUM('RATE_FAT_QTY_DIV_10', 'PER_LITRE_STEP') NOT NULL DEFAULT 'RATE_FAT_QTY_DIV_10',
  `total_amount` DECIMAL(12,2) NOT NULL,
  `is_corrected` TINYINT(1) NOT NULL DEFAULT 0,
  `correction_reason` VARCHAR(255) NULL,
  `notes` VARCHAR(255) NULL,
  `recorded_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_collection_farmer_date_shift` (`dairy_id`, `farmer_id`, `collection_date`, `shift`),
  KEY `idx_collections_dairy_date_shift` (`dairy_id`, `collection_date`, `shift`),
  KEY `idx_collections_farmer_date` (`farmer_id`, `collection_date`),
  CONSTRAINT `fk_collections_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_collections_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_collections_rate_chart` FOREIGN KEY (`rate_chart_id`) REFERENCES `rate_charts`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_collections_user` FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. bills: Daily, 10-Day, and Monthly farmer settlement bills
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `bills` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `farmer_id` BIGINT UNSIGNED NOT NULL,
  `bill_number` VARCHAR(60) NOT NULL,
  `billing_period` ENUM('DAILY', 'TEN_DAY', 'MONTHLY') NOT NULL,
  `period_start` DATE NOT NULL,
  `period_end` DATE NOT NULL,
  `total_milk_litres` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `milk_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `product_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `other_charges` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `previous_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payments_received` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `remaining_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('GENERATED', 'PARTIAL', 'PAID') NOT NULL DEFAULT 'GENERATED',
  `notes` VARCHAR(255) NULL,
  `generated_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bills_dairy_number` (`dairy_id`, `bill_number`),
  KEY `idx_bills_dairy_period` (`dairy_id`, `billing_period`, `period_start`, `period_end`),
  KEY `idx_bills_farmer_period` (`farmer_id`, `period_start`, `period_end`),
  CONSTRAINT `fk_bills_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bills_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_bills_user` FOREIGN KEY (`generated_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. payments: Farmer payout records (Cash, UPI, Bank Transfer)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `payments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `farmer_id` BIGINT UNSIGNED NOT NULL,
  `bill_id` BIGINT UNSIGNED NULL,
  `payment_number` VARCHAR(60) NOT NULL,
  `payment_date` DATE NOT NULL,
  `payment_method` ENUM('CASH', 'UPI', 'BANK_TRANSFER') NOT NULL,
  `payment_type` ENUM('FULL', 'PARTIAL', 'ADVANCE') NOT NULL DEFAULT 'PARTIAL',
  `amount` DECIMAL(12,2) NOT NULL,
  `other_charges` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `previous_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `remaining_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `transaction_reference` VARCHAR(120) NULL,
  `notes` VARCHAR(255) NULL,
  `recorded_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_payments_dairy_number` (`dairy_id`, `payment_number`),
  KEY `idx_payments_dairy_date` (`dairy_id`, `payment_date`),
  KEY `idx_payments_farmer_date` (`farmer_id`, `payment_date`),
  CONSTRAINT `fk_payments_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_payments_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_payments_bill` FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_payments_user` FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. receipts: Daily morning/evening receipts, 10-day combined, & payment slips
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `receipts` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `farmer_id` BIGINT UNSIGNED NOT NULL,
  `collection_id` BIGINT UNSIGNED NULL,
  `receipt_number` VARCHAR(60) NOT NULL,
  `receipt_type` ENUM('DAILY', 'TEN_DAY', 'PAYMENT') NOT NULL DEFAULT 'DAILY',
  `layout_format` ENUM('80MM', 'A5') NOT NULL DEFAULT '80MM',
  `receipt_date` DATE NOT NULL,
  `period_start` DATE NULL,
  `period_end` DATE NULL,
  `shift` ENUM('MORNING', 'EVENING', 'COMBINED') NOT NULL DEFAULT 'MORNING',
  `quantity_litres` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `fat` DECIMAL(5,2) NULL,
  `snf` DECIMAL(5,2) NULL,
  `cnf` DECIMAL(5,2) NULL,
  `rate` DECIMAL(10,2) NULL,
  `total_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `previous_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payments_received` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `remaining_balance` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `reprint_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `last_printed_at` DATETIME NULL,
  `snapshot_json` JSON NULL,
  `issued_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_receipts_dairy_number` (`dairy_id`, `receipt_number`),
  KEY `idx_receipts_dairy_type_date` (`dairy_id`, `receipt_type`, `receipt_date`),
  KEY `idx_receipts_farmer_date` (`farmer_id`, `receipt_date`),
  KEY `idx_receipts_collection` (`collection_id`),
  CONSTRAINT `fk_receipts_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_receipts_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `farmers`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_receipts_collection` FOREIGN KEY (`collection_id`) REFERENCES `milk_collections`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_receipts_user` FOREIGN KEY (`issued_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. products: Cattle feed, mineral mixtures & dairy product inventory
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `products` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `product_code` VARCHAR(40) NOT NULL,
  `product_name` VARCHAR(140) NOT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'Cattle Feed',
  `unit` VARCHAR(30) NOT NULL DEFAULT 'bag',
  `purchase_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `selling_price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `stock_quantity` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `low_stock_threshold` DECIMAL(10,2) NOT NULL DEFAULT 5.00,
  `description` VARCHAR(255) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_dairy_code` (`dairy_id`, `product_code`),
  KEY `idx_products_dairy_stock` (`dairy_id`, `is_active`, `stock_quantity`),
  CONSTRAINT `fk_products_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. product_sales: Product & cattle feed sales to farmers / walk-ins
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `product_sales` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `farmer_id` BIGINT UNSIGNED NULL,
  `customer_name` VARCHAR(140) NULL,
  `sale_date` DATE NOT NULL,
  `quantity` DECIMAL(10,2) NOT NULL,
  `unit_price` DECIMAL(10,2) NOT NULL,
  `total_amount` DECIMAL(12,2) NOT NULL,
  `paid_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payment_status` ENUM('PAID', 'PENDING', 'PARTIAL', 'CREDIT') NOT NULL DEFAULT 'PAID',
  `notes` VARCHAR(255) NULL,
  `recorded_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_product_sales_dairy_date` (`dairy_id`, `sale_date`),
  KEY `idx_product_sales_farmer_date` (`farmer_id`, `sale_date`),
  CONSTRAINT `fk_product_sales_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_product_sales_product` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_product_sales_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `farmers`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_product_sales_user` FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. audit_logs: Immutable audit trail of Milk Manager actions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dairy_id` BIGINT UNSIGNED NULL,
  `user_id` BIGINT UNSIGNED NULL,
  `action` VARCHAR(80) NOT NULL,
  `entity_type` VARCHAR(60) NOT NULL,
  `entity_id` BIGINT UNSIGNED NULL,
  `summary` VARCHAR(255) NOT NULL,
  `details_json` JSON NULL,
  `ip_address` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_dairy_created` (`dairy_id`, `created_at`),
  KEY `idx_audit_action` (`action`, `entity_type`),
  CONSTRAINT `fk_audit_dairy` FOREIGN KEY (`dairy_id`) REFERENCES `dairies`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
