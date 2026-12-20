-- =============================================================
-- MULTI-BRANCH POLYCLINIC MANAGEMENT SYSTEM
-- MySQL 8.0.16+ (InnoDB, utf8mb4)
-- Version: 1.0
-- Notes:
--   * One doctor assignment per patient visit (enforced by UNIQUE visit_id).
--   * Pharmacy retail sales are independent of patient visits.
--   * Prescriptions are linked to consultations; dispensing is separate.
--   * Payments can be recorded before or after services.
--   * Inventory is branch-specific and batch/expiry aware.
--   * Run on a fresh database. Review currency, tax and local workflows
--     before production deployment.
-- =============================================================

CREATE DATABASE IF NOT EXISTS polyclinic_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE polyclinic_db;
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Drop in dependency-safe order for repeatable development imports.
DROP VIEW IF EXISTS v_branch_daily_revenue;
DROP VIEW IF EXISTS v_low_stock;
DROP VIEW IF EXISTS v_expiring_batches;
DROP VIEW IF EXISTS v_prescription_queue;
DROP VIEW IF EXISTS v_doctor_queue;
DROP VIEW IF EXISTS v_invoice_balances;
DROP VIEW IF EXISTS v_patient_visit_history;
DROP VIEW IF EXISTS v_pharmacy_sales_summary;

DROP PROCEDURE IF EXISTS sp_create_patient_visit;
DROP PROCEDURE IF EXISTS sp_record_payment;
DROP PROCEDURE IF EXISTS sp_post_pharmacy_sale;
DROP PROCEDURE IF EXISTS sp_dispense_prescription;
DROP PROCEDURE IF EXISTS sp_receive_purchase;

DROP TABLE IF EXISTS audit_logs, system_settings, expenses, expense_categories,
 payment_allocations, payments, invoice_items, invoices, dispensing_items,
 dispensings, pharmacy_sale_items, pharmacy_sales, prescription_items,
 prescriptions, consultation_diagnoses, diagnoses, consultations, vital_signs,
 doctor_assignments, patient_visits, doctor_schedules, doctors, patients,
 medicine_stock_movements, medicine_batches, branch_medicines, purchase_items,
 purchases, suppliers, medicines, medicine_categories, medicine_units,
 user_branch_roles, role_permissions, permissions, roles, users, branches,
 organizations;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. ORGANIZATION / BRANCHES
CREATE TABLE organizations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  legal_name VARCHAR(180) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(150) NULL,
  address VARCHAR(255) NULL,
  default_currency CHAR(3) NOT NULL DEFAULT 'USD',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE branches (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_code VARCHAR(20) NOT NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(150) NULL,
  address VARCHAR(255) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_branch_org_code (organization_id, branch_code),
  CONSTRAINT fk_branch_org FOREIGN KEY (organization_id) REFERENCES organizations(id)
) ENGINE=InnoDB;

