import { useEffect } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { PrayerPage } from './pages/PrayerPage.jsx';
import { QiblaPage } from './pages/QiblaPage.jsx';
import { QazaPage } from './pages/QazaPage.jsx';
import { MosquesPage } from './pages/MosquesPage.jsx';

const TABS = [
  { to: '/prayer',  label: 'Namoz',  icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2' },
  { to: '/qibla',   label: 'Qibla',  icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM15.5 8.5l-2 5-5 2 2-5z' },
  { to: '/qaza',    label: 'Qazo',   icon: 'M5 20V12M10 20V7M15 20v-5M20 20V4' },
  { to: '/mosques', label: 'Masjid', icon: 'M12 3c1.8 2 4.5 3 4.5 6v1h-9V9c0-3 2.7-4 4.5-6zM5 21V12h14v9M10.5 21v-3.5a1.5 1.5 0 013 0V21M3 21h18' },
];

export function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="app">
      <main className="content">
        <Routes>
          <Route path="/" element={<Navigate to="/prayer" replace />} />
          <Route path="/prayer" element={<PrayerPage />} />
          <Route path="/qibla" element={<QiblaPage />} />
          <Route path="/qaza" element={<QazaPage />} />
          <Route path="/mosques" element={<MosquesPage />} />
          <Route path="*" element={<Navigate to="/prayer" replace />} />
        </Routes>
      </main>
      <nav className="tabbar" aria-label="Bo'limlar">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to}
            className={({ isActive }) => `tab ${isActive ? 'tab--active' : ''}`}>
            <span className="tab__icon">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none"
                stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={t.icon} />
              </svg>
            </span>
            <span className="tab__label">{t.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
