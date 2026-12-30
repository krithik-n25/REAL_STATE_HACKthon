import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import TowerPage from './pages/TowerPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import BookingPage from './pages/BookingPage.jsx';
import MyPaymentsPage from './pages/MyPaymentsPage.jsx';
import EngineerPage from './pages/EngineerPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<TowerPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/book/:unitId" element={<BookingPage />} />
        <Route path="/my-payments" element={<MyPaymentsPage />} />
        <Route path="/engineer" element={<EngineerPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