-- 2. USERS / RBAC. User branch roles determine the branch context.
CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,SS
  username VARCHAR(80) NOT NULL UNIQUE,
  email VARCHAR(150) NULL UNIQUE,
  phone VARCHAR(30) NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE roles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_key VARCHAR(50) NOT NULL UNIQUE,
  role_name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE permissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  permission_key VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE user_branch_roles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_branch_role (user_id, branch_id, role_id),
  KEY idx_ubr_branch_role (branch_id, role_id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;

-- 3. PATIENTS / CLINICAL STAFF
CREATE TABLE patients (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  patient_number VARCHAR(30) NOT NULL,
  first_name VARCHAR(80) NOT NULL,
  middle_name VARCHAR(80) NULL,
  last_name VARCHAR(80) NULL,
  sex ENUM('male','female','other','unknown') NOT NULL DEFAULT 'unknown',
  date_of_birth DATE NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(150) NULL,
  address VARCHAR(255) NULL,
  blood_group VARCHAR(5) NULL,
  emergency_contact_name VARCHAR(150) NULL,
  emergency_contact_phone VARCHAR(30) NULL,
  notes TEXT NULL,
  registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_patient_org_number (organization_id, patient_number),
  KEY idx_patient_phone (phone),
  KEY idx_patient_name (last_name, first_name),
  FOREIGN KEY (organization_id) REFERENCES organizations(id)
) ENGINE=InnoDB;

CREATE TABLE doctors (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL UNIQUE,
  license_number VARCHAR(80) NULL UNIQUE,
  specialization VARCHAR(120) NULL,
  consultation_fee DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE doctor_schedules (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  doctor_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  weekday TINYINT UNSIGNED NOT NULL COMMENT '1=Monday ... 7=Sunday',
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  effective_from DATE NULL,
  effective_to DATE NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (weekday BETWEEN 1 AND 7),
  CHECK (end_time > start_time),
  KEY idx_schedule_branch_day (branch_id, weekday),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- 4. VISITS / ASSIGNMENTS / CLINICAL RECORDS
CREATE TABLE patient_visits (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  patient_id BIGINT UNSIGNED NOT NULL,
  visit_number VARCHAR(35) NOT NULL,
  visit_type ENUM('appointment','walk_in','follow_up','emergency') NOT NULL DEFAULT 'walk_in',
  visit_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  chief_complaint TEXT NULL,
  status ENUM('registered','waiting','in_consultation','awaiting_payment','awaiting_pharmacy','completed','cancelled') NOT NULL DEFAULT 'registered',
  created_by BIGINT UNSIGNED NOT NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_visit_branch_number (branch_id, visit_number),
  KEY idx_visit_queue (branch_id, status, visit_at),
  KEY idx_visit_patient (patient_id, visit_at),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE doctor_assignments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  visit_id BIGINT UNSIGNED NOT NULL UNIQUE,
  doctor_id BIGINT UNSIGNED NOT NULL,
  assigned_by BIGINT UNSIGNED NOT NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  assignment_status ENUM('assigned','accepted','in_progress','completed','cancelled') NOT NULL DEFAULT 'assigned',
  notes VARCHAR(255) NULL,
  FOREIGN KEY (visit_id) REFERENCES patient_visits(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id),
  FOREIGN KEY (assigned_by) REFERENCES users(id),
  KEY idx_assignment_doctor_status (doctor_id, assignment_status, assigned_at)
) ENGINE=InnoDB;

CREATE TABLE vital_signs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  visit_id BIGINT UNSIGNED NOT NULL,
  recorded_by BIGINT UNSIGNED NOT NULL,
  measured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  temperature_c DECIMAL(4,1) NULL,
  systolic_bp SMALLINT UNSIGNED NULL,
  diastolic_bp SMALLINT UNSIGNED NULL,
  pulse_bpm SMALLINT UNSIGNED NULL,
  respiratory_rate SMALLINT UNSIGNED NULL,
  oxygen_saturation DECIMAL(5,2) NULL,
  weight_kg DECIMAL(6,2) NULL,
  height_cm DECIMAL(6,2) NULL,
  notes VARCHAR(255) NULL,
  KEY idx_vitals_visit (visit_id, measured_at),
  FOREIGN KEY (visit_id) REFERENCES patient_visits(id),
  FOREIGN KEY (recorded_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE consultations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  visit_id BIGINT UNSIGNED NOT NULL UNIQUE,
  doctor_id BIGINT UNSIGNED NOT NULL,
  consultation_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  history_of_present_illness TEXT NULL,
  examination_notes TEXT NULL,
  assessment TEXT NULL,
  treatment_plan TEXT NULL,
  follow_up_date DATE NULL,
  status ENUM('draft','signed','amended') NOT NULL DEFAULT 'draft',
  signed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (visit_id) REFERENCES patient_visits(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id)
) ENGINE=InnoDB;

CREATE TABLE diagnoses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  diagnosis_code VARCHAR(30) NULL,
  diagnosis_name VARCHAR(180) NOT NULL,
  description TEXT NULL,
  UNIQUE KEY uq_diagnosis_code (diagnosis_code)
) ENGINE=InnoDB;

CREATE TABLE consultation_diagnoses (
  consultation_id BIGINT UNSIGNED NOT NULL,
  diagnosis_id BIGINT UNSIGNED NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  notes VARCHAR(255) NULL,
  PRIMARY KEY (consultation_id, diagnosis_id),
  FOREIGN KEY (consultation_id) REFERENCES consultations(id),
  FOREIGN KEY (diagnosis_id) REFERENCES diagnoses(id)
) ENGINE=InnoDB;

-- 5. MEDICINE CATALOG / SUPPLIERS / PURCHASING / STOCK
CREATE TABLE medicine_categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE medicine_units (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  unit_name VARCHAR(60) NOT NULL UNIQUE,
  abbreviation VARCHAR(15) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE medicines (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  medicine_code VARCHAR(50) NOT NULL UNIQUE,
  barcode VARCHAR(80) NULL UNIQUE,
  generic_name VARCHAR(160) NOT NULL,
  brand_name VARCHAR(160) NULL,
  strength VARCHAR(80) NULL,
  dosage_form VARCHAR(60) NULL,
  reorder_level DECIMAL(12,3) NOT NULL DEFAULT 0,
  default_sale_price DECIMAL(12,2) NOT NULL DEFAULT 0,
  is_prescription_required BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES medicine_categories(id),
  FOREIGN KEY (unit_id) REFERENCES medicine_units(id),
  KEY idx_medicine_generic (generic_name)
) ENGINE=InnoDB;

CREATE TABLE suppliers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  supplier_name VARCHAR(160) NOT NULL,
  contact_person VARCHAR(120) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(150) NULL,
  address VARCHAR(255) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id),
  KEY idx_supplier_name (supplier_name)
) ENGINE=InnoDB;

CREATE TABLE purchases (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  purchase_number VARCHAR(40) NOT NULL,
  supplier_invoice_number VARCHAR(80) NULL,
  purchase_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('draft','received','cancelled') NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_purchase_branch_number (branch_id, purchase_number),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE purchase_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  purchase_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  batch_number VARCHAR(80) NOT NULL,
  expiry_date DATE NULL,
  quantity DECIMAL(12,3) NOT NULL,
  unit_cost DECIMAL(12,2) NOT NULL,
  line_total DECIMAL(14,2) NOT NULL,
  KEY idx_purchase_item_medicine (medicine_id),
  FOREIGN KEY (purchase_id) REFERENCES purchases(id),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  CHECK (quantity > 0),
  CHECK (unit_cost >= 0)
) ENGINE=InnoDB;

CREATE TABLE medicine_batches (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  purchase_item_id BIGINT UNSIGNED NULL,
  batch_number VARCHAR(80) NOT NULL,
  expiry_date DATE NULL,
  quantity_received DECIMAL(12,3) NOT NULL DEFAULT 0,
  quantity_on_hand DECIMAL(12,3) NOT NULL DEFAULT 0,
  unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_batch_branch_medicine (branch_id, medicine_id, batch_number),
  KEY idx_batch_expiry (branch_id, expiry_date),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  FOREIGN KEY (purchase_item_id) REFERENCES purchase_items(id),
  CHECK (quantity_on_hand >= 0)
) ENGINE=InnoDB;

CREATE TABLE branch_medicines (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  quantity_on_hand DECIMAL(12,3) NOT NULL DEFAULT 0,
  reorder_level DECIMAL(12,3) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_branch_medicine (branch_id, medicine_id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  CHECK (quantity_on_hand >= 0)
) ENGINE=InnoDB;

CREATE TABLE medicine_stock_movements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NULL,
  movement_type ENUM('opening','purchase_in','sale_out','dispense_out','return_in','adjustment_in','adjustment_out','transfer_in','transfer_out') NOT NULL,
  reference_type VARCHAR(40) NULL,
  reference_id BIGINT UNSIGNED NULL,
  quantity_in DECIMAL(12,3) NOT NULL DEFAULT 0,
  quantity_out DECIMAL(12,3) NOT NULL DEFAULT 0,
  unit_cost DECIMAL(12,2) NULL,
  movement_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  performed_by BIGINT UNSIGNED NOT NULL,
  notes VARCHAR(255) NULL,
  KEY idx_stock_movement (branch_id, medicine_id, movement_at),
  KEY idx_stock_reference (reference_type, reference_id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  FOREIGN KEY (batch_id) REFERENCES medicine_batches(id),
  FOREIGN KEY (performed_by) REFERENCES users(id),
  CHECK (quantity_in >= 0 AND quantity_out >= 0),
  CHECK (NOT (quantity_in > 0 AND quantity_out > 0))
) ENGINE=InnoDB;

-- 6. PRESCRIPTIONS / DISPENSING
CREATE TABLE prescriptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  consultation_id BIGINT UNSIGNED NOT NULL,
  prescription_number VARCHAR(40) NOT NULL UNIQUE,
  prescribed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('draft','submitted','partially_dispensed','dispensed','cancelled') NOT NULL DEFAULT 'draft',
  instructions TEXT NULL,
  submitted_at DATETIME NULL,
  FOREIGN KEY (consultation_id) REFERENCES consultations(id),
  KEY idx_prescription_status (status, prescribed_at)
) ENGINE=InnoDB;

CREATE TABLE prescription_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  prescription_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  dose VARCHAR(100) NULL,
  route VARCHAR(60) NULL,
  frequency VARCHAR(100) NULL,
  duration VARCHAR(100) NULL,
  quantity_prescribed DECIMAL(12,3) NOT NULL,
  instructions VARCHAR(255) NULL,
  FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  CHECK (quantity_prescribed > 0)
) ENGINE=InnoDB;

