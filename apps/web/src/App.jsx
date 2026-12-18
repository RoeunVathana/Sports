import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext.jsx';
import { Layout } from './components/Layout.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { StadiumPage } from './pages/StadiumPage.jsx';
import { SchedulePage } from './pages/SchedulePage.jsx';
import { ShopPage, CartPage, OrdersPage } from './pages/ShopPage.jsx';
import { CommunityPage } from './pages/CommunityPage.jsx';
import { TournamentPage } from './pages/TournamentPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { LoginPage, RegisterPage, SsoCallbackPage } from './pages/AuthPages.jsx';
import { AdminPage } from './pages/AdminPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/stadium" element={<StadiumPage />} />
            <Route path="/schedule" element={<SchedulePage />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/tournament" element={<TournamentPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/sso-callback" element={<SsoCallbackPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/:tab" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </AppProvider>
    </BrowserRouter>
  );
}
