import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { PrayerPage } from './pages/PrayerPage.jsx';
import { QiblaPage } from './pages/QiblaPage.jsx';
import { QazaPage } from './pages/QazaPage.jsx';
import { MosquesPage } from './pages/MosquesPage.jsx';

const TABS = [
  { to: '/prayer', label: 'Namoz', icon: 'M12 2l1.5 3.5L17 6l-2.5 2 1 3.5L12 9.5 8.5 11.5l1-3.5L7 6l3.5-.5z M5 22V12h14v10' },
  { to: '/qibla',  label: 'Qibla', icon: 'M12 2a10 10 0 110 20 10 10 0 010-20zM12 7l3 8-3-2-3 2z' },
  { to: '/qaza',   label: 'Qazo',  icon: 'M4 21V11l4-2v12M10 21V7l4-2v16M16 21V14l4-2v9' },
  { to: '/mosques',label: 'Masjid',icon: 'M12 2c2 3 6 4 6 8v10H6V10c0-4 4-5 6-8zM10 22v-4a2 2 0 014 0v4' },
];

export function App() {
  return (
    <div className="app">
      <main className="content">
        <Routes>
          <Route path="/" element={<Navigate to="/prayer" replace />} />
          <Route path="/prayer" element={<PrayerPage />} />
          <Route path="/qibla" element={<QiblaPage />} />
          <Route path="/qaza" element={<QazaPage />} />
          <Route path="/mosques" element={<MosquesPage />} />
        </Routes>
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to}
            className={({ isActive }) => `tab ${isActive ? 'tab--active' : ''}`}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={t.icon} />
            </svg>
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
