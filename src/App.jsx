import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { TriangleAlert } from 'lucide-react';
import { useApp } from './context/AppContext.jsx';
import AppRoutes from './routes/AppRoutes.jsx';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const id = hash.slice(1);
      const scrollToTarget = () => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return true;
        }
        return false;
      };
      if (!scrollToTarget()) {
        const timer = setTimeout(scrollToTarget, 80);
        return () => clearTimeout(timer);
      }
      return undefined;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    return undefined;
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const { ready, notice } = useApp();
  if (!ready) return <div className="loading-screen">Loading HireHub…</div>;
  return (
    <div className="app-root">
      <ScrollManager />
      {notice && <div className="storage-alert"><TriangleAlert size={17} />{notice}</div>}
      <AppRoutes />
    </div>
  );
}
