import { Routes, Route } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.jsx';
import LoginPage from './auth/LoginPage.jsx';
import Layout from './components/Layout.jsx';
import Dashboard from './features/dashboard/Dashboard.jsx';
import Transactions from './features/transactions/Transactions.jsx';
import Accounts from './features/accounts/Accounts.jsx';
import Bills from './features/bills/Bills.jsx';
import Loans from './features/loans/Loans.jsx';
import Categories from './features/categories/Categories.jsx';
import Import from './features/import/Import.jsx';
import Recurring from './features/recurring/Recurring.jsx';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="splash">Loading…</div>;
  }
  if (!user) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="bills" element={<Bills />} />
        <Route path="recurring" element={<Recurring />} />
        <Route path="loans" element={<Loans />} />
        <Route path="import" element={<Import />} />
        <Route path="categories" element={<Categories />} />
      </Route>
    </Routes>
  );
}