CREATE TABLE dispensings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  prescription_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  dispensing_number VARCHAR(40) NOT NULL UNIQUE,
  dispensed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  dispensed_by BIGINT UNSIGNED NOT NULL,
  status ENUM('completed','partially_completed','cancelled') NOT NULL DEFAULT 'completed',
  notes VARCHAR(255) NULL,
  FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (dispensed_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE dispensing_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dispensing_id BIGINT UNSIGNED NOT NULL,
  prescription_item_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NOT NULL,
  quantity_dispensed DECIMAL(12,3) NOT NULL,
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (dispensing_id) REFERENCES dispensings(id),
  FOREIGN KEY (prescription_item_id) REFERENCES prescription_items(id),
  FOREIGN KEY (batch_id) REFERENCES medicine_batches(id),
  CHECK (quantity_dispensed > 0)
) ENGINE=InnoDB;

-- 7. WALK-IN / RETAIL PHARMACY SALES (not dependent on patient visit)
CREATE TABLE pharmacy_sales (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  sale_number VARCHAR(40) NOT NULL,
  patient_id BIGINT UNSIGNED NULL COMMENT 'NULL for unregistered walk-in customer',
  customer_name VARCHAR(150) NULL,
  customer_phone VARCHAR(30) NULL,
  sale_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('draft','completed','cancelled','refunded') NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  created_by BIGINT UNSIGNED NOT NULL,
  notes VARCHAR(255) NULL,
  UNIQUE KEY uq_sale_branch_number (branch_id, sale_number),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE pharmacy_sale_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sale_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  unit_price DECIMAL(12,2) NOT NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(14,2) NOT NULL,
  FOREIGN KEY (sale_id) REFERENCES pharmacy_sales(id),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  FOREIGN KEY (batch_id) REFERENCES medicine_batches(id),
  CHECK (quantity > 0)
) ENGINE=InnoDB;

-- 8. INVOICING / PAYMENTS. Invoices may be for visits, dispensing or retail sales.
CREATE TABLE invoices (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  patient_id BIGINT UNSIGNED NULL,
  visit_id BIGINT UNSIGNED NULL,
  invoice_number VARCHAR(40) NOT NULL,
  invoice_type ENUM('visit','prescription','pharmacy_sale','other') NOT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  due_date DATE NULL,
  status ENUM('draft','issued','partially_paid','paid','void','refunded') NOT NULL DEFAULT 'issued',
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_invoice_branch_number (branch_id, invoice_number),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (visit_id) REFERENCES patient_visits(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  KEY idx_invoice_patient_date (patient_id, issued_at),
  KEY idx_invoice_branch_status (branch_id, status, issued_at)
) ENGINE=InnoDB;

CREATE TABLE invoice_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id BIGINT UNSIGNED NOT NULL,
  item_type ENUM('consultation','medicine','procedure','registration','other') NOT NULL,
  description VARCHAR(255) NOT NULL,
  medicine_id BIGINT UNSIGNED NULL,
  quantity DECIMAL(12,3) NOT NULL DEFAULT 1,
  unit_price DECIMAL(12,2) NOT NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(14,2) NOT NULL,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  FOREIGN KEY (medicine_id) REFERENCES medicines(id),
  CHECK (quantity > 0)
) ENGINE=InnoDB;

-- Link pharmacy transactions to their financial invoices (one invoice per transaction).
ALTER TABLE pharmacy_sales
  ADD COLUMN invoice_id BIGINT UNSIGNED NULL UNIQUE AFTER total_amount,
  ADD CONSTRAINT fk_pharmacy_sale_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id);

ALTER TABLE dispensings
  ADD COLUMN invoice_id BIGINT UNSIGNED NULL UNIQUE AFTER status,
  ADD CONSTRAINT fk_dispensing_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id);

CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  receipt_number VARCHAR(40) NOT NULL,
  payment_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  amount DECIMAL(14,2) NOT NULL,
  payment_method ENUM('cash','card','mobile_money','bank_transfer','insurance','other') NOT NULL,
  transaction_reference VARCHAR(100) NULL,
  received_by BIGINT UNSIGNED NOT NULL,
  status ENUM('completed','reversed') NOT NULL DEFAULT 'completed',
  notes VARCHAR(255) NULL,
  UNIQUE KEY uq_payment_branch_receipt (branch_id, receipt_number),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (received_by) REFERENCES users(id),
  CHECK (amount > 0)
) ENGINE=InnoDB;

CREATE TABLE payment_allocations (
  payment_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  allocated_amount DECIMAL(14,2) NOT NULL,
  PRIMARY KEY (payment_id, invoice_id),
  FOREIGN KEY (payment_id) REFERENCES payments(id),
  FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  CHECK (allocated_amount > 0)
) ENGINE=InnoDB;

-- 9. EXPENSES / AUDIT / SETTINGS
CREATE TABLE expense_categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE expenses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  expense_number VARCHAR(40) NOT NULL,
  expense_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  payment_method ENUM('cash','card','mobile_money','bank_transfer','other') NOT NULL DEFAULT 'cash',
  recorded_by BIGINT UNSIGNED NOT NULL,
  status ENUM('posted','void') NOT NULL DEFAULT 'posted',
  UNIQUE KEY uq_expense_branch_number (branch_id, expense_number),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (category_id) REFERENCES expense_categories(id),
  FOREIGN KEY (recorded_by) REFERENCES users(id),
  CHECK (amount > 0)
) ENGINE=InnoDB;

CREATE TABLE system_settings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  setting_key VARCHAR(100) NOT NULL,
  setting_value TEXT NULL,
  UNIQUE KEY uq_setting_org_key (organization_id, setting_key),
  FOREIGN KEY (organization_id) REFERENCES organizations(id)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  table_name VARCHAR(80) NOT NULL,
  record_id BIGINT UNSIGNED NULL,
  old_values JSON NULL,
  new_values JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_table_record (table_name, record_id),
  KEY idx_audit_user_date (user_id, created_at),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- 10. REPORTING VIEWS
CREATE VIEW v_invoice_balances AS
SELECT i.id AS invoice_id, i.branch_id, i.invoice_number, i.invoice_type,
       i.patient_id, i.visit_id, i.issued_at, i.status,
       i.total_amount,
       COALESCE(SUM(CASE WHEN p.status='completed' THEN pa.allocated_amount ELSE 0 END),0) AS amount_paid,
       i.total_amount - COALESCE(SUM(CASE WHEN p.status='completed' THEN pa.allocated_amount ELSE 0 END),0) AS balance_due
FROM invoices i
LEFT JOIN payment_allocations pa ON pa.invoice_id=i.id
LEFT JOIN payments p ON p.id=pa.payment_id
GROUP BY i.id;

CREATE VIEW v_doctor_queue AS
SELECT pv.id AS visit_id, pv.branch_id, pv.visit_number, pv.visit_at, pv.status AS visit_status,
       p.id AS patient_id, p.patient_number,
       CONCAT_WS(' ',p.first_name,p.middle_name,p.last_name) AS patient_name,
       p.phone, d.id AS doctor_id, u.full_name AS doctor_name,
       da.assignment_status
FROM patient_visits pv
JOIN patients p ON p.id=pv.patient_id
JOIN doctor_assignments da ON da.visit_id=pv.id
JOIN doctors d ON d.id=da.doctor_id
JOIN users u ON u.id=d.user_id
WHERE pv.status IN ('registered','waiting','in_consultation','awaiting_payment');

CREATE VIEW v_prescription_queue AS
SELECT pr.id AS prescription_id, pr.prescription_number, pr.prescribed_at, pr.status,
       pv.branch_id, pv.visit_number, p.patient_number,
       CONCAT_WS(' ',p.first_name,p.middle_name,p.last_name) AS patient_name,
       u.full_name AS doctor_name, COUNT(pri.id) AS medicine_count
FROM prescriptions pr
JOIN consultations c ON c.id=pr.consultation_id
JOIN patient_visits pv ON pv.id=c.visit_id
JOIN patients p ON p.id=pv.patient_id
JOIN doctors d ON d.id=c.doctor_id
JOIN users u ON u.id=d.user_id
LEFT JOIN prescription_items pri ON pri.prescription_id=pr.id
WHERE pr.status IN ('submitted','partially_dispensed')
GROUP BY pr.id;

CREATE VIEW v_low_stock AS
SELECT bm.branch_id, b.name AS branch_name, m.id AS medicine_id,
       m.medicine_code, m.generic_name, m.brand_name,
       bm.quantity_on_hand,
       COALESCE(bm.reorder_level,m.reorder_level) AS reorder_level
FROM branch_medicines bm
JOIN branches b ON b.id=bm.branch_id
JOIN medicines m ON m.id=bm.medicine_id
WHERE bm.quantity_on_hand <= COALESCE(bm.reorder_level,m.reorder_level);

CREATE VIEW v_expiring_batches AS
SELECT mb.id AS batch_id, mb.branch_id, b.name AS branch_name,
       m.medicine_code, m.generic_name, mb.batch_number,
       mb.expiry_date, mb.quantity_on_hand
FROM medicine_batches mb
JOIN branches b ON b.id=mb.branch_id
JOIN medicines m ON m.id=mb.medicine_id
WHERE mb.quantity_on_hand > 0 AND mb.expiry_date IS NOT NULL
  AND mb.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 90 DAY);

