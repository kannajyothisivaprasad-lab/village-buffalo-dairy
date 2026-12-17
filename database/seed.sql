-- ============================================================================
-- Smart Village Buffalo Milk Dairy Management System - Standalone SQL Seed
-- Note: For production use, leave database empty after schema.sql and register
-- your Milk Manager via the UI. For quick evaluation/demo, run this script
-- or run `npm run seed` in /backend.
-- Demo Login -> Username: ramesh.patel | Password: DairyManager@2026
-- ============================================================================

USE `village_buffalo_dairy`;

INSERT INTO `dairies` (
  `id`, `dairy_name`, `registration_code`, `village`, `district`, `state`,
  `address`, `contact_number`, `email`, `logo_url`, `receipt_prefix`,
  `receipt_footer`, `default_receipt_format`, `show_snf_on_receipt`,
  `show_cnf_on_receipt`, `financial_year_start`, `financial_year_end`, `currency_symbol`
) VALUES (
  1,
  'Gramin Murrah Buffalo Dairy Centre',
  'GMBDC-GJ-2026',
  'Kheda',
  'Anand',
  'Gujarat',
  'Near Gram Panchayat Bhavan, Main Dairy Road, Kheda',
  '9876543210',
  'manager@graminbuffalodairy.in',
  '/images/dairy-logo.jpg',
  'GMB',
  'Pure Village Buffalo Milk • Fair Digital FAT Testing',
  '80MM',
  1,
  1,
  '2026-04-01',
  '2027-03-31',
  '₹'
) ON DUPLICATE KEY UPDATE `dairy_name` = VALUES(`dairy_name`);

-- Password hash below corresponds to: DairyManager@2026
INSERT INTO `users` (
  `id`, `dairy_id`, `full_name`, `mobile_number`, `username`, `email`,
  `password_hash`, `role`, `is_active`
) VALUES (
  1,
  1,
  'Rameshbhai Patel',
  '9876543210',
  'ramesh.patel',
  'ramesh.patel@graminbuffalodairy.in',
  '$2a$12$Mr8WJYkACA28BcuD4zbC4OUPOH5DEoWBDUAogv8Kl38211MfdcsHW',
  'MILK_MANAGER',
  1
) ON DUPLICATE KEY UPDATE `full_name` = VALUES(`full_name`);

INSERT INTO `rate_charts` (
  `id`, `dairy_id`, `chart_name`, `milk_type`, `calculation_method`, `base_rate`,
  `min_fat`, `max_fat`, `standard_snf`, `effective_date`, `is_active`, `notes`, `created_by`
) VALUES (
  1, 1, 'Standard Buffalo FAT Formula', 'BUFFALO', 'RATE_FAT_QTY_DIV_10', 90.00,
  5.00, 11.00, 9.00, CURDATE(), 1, 'Amount = Rate x FAT x Quantity / 10', 1
) ON DUPLICATE KEY UPDATE `base_rate` = VALUES(`base_rate`);

INSERT INTO `rate_chart_steps` (`rate_chart_id`, `fat_from`, `fat_to`, `snf_from`, `snf_to`, `rate_value`) VALUES
(1, 5.00, 5.99, 8.20, 9.50, 86.00),
(1, 6.00, 6.99, 8.50, 9.80, 88.00),
(1, 7.00, 7.99, 8.50, 10.00, 90.00),
(1, 8.00, 8.99, 8.80, 10.20, 92.00),
(1, 9.00, 11.50, 9.00, 10.50, 94.00);

INSERT INTO `farmers` (
  `dairy_id`, `farmer_code`, `first_name`, `last_name`, `mobile_number`, `village`,
  `address`, `milk_type`, `shift_availability`, `opening_balance`
) VALUES
(1, 'FRM-101', 'Mahesh', 'Chaudhary', '9825011101', 'Kheda', 'Plot 12, East Faliya', 'BUFFALO', 'BOTH', 450.00),
(1, 'FRM-102', 'Suresh', 'Parmar', '9825011102', 'Kheda', 'Near Hanuman Mandir', 'BUFFALO', 'BOTH', 0.00),
(1, 'FRM-103', 'Savita', 'Solanki', '9825011103', 'Vansol', 'Main Road, Vansol', 'BUFFALO', 'BOTH', 220.00);

INSERT INTO `products` (
  `dairy_id`, `product_code`, `product_name`, `category`, `unit`,
  `purchase_price`, `selling_price`, `stock_quantity`, `low_stock_threshold`, `description`
) VALUES
(1, 'FEED-501', 'Amuldan Bypass Buffalo Feed (50 kg)', 'Cattle Feed', 'bag', 1120.00, 1250.00, 28.00, 6.00, 'High-protein balanced cattle feed'),
(1, 'MIN-202', 'Chelated Mineral Mixture (5 kg)', 'Supplements', 'pack', 420.00, 520.00, 14.00, 5.00, 'Improves buffalo milk FAT'),
(1, 'CA-303', 'Liquid Calcium Gold Tonic (1 L)', 'Supplements', 'bottle', 190.00, 245.00, 4.00, 5.00, 'Supports daily milk yield');
