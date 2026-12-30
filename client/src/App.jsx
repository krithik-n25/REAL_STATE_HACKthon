import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SeniorModeProvider } from './context/SeniorModeContext.jsx';
import TowerPage from './pages/TowerPage.jsx';
import RolePickerPage from './pages/RolePickerPage.jsx';
import RoleLoginPage from './pages/RoleLoginPage.jsx';
import BookingPage from './pages/BookingPage.jsx';
import MyPaymentsPage from './pages/MyPaymentsPage.jsx';
import EngineerPage from './pages/EngineerPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import AddBuildingPage from './pages/AddBuildingPage.jsx';
import CompanyPage from './pages/CompanyPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

// Route roles follow CONTRACT 8.1 + 8.6 (role-card login).
export default function App() {
  return (
    <AuthProvider>
      <SeniorModeProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<TowerPage />} />
            <Route path="/company" element={<CompanyPage />} />
            <Route path="/login" element={<RolePickerPage />} />
            <Route path="/login/:roleSlug" element={<RoleLoginPage />} />
            <Route path="/book/:unitId" element={<ProtectedRoute roles={['buyer']}><BookingPage /></ProtectedRoute>} />
            <Route path="/my-payments" element={<ProtectedRoute roles={['buyer']}><MyPaymentsPage /></ProtectedRoute>} />
            <Route path="/engineer" element={<ProtectedRoute roles={['site_engineer']}><EngineerPage /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminPage /></ProtectedRoute>} />
            <Route path="/admin/add-building" element={<ProtectedRoute roles={['admin']}><AddBuildingPage /></ProtectedRoute>} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </SeniorModeProvider>
    </AuthProvider>
  );
}
