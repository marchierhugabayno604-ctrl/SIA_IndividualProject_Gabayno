export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type ExpirationStatus = 'good' | 'near_expiration' | 'expired';
export type PurchaseRequestStatus = 'pending' | 'approved' | 'rejected' | 'fulfilled';
export type StockOutReason = 'usage' | 'waste' | 'expired';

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
  ingredient_id: number;
  ingredient_name: string | null;
  unit: string | null;
  supplier_name: string | null;
  received_by: string | null;
  quantity: number;
  expiration_date: string | null;
  batch_number: string | null;
  notes: string | null;
  created_at: string | null;
}

export interface StockOutRecord {
  id: number;
  ingredient_id: number;
  ingredient_name: string | null;
  unit: string | null;
  logged_by: string | null;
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
  supplier_name: string | null;
  approved_at: string | null;
  created_at: string | null;
  items: PurchaseRequestItem[];
}