CREATE VIEW v_patient_visit_history AS
SELECT pv.id AS visit_id, pv.branch_id, pv.visit_number, pv.visit_at,
       pv.visit_type, pv.status, p.id AS patient_id, p.patient_number,
       CONCAT_WS(' ',p.first_name,p.middle_name,p.last_name) AS patient_name,
       u.full_name AS doctor_name, c.assessment, c.treatment_plan
FROM patient_visits pv
JOIN patients p ON p.id=pv.patient_id
LEFT JOIN doctor_assignments da ON da.visit_id=pv.id
LEFT JOIN doctors d ON d.id=da.doctor_id
LEFT JOIN users u ON u.id=d.user_id
LEFT JOIN consultations c ON c.visit_id=pv.id;

CREATE VIEW v_pharmacy_sales_summary AS
SELECT s.id AS sale_id, s.branch_id, s.sale_number, s.sale_at,
       s.patient_id, COALESCE(CONCAT_WS(' ',p.first_name,p.middle_name,p.last_name),s.customer_name,'Walk-in customer') AS customer,
       s.status, s.total_amount, u.full_name AS cashier
FROM pharmacy_sales s
LEFT JOIN patients p ON p.id=s.patient_id
JOIN users u ON u.id=s.created_by;

CREATE VIEW v_branch_daily_revenue AS
SELECT branch_id, revenue_date,
       SUM(amount_received) AS amount_received,
       SUM(payment_count) AS payment_count
FROM (
  SELECT p.branch_id, DATE(p.payment_date) AS revenue_date,
         p.amount AS amount_received, 1 AS payment_count
  FROM payments p WHERE p.status='completed'
) x
GROUP BY branch_id, revenue_date;

-- 11. STORED PROCEDURES
DELIMITER $$

CREATE PROCEDURE sp_create_patient_visit(
  IN p_branch_id BIGINT UNSIGNED,
  IN p_patient_id BIGINT UNSIGNED,
  IN p_visit_number VARCHAR(35),
  IN p_visit_type VARCHAR(20),
  IN p_doctor_id BIGINT UNSIGNED,
  IN p_created_by BIGINT UNSIGNED,
  IN p_chief_complaint TEXT
)
BEGIN
  DECLARE v_visit_id BIGINT UNSIGNED;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  INSERT INTO patient_visits(branch_id,patient_id,visit_number,visit_type,chief_complaint,status,created_by)
  VALUES(p_branch_id,p_patient_id,p_visit_number,p_visit_type,p_chief_complaint,'waiting',p_created_by);
  SET v_visit_id=LAST_INSERT_ID();
  INSERT INTO doctor_assignments(visit_id,doctor_id,assigned_by,assignment_status)
  VALUES(v_visit_id,p_doctor_id,p_created_by,'assigned');
  COMMIT;
  SELECT v_visit_id AS visit_id;
END$$

CREATE PROCEDURE sp_record_payment(
  IN p_branch_id BIGINT UNSIGNED,
  IN p_receipt_number VARCHAR(40),
  IN p_invoice_id BIGINT UNSIGNED,
  IN p_amount DECIMAL(14,2),
  IN p_method VARCHAR(30),
  IN p_reference VARCHAR(100),
  IN p_received_by BIGINT UNSIGNED
)
BEGIN
  DECLARE v_invoice_branch BIGINT UNSIGNED;
  DECLARE v_total DECIMAL(14,2);
  DECLARE v_paid DECIMAL(14,2);
  DECLARE v_payment_id BIGINT UNSIGNED;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SELECT branch_id,total_amount INTO v_invoice_branch,v_total
    FROM invoices WHERE id=p_invoice_id AND status IN ('issued','partially_paid') FOR UPDATE;
  IF v_invoice_branch IS NULL OR v_invoice_branch <> p_branch_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Invoice not found or branch mismatch';
  END IF;
  SELECT COALESCE(SUM(pa.allocated_amount),0) INTO v_paid
    FROM payment_allocations pa JOIN payments p ON p.id=pa.payment_id
    WHERE pa.invoice_id=p_invoice_id AND p.status='completed';
  IF p_amount <= 0 OR p_amount > (v_total-v_paid) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Payment amount is invalid or exceeds invoice balance';
  END IF;
  INSERT INTO payments(branch_id,receipt_number,amount,payment_method,transaction_reference,received_by)
  VALUES(p_branch_id,p_receipt_number,p_amount,p_method,p_reference,p_received_by);
  SET v_payment_id=LAST_INSERT_ID();
  INSERT INTO payment_allocations(payment_id,invoice_id,allocated_amount)
  VALUES(v_payment_id,p_invoice_id,p_amount);
  SET v_paid=v_paid+p_amount;
  UPDATE invoices SET status=IF(v_paid>=v_total,'paid','partially_paid') WHERE id=p_invoice_id;
  COMMIT;
  SELECT v_payment_id AS payment_id, v_paid AS total_paid, (v_total-v_paid) AS balance_due;
END$$

