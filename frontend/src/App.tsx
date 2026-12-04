import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProviders } from '@/app/providers';
import { ProtectedRoute } from '@/app/ProtectedRoute';
import { RoleRoute } from '@/app/RoleRoute';
import { AppLayout } from '@/app/layout/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { PizzaDashboardPage } from '@/features/pizza/PizzaDashboardPage';
import { DailySalesPage } from '@/features/pizza/DailySalesPage';
import { IngredientsPage } from '@/features/pizza/IngredientsPage';
import { StockInPage } from '@/features/pizza/StockInPage';
import { StockOutPage } from '@/features/pizza/StockOutPage';
import { PurchaseRequestsPage } from '@/features/pizza/PurchaseRequestsPage';
import { SuppliersPage } from '@/features/pizza/SuppliersPage';
import { ReportsPage } from '@/features/pizza/ReportsPage';
import { UsersPage } from '@/features/users/UsersPage';
import { ProductsPage } from '@/features/products/ProductsPage';
import { PosPage } from '@/features/sales/PosPage';
import { SalesPage } from '@/features/sales/SalesPage';
import { SaleDetailPage } from '@/features/sales/SaleDetailPage';
import { CustomersPage } from '@/features/customers/CustomersPage';
import { CustomerDetailPage } from '@/features/customers/CustomerDetailPage';
import { LostCustomersPage } from '@/features/crm/LostCustomersPage';
import { KpiDashboardPage } from '@/features/kpi/KpiDashboardPage';
import { EmployeeKpiPage } from '@/features/kpi/EmployeeKpiPage';

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route index element={<Navigate to="/pizza" replace />} />
              {/* Pizza Sales & Inventory */}
              <Route path="/pizza" element={<PizzaDashboardPage />} />
              <Route path="/pizza/daily-sales" element={<DailySalesPage />} />
              <Route path="/pizza/ingredients" element={<IngredientsPage />} />
              <Route path="/pizza/stock-in" element={<StockInPage />} />
              <Route path="/pizza/stock-out" element={<StockOutPage />} />
              <Route path="/pizza/purchase-requests" element={<PurchaseRequestsPage />} />
              <Route element={<RoleRoute role="admin" />}>
                <Route path="/pizza/suppliers" element={<SuppliersPage />} />
                <Route path="/pizza/reports" element={<ReportsPage />} />
                <Route path="/admin/users" element={<UsersPage />} />
              </Route>
              <Route path="/pos" element={<PosPage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/sales" element={<SalesPage />} />
              <Route path="/sales/:id" element={<SaleDetailPage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/customers/:id" element={<CustomerDetailPage />} />
              <Route path="/kpi" element={<KpiDashboardPage />} />
              <Route path="/kpi/:id" element={<EmployeeKpiPage />} />
              <Route element={<RoleRoute role="admin" />}>
                <Route path="/crm/lost" element={<LostCustomersPage />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProviders>
  );
}
