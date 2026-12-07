import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { DownloadProvider } from './context/DownloadContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { DownloadProgressBar } from './components/DownloadProgressBar';
import { HomePage } from './pages/HomePage';
import { SoftwareDetailPage } from './pages/SoftwareDetailPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { FoldersPage } from './pages/FoldersPage';
import { apiRequest } from './api/client';

function AppShell() {
  const [categories, setCategories] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  const refreshCategories = useCallback(async () => {
    try {
      const data = await apiRequest('/categories');
      setCategories(data.categories || []);
    } catch {
      // Categories will retry on next load
    }
  }, []);

  useEffect(() => {
    refreshCategories();
  }, [refreshCategories]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Header
        categories={categories}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <div style={{ flex: 1 }}>
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                categories={categories}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                refreshCategories={refreshCategories}
              />
            }
          />
          <Route path="/software/:slug" element={<SoftwareDetailPage />} />
          <Route path="/folders" element={<FoldersPage />} />
          <Route path="/folders/:slug" element={<FoldersPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route
            path="/admin"
            element={<AdminDashboardPage refreshPublicCategories={refreshCategories} />}
          />
        </Routes>
      </div>

      <Footer />
      <DownloadProgressBar />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DownloadProvider>
          <AppShell />
        </DownloadProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
