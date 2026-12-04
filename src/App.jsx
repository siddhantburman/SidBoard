import {useEffect} from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';
import DashboardPage from './pages/DashboardPage.jsx';
import WhiteboardWorkspace from './pages/WhiteboardWorkspace.jsx';
import {getThemePreference} from './utils/boardStorage.js';

export default function App() {
  useEffect(() => {
    const theme = getThemePreference();
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/board/:boardId" element={<WhiteboardWorkspace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
