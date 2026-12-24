import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const items = pgTable("items", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  barcode: text("barcode").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  purchasePrice: doublePrecision("purchase_price").notNull().default(0),
  retailPrice: doublePrecision("retail_price").notNull().default(0),
  wholesalePrice: doublePrecision("wholesale_price").notNull().default(0),
  halfWholesalePrice: doublePrecision("half_wholesale_price").notNull().default(0),
  dozenPrice: doublePrecision("dozen_price").notNull().default(0),
  piecesPerDozen: integer("pieces_per_dozen").notNull().default(12),
  quickItem: boolean("quick_item").notNull().default(false),
  stock: doublePrecision("stock").notNull().default(0),
  minStock: doublePrecision("min_stock").notNull().default(0),
  unit: text("unit").notNull().default("قطعة"),
  expiryDate: text("expiry_date"),
  damaged: doublePrecision("damaged").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const parties = pgTable("parties", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  phone: text("phone").notNull().default(""),
  address: text("address").notNull().default(""),
  openingBalance: doublePrecision("opening_balance").notNull().default(0),
  creditLimit: doublePrecision("credit_limit").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  kind: text("kind").notNull().default("sale"),
  partyId: integer("party_id"),
  partyName: text("party_name").notNull().default("عميل نقدي"),
  priceTier: text("price_tier").notNull().default("retail"),
  paymentMethod: text("payment_method").notNull().default("cash"),
  status: text("status").notNull().default("posted"),
  subtotal: doublePrecision("subtotal").notNull().default(0),
  lineDiscounts: doublePrecision("line_discounts").notNull().default(0),
  additions: doublePrecision("additions").notNull().default(0),
  deductions: doublePrecision("deductions").notNull().default(0),
  grandTotal: doublePrecision("grand_total").notNull().default(0),
  paid: doublePrecision("paid").notNull().default(0),
  notes: text("notes").notNull().default(""),
  salesperson: text("salesperson").notNull().default("أحمد محمد"),
  cashAccount: text("cash_account").notNull().default("131-الصندوق"),
  warehouse: text("warehouse").notNull().default("المخزن الرئيسي"),
  invoiceDate: text("invoice_date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoiceLines = pgTable("invoice_lines", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull(),
  itemId: integer("item_id"),
  itemName: text("item_name").notNull(),
  barcode: text("barcode").notNull().default(""),
  qty: doublePrecision("qty").notNull().default(1),
  unit: text("unit").notNull().default("قطعة"),
  unitFactor: doublePrecision("unit_factor").notNull().default(1),
  unitPrice: doublePrecision("unit_price").notNull().default(0),
  discountPercent: doublePrecision("discount_percent").notNull().default(0),
  discountValue: doublePrecision("discount_value").notNull().default(0),
  net: doublePrecision("net").notNull().default(0),
  cost: doublePrecision("cost").notNull().default(0),
});

export const invoiceCharges = pgTable("invoice_charges", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull(),
  account: text("account").notNull(),
  addition: doublePrecision("addition").notNull().default(0),
  deduction: doublePrecision("deduction").notNull().default(0),
  additionPercent: doublePrecision("addition_percent").notNull().default(0),
  deductionPercent: doublePrecision("deduction_percent").notNull().default(0),
  notes: text("notes").notNull().default(""),
});

export const installmentContracts = pgTable("installment_contracts", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull().unique(),
  customerName: text("customer_name").notNull(),
  guarantorName: text("guarantor_name").notNull().default(""),
  guarantorNationalId: text("guarantor_national_id").notNull().default(""),
  guarantorPhone: text("guarantor_phone").notNull().default(""),
  downPayment: doublePrecision("down_payment").notNull().default(0),
  interestRate: doublePrecision("interest_rate").notNull().default(0),
  months: integer("months").notNull().default(1),
  firstDueDate: text("first_due_date").notNull(),
  total: doublePrecision("total").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const installments = pgTable("installments", {
  id: serial("id").primaryKey(),
  contractId: integer("contract_id").notNull(),
  number: integer("number").notNull(),
  dueDate: text("due_date").notNull(),
  amount: doublePrecision("amount").notNull(),
  paidAmount: doublePrecision("paid_amount").notNull().default(0),
  paidAt: text("paid_at"),
});

export const vouchers = pgTable("vouchers", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  type: text("type").notNull(),
  partyName: text("party_name").notNull().default(""),
  amount: doublePrecision("amount").notNull(),
  account: text("account").notNull().default("131-الصندوق"),
  notes: text("notes").notNull().default(""),
  voucherDate: text("voucher_date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull(),
  type: text("type").notNull(),
  qty: doublePrecision("qty").notNull(),
  reason: text("reason").notNull().default(""),
  movementDate: text("movement_date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const attachments = pgTable("attachments", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id").notNull(),
  name: text("name").notNull(),
  dataUrl: text("data_url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const deletedInvoices = pgTable("deleted_invoices", {
  id: serial("id").primaryKey(), invoiceId: integer("invoice_id").notNull(), number: text("number").notNull(),
  reason: text("reason").notNull(), payloadJson: text("payload_json").notNull(), deletedBy: text("deleted_by").notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }).notNull().defaultNow(),
});
export const activityLog = pgTable("activity_log", {
  id: serial("id").primaryKey(), action: text("action").notNull(), entity: text("entity").notNull(),
  reference: text("reference").notNull(), details: text("details").notNull().default(""), actor: text("actor").notNull().default("أحمد محمد"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
