export type PriceTier = "retail" | "wholesale" | "halfWholesale";
export type PaymentMethod = "cash" | "credit" | "installment" | "transfer" | "wallet" | "card" | "bank" | "check";
export type InvoiceStatus = "draft" | "held" | "posted";
export type ModuleId =
  | "sales"
  | "purchases"
  | "pos"
  | "items"
  | "parties"
  | "installments"
  | "vouchers"
  | "reports"
  | "barcode"
  | "support"
  | "activation"
  | "settings"
  | "shortages";

export interface Item {
  id: number;
  code: string;
  barcode: string;
  name: string;
  category: string;
  purchasePrice: number;
  retailPrice: number;
  wholesalePrice: number;
  halfWholesalePrice: number;
  dozenPrice: number;
  piecesPerDozen: number;
  quickItem: boolean;
  stock: number;
  minStock: number;
  unit: string;
  expiryDate: string | null;
  damaged: number;
}

export interface Party {
  id: number;
  code: string;
  name: string;
  type: "customer" | "supplier";
  phone: string;
  address: string;
  openingBalance: number;
  creditLimit: number;
}

export interface InvoiceLine {
  id?: number;
  itemId: number | null;
  itemName: string;
  barcode: string;
  qty: number;
  unit: string;
  unitFactor: number;
  unitPrice: number;
  discountPercent: number;
  discountValue: number;
  net: number;
  cost: number;
}

export interface InvoiceCharge {
  id?: number;
  account: string;
  addition: number;
  deduction: number;
  additionPercent: number;
  deductionPercent: number;
  notes: string;
}

export interface Invoice {
  id: number;
  number: string;
  kind: "sale" | "purchase" | "sale_return";
  partyId: number | null;
  partyName: string;
  priceTier: PriceTier;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  subtotal: number;
  lineDiscounts: number;
  additions: number;
  deductions: number;
  grandTotal: number;
  paid: number;
  notes: string;
  salesperson: string;
  cashAccount: string;
  warehouse: string;
  invoiceDate: string;
  createdAt: string;
  lines: InvoiceLine[];
  charges: InvoiceCharge[];
}

export interface InstallmentContract {
  id: number;
  invoiceId: number;
  customerName: string;
  guarantorName: string;
  guarantorNationalId: string;
  guarantorPhone: string;
  downPayment: number;
  interestRate: number;
  months: number;
  firstDueDate: string;
  total: number;
  invoiceNumber?: string;
  installments: Installment[];
}

export interface Installment {
  id: number;
  contractId: number;
  number: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  paidAt: string | null;
}

export interface Voucher {
  id: number;
  number: string;
  type: "receipt" | "payment" | "expense";
  partyName: string;
  amount: number;
  account: string;
  notes: string;
  voucherDate: string;
}

export interface StockMovement {
  id: number;
  itemId: number;
  type: "stocktake" | "damaged" | "sale" | "purchase";
  qty: number;
  reason: string;
  movementDate: string;
}

export interface Attachment {
  id: number;
  invoiceId: number;
  name: string;
  dataUrl: string;
}

export interface InstallmentPlanInput {
  downPayment: number;
  interestRate: number;
  months: number;
  firstDueDate: string;
  guarantorName: string;
  guarantorNationalId: string;
  guarantorPhone: string;
}

export interface InvoicePayload {
  id?: number;
  number: string;
  kind: "sale" | "purchase" | "sale_return";
  partyId: number | null;
  partyName: string;
  priceTier: PriceTier;
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  subtotal: number;
  lineDiscounts: number;
  additions: number;
  deductions: number;
  grandTotal: number;
  paid: number;
  notes: string;
  salesperson: string;
  cashAccount: string;
  warehouse: string;
  invoiceDate: string;
  lines: InvoiceLine[];
  charges: InvoiceCharge[];
  plan?: InstallmentPlanInput;
  attachments?: { name: string; dataUrl: string }[];
}

export interface ActivityEntry { id: number; action: string; entity: string; reference: string; details: string; actor: string; createdAt: string }
export interface DeletedInvoiceEntry { id: number; invoiceId: number; number: string; reason: string; payloadJson: string; deletedBy: string; deletedAt: string }

export interface AppState {
  items: Item[];
  parties: Party[];
  invoices: Invoice[];
  contracts: InstallmentContract[];
  vouchers: Voucher[];
  movements: StockMovement[];
  attachments: Attachment[];
  settings: Record<string, string>;
  activities: ActivityEntry[];
  deletions: DeletedInvoiceEntry[];
}
