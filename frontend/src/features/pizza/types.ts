export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type ExpirationStatus = 'good' | 'near_expiration' | 'expired';
export type PurchaseRequestStatus = 'pending' | 'approved' | 'rejected' | 'fulfilled';
export type StockOutReason = 'usage' | 'waste' | 'expired';

export interface HrEmployee {
  id: number;
  firstname: string;
  lastname: string;
  full_name: string;
  designation: string | null;
  official_email: string | null;
  contact_no: string | null;
  branch_id: string | null;
  employment_status: string | null;
  is_active: boolean;
}

export interface HrEmployeesResponse {
  status: string;
  count: number;
  synced_at?: string;
  data: HrEmployee[];
}

export interface Supplier {
  id: number;
  name: string;
  contact_person: string | null;
  contact_number: string | null;
  email: string | null;
  address: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface Ingredient {
  id: number;
  name: string;
  category: string | null;
  unit: string;
  current_stock: number;
  minimum_stock: number;
  is_active: boolean;
  supplier_id: number | null;
  supplier_name: string | null;
  stock_status: StockStatus;
  stock_status_label: string;
  is_low_stock: boolean;
  created_at?: string;
}

export interface IngredientBatch {
  id: number;
  ingredient_id: number;
  ingredient_name: string | null;
  unit: string | null;
  quantity: number;
  remaining_quantity: number;
  expiration_date: string | null;
  batch_number: string | null;
  expiration_status: ExpirationStatus;
  expiration_status_label: string;
}

export interface StockInRecord {
  id: number;
  ingredient_id?: number;
  ingredient_name: string | null;
  unit: string | null;
  supplier_name: string | null;
  received_by: string | null;
  hr_employee_id?: number | null;
  staff_on_duty?: string | null;
  quantity: number;
  expiration_date: string | null;
  batch_number: string | null;
  notes?: string | null;
  created_at: string | null;
}

export interface StockOutRecord {
  id: number;
  ingredient_id?: number;
  ingredient_name: string | null;
  unit: string | null;
  logged_by: string | null;
  hr_employee_id?: number | null;
  staff_on_duty?: string | null;
  quantity: number;
  reason: StockOutReason;
  notes: string | null;
  created_at: string | null;
}

export interface PurchaseRequestItem {
  id: number;
  ingredient_id: number;
  ingredient_name: string | null;
  unit: string | null;
  quantity_requested: number;
  notes: string | null;
}

export interface PurchaseRequest {
  id: number;
  request_number: string;
  status: PurchaseRequestStatus;
  notes: string | null;
  requested_by: string | null;
  approved_by: string | null;
  supplier_id: number | null;
  supplier_name: string | null;
  approved_at: string | null;
  created_at: string | null;
  items: PurchaseRequestItem[];
}

export interface DailySaleLog {
  id: number;
  sale_date: string;
  cash_sales: number;
  ewallet_sales: number;
  total_sales: number;
  transaction_count: number;
  pizzas_sold: number;
  recorded_by: string | null;
  hr_employee_id?: number | null;
  staff_on_duty?: string | null;
  notes: string | null;
  created_at: string | null;
}

export interface DailySalesSummary {
  today_total: number;
  today_cash: number;
  today_ewallet: number;
  today_transactions: number;
  today_pizzas: number;
  week_total: number;
  month_total: number;
}

export interface PizzaDashboardData {
  total_ingredients: number;
  low_stock_count: number;
  out_of_stock_count: number;
  near_expiration_count: number;
  expired_count: number;
  pending_pr_count: number;
  approved_pr_count: number;
  today_sales_total: number;
  today_cash_sales: number;
  today_ewallet_sales: number;
  today_transactions: number;
  today_pizzas_sold: number;
  week_sales_total: number;
  stock_out_summary: {
    usage_count: number;
    waste_count: number;
    expired_count: number;
  };
  recent_stock_ins: StockInRecord[];
  recent_stock_outs: StockOutRecord[];
}
