import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type {
  Ingredient,
  IngredientBatch,
  PurchaseRequest,
  StockInRecord,
  StockOutRecord,
  Supplier,
} from './types';

const BASE = '/pizza';

// ---- Query Keys ----
export const pizzaKeys = {
  ingredients:        ['pizza', 'ingredients'] as const,
  ingredientsLow:     ['pizza', 'ingredients', 'low-stock'] as const,
  ingredientsExpiry:  ['pizza', 'ingredients', 'expiration'] as const,
  suppliers:          ['pizza', 'suppliers'] as const,
  stockIn:            (p?: object) => ['pizza', 'stock-in', p] as const,
  stockOut:           (p?: object) => ['pizza', 'stock-out', p] as const,
  purchaseRequests:   (p?: object) => ['pizza', 'purchase-requests', p] as const,
  reports:            (type: string, p?: object) => ['pizza', 'reports', type, p] as const,
};

// ---- Ingredients ----
export function useIngredients(params?: { search?: string; category?: string }) {
  return useQuery({
    queryKey: [...pizzaKeys.ingredients, params],
    queryFn: async () => {
      const { data } = await api.get<{ data: Ingredient[] }>(`${BASE}/ingredients`, { params });
      return data.data;
    },
  });
}

export function useLowStockIngredients() {
  return useQuery({
    queryKey: pizzaKeys.ingredientsLow,
    queryFn: async () => {
      const { data } = await api.get<{ data: Ingredient[] }>(`${BASE}/ingredients/low-stock`);
      return data.data;
    },
  });
}

export function useExpirationStatus() {
  return useQuery({
    queryKey: pizzaKeys.ingredientsExpiry,
    queryFn: async () => {
      const { data } = await api.get<{ data: IngredientBatch[] }>(`${BASE}/ingredients/expiration`);
      return data.data;
    },
  });
}

export function useCreateIngredient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<Ingredient>) => {
      const { data } = await api.post<{ data: Ingredient }>(`${BASE}/ingredients`, payload);
      return data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.ingredients }),
  });
}

export function useUpdateIngredient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }: Partial<Ingredient> & { id: number }) => {
      const { data } = await api.put<{ data: Ingredient }>(`${BASE}/ingredients/${id}`, payload);
      return data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.ingredients }),
  });
}

export function useDeleteIngredient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`${BASE}/ingredients/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.ingredients }),
  });
}

// ---- Suppliers ----
export function useSuppliers(params?: { search?: string }) {
  return useQuery({
    queryKey: [...pizzaKeys.suppliers, params],
    queryFn: async () => {
      const { data } = await api.get<{ data: Supplier[] }>(`${BASE}/suppliers`, { params });
      return data.data;
    },
  });
}

export function useCreateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<Supplier>) => {
      const { data } = await api.post<{ data: Supplier }>(`${BASE}/suppliers`, payload);
      return data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.suppliers }),
  });
}

export function useUpdateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }: Partial<Supplier> & { id: number }) => {
      const { data } = await api.put<{ data: Supplier }>(`${BASE}/suppliers/${id}`, payload);
      return data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.suppliers }),
  });
}

export function useDeleteSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => api.delete(`${BASE}/suppliers/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.suppliers }),
  });
}

// ---- Stock In ----
export function useStockInRecords(params?: object) {
  return useQuery({
    queryKey: pizzaKeys.stockIn(params),
    queryFn: async () => {
      const { data } = await api.get(`${BASE}/stock-in`, { params });
      return data as { data: StockInRecord[]; meta: any };
    },
  });
}

export function useRecordStockIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      ingredient_id: number;
      supplier_id?: number;
      quantity: number;
      expiration_date?: string;
      batch_number?: string;
      notes?: string;
    }) => {
      const { data } = await api.post(`${BASE}/stock-in`, payload);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pizzaKeys.ingredients });
      qc.invalidateQueries({ queryKey: pizzaKeys.stockIn() });
      qc.invalidateQueries({ queryKey: pizzaKeys.ingredientsLow });
    },
  });
}

// ---- Stock Out ----
export function useStockOutRecords(params?: object) {
  return useQuery({
    queryKey: pizzaKeys.stockOut(params),
    queryFn: async () => {
      const { data } = await api.get(`${BASE}/stock-out`, { params });
      return data as { data: StockOutRecord[]; meta: any };
    },
  });
}

export function useRecordStockOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      ingredient_id: number;
      quantity: number;
      reason: string;
      notes?: string;
    }) => {
      const { data } = await api.post(`${BASE}/stock-out`, payload);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: pizzaKeys.ingredients });
      qc.invalidateQueries({ queryKey: pizzaKeys.stockOut() });
      qc.invalidateQueries({ queryKey: pizzaKeys.ingredientsLow });
    },
  });
}

// ---- Purchase Requests ----
export function usePurchaseRequests(params?: object) {
  return useQuery({
    queryKey: pizzaKeys.purchaseRequests(params),
    queryFn: async () => {
      const { data } = await api.get(`${BASE}/purchase-requests`, { params });
      return data as { data: PurchaseRequest[]; meta: any };
    },
  });
}

export function useCreatePurchaseRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      supplier_id?: number;
      notes?: string;
      items: { ingredient_id: number; quantity_requested: number; notes?: string }[];
    }) => {
      const { data } = await api.post<{ data: PurchaseRequest }>(`${BASE}/purchase-requests`, payload);
      return data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.purchaseRequests() }),
  });
}

export function useApprovePurchaseRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.post(`${BASE}/purchase-requests/${id}/approve`);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.purchaseRequests() }),
  });
}

export function useRejectPurchaseRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.post(`${BASE}/purchase-requests/${id}/reject`);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: pizzaKeys.purchaseRequests() }),
  });
}

// ---- Reports ----
export function useReport(type: string, params?: object) {
  return useQuery({
    queryKey: pizzaKeys.reports(type, params),
    queryFn: async () => {
      const { data } = await api.get(`${BASE}/reports/${type}`, { params });
      return data as { data: any[] };
    },
    enabled: !!type,
  });
}