CREATE PROCEDURE sp_receive_purchase(IN p_purchase_id BIGINT UNSIGNED)
BEGIN
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_branch BIGINT UNSIGNED;
  DECLARE v_status VARCHAR(20);
  DECLARE v_item_id BIGINT UNSIGNED;
  DECLARE v_med BIGINT UNSIGNED;
  DECLARE v_batch VARCHAR(80);
  DECLARE v_expiry DATE;
  DECLARE v_qty DECIMAL(12,3);
  DECLARE v_cost DECIMAL(12,2);
  DECLARE v_batch_id BIGINT UNSIGNED;
  DECLARE cur CURSOR FOR
    SELECT id,medicine_id,batch_number,expiry_date,quantity,unit_cost
    FROM purchase_items WHERE purchase_id=p_purchase_id;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done=1;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SELECT branch_id,status INTO v_branch,v_status FROM purchases WHERE id=p_purchase_id FOR UPDATE;
  IF v_status IS NULL OR v_status <> 'draft' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Purchase not found or already processed';
  END IF;
  OPEN cur;
  item_loop: LOOP
    FETCH cur INTO v_item_id,v_med,v_batch,v_expiry,v_qty,v_cost;
    IF v_done=1 THEN LEAVE item_loop; END IF;
    INSERT INTO medicine_batches(branch_id,medicine_id,purchase_item_id,batch_number,expiry_date,quantity_received,quantity_on_hand,unit_cost)
    VALUES(v_branch,v_med,v_item_id,v_batch,v_expiry,v_qty,v_qty,v_cost)
    ON DUPLICATE KEY UPDATE quantity_received=quantity_received+VALUES(quantity_received),
                            quantity_on_hand=quantity_on_hand+VALUES(quantity_on_hand),
                            unit_cost=VALUES(unit_cost);
    SELECT id INTO v_batch_id FROM medicine_batches
      WHERE branch_id=v_branch AND medicine_id=v_med AND batch_number=v_batch;
    INSERT INTO branch_medicines(branch_id,medicine_id,quantity_on_hand)
    VALUES(v_branch,v_med,v_qty)
    ON DUPLICATE KEY UPDATE quantity_on_hand=quantity_on_hand+VALUES(quantity_on_hand);
    INSERT INTO medicine_stock_movements(branch_id,medicine_id,batch_id,movement_type,reference_type,reference_id,quantity_in,unit_cost,performed_by)
    SELECT v_branch,v_med,v_batch_id,'purchase_in','purchase',p_purchase_id,v_qty,v_cost,created_by
    FROM purchases WHERE id=p_purchase_id;
  END LOOP;
  CLOSE cur;
  UPDATE purchases SET status='received' WHERE id=p_purchase_id;
  COMMIT;
  SELECT 'Purchase received and stock updated' AS result;
END$$

CREATE PROCEDURE sp_post_pharmacy_sale(IN p_sale_id BIGINT UNSIGNED)
BEGIN
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_branch BIGINT UNSIGNED;
  DECLARE v_status VARCHAR(20);
  DECLARE v_item BIGINT UNSIGNED;
  DECLARE v_med BIGINT UNSIGNED;
  DECLARE v_batch BIGINT UNSIGNED;
  DECLARE v_qty DECIMAL(12,3);
  DECLARE v_cost DECIMAL(12,2);
  DECLARE v_user BIGINT UNSIGNED;
  DECLARE v_onhand DECIMAL(12,3);
  DECLARE cur CURSOR FOR SELECT id,medicine_id,batch_id,quantity FROM pharmacy_sale_items WHERE sale_id=p_sale_id;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done=1;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SELECT branch_id,status,created_by INTO v_branch,v_status,v_user FROM pharmacy_sales WHERE id=p_sale_id FOR UPDATE;
  IF v_status IS NULL OR v_status <> 'draft' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Sale not found or already posted';
  END IF;
  OPEN cur;
  sale_loop: LOOP
    FETCH cur INTO v_item,v_med,v_batch,v_qty;
    IF v_done=1 THEN LEAVE sale_loop; END IF;
    SELECT quantity_on_hand,unit_cost INTO v_onhand,v_cost FROM medicine_batches
      WHERE id=v_batch AND branch_id=v_branch AND medicine_id=v_med AND (expiry_date IS NULL OR expiry_date>=CURDATE()) FOR UPDATE;
    IF v_onhand IS NULL OR v_onhand < v_qty THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Insufficient stock or invalid/expired batch';
    END IF;
    UPDATE medicine_batches SET quantity_on_hand=quantity_on_hand-v_qty WHERE id=v_batch;
    UPDATE branch_medicines SET quantity_on_hand=quantity_on_hand-v_qty WHERE branch_id=v_branch AND medicine_id=v_med;
    INSERT INTO medicine_stock_movements(branch_id,medicine_id,batch_id,movement_type,reference_type,reference_id,quantity_out,unit_cost,performed_by)
    VALUES(v_branch,v_med,v_batch,'sale_out','pharmacy_sale',p_sale_id,v_qty,v_cost,v_user);
  END LOOP;
  CLOSE cur;
  UPDATE pharmacy_sales SET status='completed' WHERE id=p_sale_id;
  COMMIT;
  SELECT 'Pharmacy sale posted and stock deducted' AS result;
END$$

CREATE PROCEDURE sp_dispense_prescription(IN p_prescription_id BIGINT UNSIGNED, IN p_dispensed_by BIGINT UNSIGNED)
BEGIN
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_branch BIGINT UNSIGNED;
  DECLARE v_status VARCHAR(30);
  DECLARE v_item BIGINT UNSIGNED;
  DECLARE v_med BIGINT UNSIGNED;
  DECLARE v_qty DECIMAL(12,3);
  DECLARE v_dispensing_id BIGINT UNSIGNED;
  DECLARE v_batch_id BIGINT UNSIGNED;
  DECLARE v_available DECIMAL(12,3);
  DECLARE v_user BIGINT UNSIGNED;
  DECLARE v_visit BIGINT UNSIGNED;
  DECLARE v_disp_no VARCHAR(40);
  DECLARE cur CURSOR FOR
    SELECT pi.id,pi.medicine_id,pi.quantity_prescribed
    FROM prescription_items pi WHERE pi.prescription_id=p_prescription_id;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done=1;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  -- This procedure selects earliest-expiry valid batch per item and dispenses
  -- the full prescribed quantity. For partial fills, implement a separate
  -- allocation workflow in the application. The caller must pass the
  -- authenticated pharmacy user's ID as p_dispensed_by.
  START TRANSACTION;
  SELECT pv.branch_id,pres.status,pv.id
    INTO v_branch,v_status,v_visit
    FROM prescriptions pres
    JOIN consultations c ON c.id=pres.consultation_id
    JOIN patient_visits pv ON pv.id=c.visit_id
    WHERE pres.id=p_prescription_id FOR UPDATE;
  IF v_status IS NULL OR v_status NOT IN ('submitted','partially_dispensed') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Prescription is not available for dispensing';
  END IF;
  SET v_user=p_dispensed_by;
  SET v_disp_no=CONCAT('DSP-',p_prescription_id,'-',DATE_FORMAT(NOW(),'%Y%m%d%H%i%s'));
  INSERT INTO dispensings(prescription_id,branch_id,dispensing_number,dispensed_by,status)
  VALUES(p_prescription_id,v_branch,v_disp_no,v_user,'completed');
  SET v_dispensing_id=LAST_INSERT_ID();
  OPEN cur;
  dispense_loop: LOOP
    FETCH cur INTO v_item,v_med,v_qty;
    IF v_done=1 THEN LEAVE dispense_loop; END IF;
    SET v_batch_id=NULL; SET v_available=0;
    SELECT id,quantity_on_hand INTO v_batch_id,v_available
      FROM medicine_batches
      WHERE branch_id=v_branch AND medicine_id=v_med AND quantity_on_hand>=v_qty
        AND (expiry_date IS NULL OR expiry_date>=CURDATE())
      ORDER BY expiry_date IS NULL, expiry_date, id LIMIT 1 FOR UPDATE;
    IF v_batch_id IS NULL OR v_available < v_qty THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Insufficient valid stock for prescription item';
    END IF;
    INSERT INTO dispensing_items(dispensing_id,prescription_item_id,batch_id,quantity_dispensed,unit_price,line_total)
    SELECT v_dispensing_id,v_item,v_batch_id,v_qty,m.default_sale_price,v_qty*m.default_sale_price
    FROM medicines m WHERE m.id=v_med;
    UPDATE medicine_batches SET quantity_on_hand=quantity_on_hand-v_qty WHERE id=v_batch_id;
    UPDATE branch_medicines SET quantity_on_hand=quantity_on_hand-v_qty WHERE branch_id=v_branch AND medicine_id=v_med;
    INSERT INTO medicine_stock_movements(branch_id,medicine_id,batch_id,movement_type,reference_type,reference_id,quantity_out,performed_by,notes)
    VALUES(v_branch,v_med,v_batch_id,'dispense_out','dispensing',v_dispensing_id,v_qty,v_user,'Prescription dispensing');
  END LOOP;
  CLOSE cur;
  UPDATE prescriptions SET status='dispensed' WHERE id=p_prescription_id;
  COMMIT;
  SELECT v_dispensing_id AS dispensing_id, v_disp_no AS dispensing_number;
END$$

DELIMITER ;

-- 12. SAMPLE DATA (development/demo only)
INSERT INTO organizations(name,legal_name,phone,email,address,default_currency)
VALUES ('Madal Polyclinic Group','Madal Polyclinic Group','+252610000000','info@example.test','Mogadishu, Somalia','USD');

INSERT INTO branches(organization_id,branch_code,name,phone,address) VALUES
(1,'MAIN','Main Branch','+252610000001','Hodan, Mogadishu'),
(1,'NORTH','North Branch','+252610000002','Karaan, Mogadishu');

-- Demo passwords are intentionally non-production placeholders.
-- Replace password_hash with Laravel Hash::make() output before login.
INSERT INTO users(full_name,username,email,phone,password_hash) VALUES
('System Administrator','admin','admin@example.test','+252610000010','$2y$12$REPLACE_WITH_REAL_LARAVEL_HASH'),
('Reception User','reception','reception@example.test','+252610000011','$2y$12$REPLACE_WITH_REAL_LARAVEL_HASH'),
('Dr Amina Hassan','dr.amina','amina@example.test','+252610000012','$2y$12$REPLACE_WITH_REAL_LARAVEL_HASH'),
('Pharmacy User','pharmacy','pharmacy@example.test','+252610000013','$2y$12$REPLACE_WITH_REAL_LARAVEL_HASH'),
('Cashier User','cashier','cashier@example.test','+252610000014','$2y$12$REPLACE_WITH_REAL_LARAVEL_HASH');

INSERT INTO roles(role_key,role_name,description) VALUES
('super_admin','Super Administrator','Organization-wide administration'),
('branch_admin','Branch Administrator','Manage assigned branch'),
('receptionist','Receptionist','Patient registration and visit queue'),
('doctor','Doctor','Consultations and prescriptions'),
('pharmacist','Pharmacist','Stock, dispensing and pharmacy sales'),
('cashier','Cashier','Invoices and payments');

INSERT INTO permissions(permission_key,description) VALUES
('patients.view','View patient records'),('patients.create','Register patients'),
('visits.create','Create patient visits'),('visits.assign_doctor','Assign doctor'),
('consultations.manage','Manage consultations'),('prescriptions.create','Create prescriptions'),
('pharmacy.dispense','Dispense prescriptions'),('pharmacy.sell','Create retail pharmacy sales'),
('inventory.manage','Manage medicine inventory'),('purchases.manage','Manage supplier purchases'),
('billing.manage','Manage invoices and payments'),('reports.view','View reports'),
('users.manage','Manage users and roles'),('branches.manage','Manage branches');

-- Example role permissions. Production should seed the complete permission matrix.
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.role_key='super_admin';
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p
WHERE r.role_key='receptionist' AND p.permission_key IN ('patients.view','patients.create','visits.create','visits.assign_doctor');
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p
WHERE r.role_key='doctor' AND p.permission_key IN ('patients.view','consultations.manage','prescriptions.create');
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p
WHERE r.role_key='pharmacist' AND p.permission_key IN ('pharmacy.dispense','pharmacy.sell','inventory.manage','purchases.manage');
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p
WHERE r.role_key='cashier' AND p.permission_key IN ('billing.manage','reports.view');

INSERT INTO user_branch_roles(user_id,branch_id,role_id,is_default) VALUES
(1,1,1,1),(2,1,3,1),(3,1,4,1),(4,1,5,1),(5,1,6,1),
(1,2,1,0);
INSERT INTO doctors(user_id,license_number,specialization,consultation_fee) VALUES
(3,'LIC-DEMO-001','General Practitioner',10.00);

INSERT INTO patients(organization_id,patient_number,first_name,middle_name,last_name,sex,date_of_birth,phone,address,blood_group)
VALUES
(1,'PAT-000001','Ahmed','Ali','Hassan','male','1998-04-12','+252611111111','Hodan, Mogadishu','O+'),
(1,'PAT-000002','Amina',NULL,'Mohamed','female','2001-09-21','+252612222222','Wadajir, Mogadishu','A+');

INSERT INTO medicine_categories(category_name) VALUES ('Analgesics'),('Antibiotics'),('Gastrointestinal');
INSERT INTO medicine_units(unit_name,abbreviation) VALUES ('Tablet','tab'),('Bottle','btl'),('Capsule','cap');
INSERT INTO medicines(category_id,unit_id,medicine_code,generic_name,brand_name,strength,dosage_form,reorder_level,default_sale_price,is_prescription_required) VALUES
(1,1,'MED-0001','Paracetamol','Panadol','500 mg','Tablet',50,0.10,FALSE),
(2,3,'MED-0002','Amoxicillin','Amoxil','500 mg','Capsule',30,0.25,TRUE),
(3,2,'MED-0003','Omeprazole','Omez','20 mg','Capsule',20,0.30,TRUE);

INSERT INTO suppliers(organization_id,supplier_name,contact_person,phone,address)
VALUES (1,'SomMed Supplies','Hassan','+252613333333','Mogadishu, Somalia');

INSERT INTO branch_medicines(branch_id,medicine_id,quantity_on_hand,reorder_level) VALUES
(1,1,200,50),(1,2,100,30),(1,3,80,20),
(2,1,40,50),(2,2,25,30),(2,3,15,20);
INSERT INTO medicine_batches(branch_id,medicine_id,batch_number,expiry_date,quantity_received,quantity_on_hand,unit_cost) VALUES
(1,1,'PCM-MAIN-001','2027-12-31',200,200,0.04),
(1,2,'AMX-MAIN-001','2027-08-31',100,100,0.12),
(1,3,'OMP-MAIN-001','2027-10-31',80,80,0.15),
(2,1,'PCM-NORTH-001','2027-12-31',40,40,0.04),
(2,2,'AMX-NORTH-001','2027-08-31',25,25,0.12),
(2,3,'OMP-NORTH-001','2027-10-31',15,15,0.15);

INSERT INTO patient_visits(branch_id,patient_id,visit_number,visit_type,visit_at,chief_complaint,status,created_by)
VALUES (1,1,'VIS-20261220-0001','walk_in',NOW(),'Headache and fever','waiting',2);
INSERT INTO doctor_assignments(visit_id,doctor_id,assigned_by,assignment_status)
VALUES (1,1,2,'assigned');
INSERT INTO vital_signs(visit_id,recorded_by,temperature_c,systolic_bp,diastolic_bp,pulse_bpm,weight_kg)
VALUES (1,2,38.2,120,80,88,68.5);
INSERT INTO consultations(visit_id,doctor_id,history_of_present_illness,examination_notes,assessment,treatment_plan,status,signed_at)
VALUES (1,1,'Fever and headache since yesterday','Alert; no acute distress','Acute febrile illness','Hydration; review if symptoms persist','signed',NOW());
INSERT INTO diagnoses(diagnosis_code,diagnosis_name,description)
VALUES ('R50.9','Fever, unspecified','Sample diagnosis code for demonstration');
INSERT INTO consultation_diagnoses(consultation_id,diagnosis_id,is_primary)
VALUES (1,1,1);
INSERT INTO prescriptions(consultation_id,prescription_number,status,submitted_at,instructions)
VALUES (1,'RX-20261220-0001','submitted',NOW(),'Take medicines as directed by the doctor.');
INSERT INTO prescription_items(prescription_id,medicine_id,dose,route,frequency,duration,quantity_prescribed,instructions) VALUES
(1,1,'500 mg','Oral','Every 8 hours','3 days',9,'Take after food if stomach irritation occurs');

INSERT INTO invoices(branch_id,patient_id,visit_id,invoice_number,invoice_type,status,currency,subtotal,total_amount,created_by)
VALUES (1,1,1,'INV-20261220-0001','visit','issued','USD',10.00,10.00,5);
INSERT INTO invoice_items(invoice_id,item_type,description,quantity,unit_price,line_total)
VALUES (1,'consultation','Doctor consultation fee',1,10.00,10.00);

INSERT INTO expense_categories(category_name) VALUES ('Rent'),('Utilities'),('Office Supplies'),('Staff Welfare');
INSERT INTO system_settings(organization_id,setting_key,setting_value) VALUES
(1,'timezone','Africa/Mogadishu'),
(1,'date_format','Y-m-d'),
(1,'default_currency','USD'),
(1,'inventory_costing_method','FIFO');

-- Initial stock movements for the demo opening balances.
INSERT INTO medicine_stock_movements(branch_id,medicine_id,batch_id,movement_type,quantity_in,performed_by,notes)
SELECT branch_id,medicine_id,id,'opening',quantity_on_hand,1,'Demo opening stock' FROM medicine_batches;

-- =============================================================
-- END OF BASE SCHEMA
-- =============================================================
