import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { hapticImpact, hapticNotify } from '../lib/telegram.js';
import { sfx } from '../lib/sound.js';
import { Icon, StarMark } from '../components/Icons.jsx';

const FIELDS = [
  { key: 'bomdod', label: 'Bomdod' },
  { key: 'peshin', label: 'Peshin' },
  { key: 'asr',    label: 'Asr' },
  { key: 'shom',   label: 'Shom' },
  { key: 'xufton', label: 'Xufton' },
  { key: 'vitr',   label: 'Vitr' },
];

const PRAYER_LABEL = Object.fromEntries(FIELDS.map((f) => [f.key, f.label]));

function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

function monthLabel(monthIso) {
  const [y, m] = monthIso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat('uz-UZ', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

function shiftMonth(monthIso, delta) {
  const [y, m] = monthIso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function buildMonthGrid(monthIso) {
  const [y, m] = monthIso.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  // Monday = 1 ... Sunday = 7. We want grid starting Monday.
  const firstDow = (first.getUTCDay() + 6) % 7; // 0=Mon ... 6=Sun
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= last.getUTCDate(); d++) {
    cells.push(`${monthIso}-${String(d).padStart(2, '0')}`);
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function QazaPage() {
  const [stat, setStat] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('counter');
  const [editSetup, setEditSetup] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  async function reload() {
    try { setStat(await api.qazaMe()); }
    catch (e) { setError(e.message); }
  }
  useEffect(() => { reload(); }, []);

  async function doReset() {
    try {
      const s = await api.qazaReset();
      setStat(s);
      setConfirmReset(false);
      hapticNotify('success'); sfx.success();
    } catch (e) { setError(e.message); sfx.error(); }
  }

  if (error && !stat) {
    return (
      <div className="page">
        <div className="alert">{error}</div>
        <button className="btn" onClick={() => { setError(null); reload(); }}>Qayta urinish</button>
      </div>
    );
  }
  if (!stat) {
    return (
      <div className="page">
        <div className="skeleton skeleton--big" />
        <div className="skeleton skeleton--row" />
        <div className="skeleton skeleton--row" />
      </div>
    );
  }

  const isConfigured = !!stat.setup.birthDate || !!stat.setup.startDate;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <div className="page-head__eyebrow">Shaxsiy hisob</div>
          <h1 className="page-head__title">Qazo namozlar</h1>
        </div>
        <StarMark size={30} className="page-head__mark" />
      </header>

      {!isConfigured || editSetup
        ? <SetupCard initial={stat.setup} onSaved={(s) => { setStat(s); setEditSetup(false); }} onCancel={() => setEditSetup(false)} canCancel={isConfigured} />
        : <SummaryCard stat={stat} onEditSetup={() => setEditSetup(true)} />
      }

      {isConfigured && !editSetup && (
        <>
          <div className="segmented">
            <button className={`segmented__btn ${tab === 'counter' ? 'is-active' : ''}`} onClick={() => setTab('counter')}>Hisob</button>
            <button className={`segmented__btn ${tab === 'calendar' ? 'is-active' : ''}`} onClick={() => setTab('calendar')}>Kalendar</button>
          </div>
          {error && <div className="alert" role="alert">{error}</div>}
          {tab === 'counter' && <CounterTab stat={stat} onChange={(s) => { setStat(s); setError(null); }} onError={setError} />}
          {tab === 'calendar' && <CalendarTab />}

          <button className="reset-btn" onClick={() => setConfirmReset(true)}>
            <Icon name="trash" size={16} /> Hisobni tozalash
          </button>
        </>
      )}

      {confirmReset && (
        <ResetConfirm onCancel={() => setConfirmReset(false)} onConfirm={doReset} />
      )}
    </div>
  );
}

function ResetConfirm({ onCancel, onConfirm }) {
  return (
    <div className="modal" onClick={onCancel}>
      <div className="modal__card" onClick={(e) => e.stopPropagation()}>
        <div className="modal__icon">⚠️</div>
        <h3 className="modal__title">Hisobni tozalash?</h3>
        <p className="modal__sub">
          Hamma kiritilgan qazo qo'shimchalari va o'qilganlar bekor qilinadi.
          Tug'ilgan sana, balog' yoshi va boshlanish sanasi saqlanadi.
        </p>
        <div className="row">
          <button className="btn btn--ghost" onClick={onCancel}>Bekor</button>
          <button className="btn btn--danger" onClick={onConfirm}>Tozalash</button>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ stat, onEditSetup }) {
  const pct = Math.round(stat.progress * 100);
  const { computedStart, computedEnd } = stat.setup;
  return (
    <div className="summary">
      <div className="summary__ring">
        <svg viewBox="0 0 120 120">
          <defs>
            <linearGradient id="ringGold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--gold-2)" />
              <stop offset="100%" stopColor="var(--gold)" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="52" className="ring__bg" />
          <circle cx="60" cy="60" r="52" className="ring__fg"
            stroke="url(#ringGold)"
            strokeDasharray={`${Math.max(0.5, stat.progress * 326.7)} 1000`} />
        </svg>
        <div className="summary__ring-center">
          <div className="summary__ring-pct">{pct}%</div>
          <div className="summary__ring-label">ado etildi</div>
        </div>
      </div>
      <div className="summary__info">
        <div className="summary__row">
          <span className="muted small">Qoldi</span>
          <b className="summary__big">{stat.totals.remaining.toLocaleString('uz-UZ')}</b>
        </div>
        <div className="summary__row">
          <span className="muted small">O'qildi</span>
          <span className="summary__med">{stat.totals.completed.toLocaleString('uz-UZ')} / {stat.totals.total.toLocaleString('uz-UZ')}</span>
        </div>
        <div className="summary__dates muted small">
          {computedStart ?? '—'} → {stat.setup.ongoing ? 'bugun' : computedEnd}
        </div>
        <button className="summary__edit" onClick={onEditSetup}><Icon name="edit" size={14} /> Sozlash</button>
      </div>
    </div>
  );
}

function SetupCard({ initial, onSaved, onCancel, canCancel }) {
  const [birthDate, setBirthDate] = useState(initial.birthDate ?? '');
  const [balighAge, setBalighAge] = useState(initial.balighAge ?? 12);
  const [prayingStart, setPrayingStart] = useState(initial.prayingStartDate ?? todayIso());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const preview = useMemo(() => {
    if (!birthDate || !prayingStart) return null;
    const [y, m, d] = birthDate.split('-').map(Number);
    const balighStart = `${y + Number(balighAge)}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (balighStart >= prayingStart) return { balighStart, end: prayingStart, days: 0 };
    const a = new Date(balighStart + 'T00:00:00Z').getTime();
    const b = new Date(prayingStart + 'T00:00:00Z').getTime();
    const days = Math.max(0, Math.floor((b - a) / 86_400_000));
    return { balighStart, end: prayingStart, days };
  }, [birthDate, balighAge, prayingStart]);

  async function save() {
    if (!birthDate) { setErr("Tug'ilgan sanani tanlang"); sfx.error(); return; }
    if (!prayingStart) { setErr("Namoz boshlangan sanani tanlang"); sfx.error(); return; }
    setBusy(true); setErr(null);
    try {
      const res = await api.qazaSetup({
        birthDate,
        balighAge: Number(balighAge),
        prayingStartDate: prayingStart,
      });
      hapticNotify('success'); sfx.success();
      onSaved(res);
    } catch (e) { setErr(e.message); sfx.error(); }
    finally { setBusy(false); }
  }

  return (
    <div className="card card--setup">
      <h2 className="card__title">Qazo hisobini sozlash</h2>
      <p className="muted small card__sub">
        Tug'ilgan sanangizdan balog' yoshigacha qazo to'planmaydi. Balog' yoshidan —
        namozni muntazam boshlagan kuningizgacha bo'lgan davr qazo deb hisoblanadi.
      </p>

      <label className="field">
        <span>Tug'ilgan sana</span>
        <input type="date" className="input input--date"
          value={birthDate} onChange={(e) => setBirthDate(e.target.value)}
          max={todayIso()} placeholder="yyyy-mm-dd" />
      </label>

      <label className="field">
        <span>Balog' yoshi</span>
        <select className="input input--date" value={balighAge}
          onChange={(e) => setBalighAge(Number(e.target.value))}>
          <option value={9}>9 yosh</option>
          <option value={10}>10 yosh</option>
          <option value={11}>11 yosh</option>
          <option value={12}>12 yosh (umumiy)</option>
          <option value={13}>13 yosh</option>
          <option value={14}>14 yosh</option>
          <option value={15}>15 yosh</option>
        </select>
      </label>

      <label className="field">
        <span>Namozni muntazam boshlagan sana</span>
        <input type="date" className="input input--date"
          value={prayingStart} onChange={(e) => setPrayingStart(e.target.value)}
          max={todayIso()} min={birthDate || undefined} />
        <span className="field__hint muted small">
          Agar hali muntazam boshlamagan bo'lsangiz, bugungi sanani qoldiring.
        </span>
      </label>

      {preview && (
        <div className="setup-preview">
          <div className="setup-preview__head">
            <span className="muted small">Hisob</span>
            <span className="setup-preview__range">{preview.balighStart} → {preview.end}</span>
          </div>
          <div className="setup-preview__days">
            <b>{preview.days}</b> kun · <b>{(preview.days * 6).toLocaleString('uz-UZ')}</b> qazo
          </div>
        </div>
      )}

      {err && <div className="alert">{err}</div>}

      <div className="row">
        {canCancel && <button className="btn btn--ghost" onClick={onCancel}>Bekor</button>}
        <button className="btn" onClick={save} disabled={busy}>Saqlash</button>
      </div>
    </div>
  );
}

function CounterTab({ stat, onChange, onError }) {
  const [busy, setBusy] = useState(null);
  async function bump(prayer, type, count = 1) {
    if (busy) return;
    setBusy(`${prayer}:${type}`);
    hapticImpact(type === 'missed' ? 'medium' : 'light');
    try {
      onChange(await api.qazaEvent({ prayer, type, count }));
      if (type === 'completed') sfx.success();
    } catch (e) {
      onError(e.message);
      hapticNotify('error'); sfx.error();
    } finally {
      setBusy(null);
    }
  }
  return (
    <ul className="qz-grid">
      {FIELDS.map((f) => {
        const total = stat.total[f.key] ?? 0;
        const done = stat.completed[f.key] ?? 0;
        const rem = stat.remaining[f.key] ?? 0;
        const p = total > 0 ? Math.round((done / total) * 100) : 0;
        return (
          <li key={f.key} className={`qz-tile ${rem === 0 && total > 0 ? 'qz-tile--done' : ''}`}>
            <div className="qz-tile__head">
              <span className="qz-tile__icon"><Icon name={f.key} size={18} /></span>
              <span className="qz-tile__label">{f.label}</span>
            </div>
            <div className="qz-tile__count">{rem.toLocaleString('uz-UZ')}</div>
            <div className="qz-tile__caption muted small">qoldi</div>
            <div className="qz-tile__bar">
              <div className="qz-tile__bar-fill" style={{ width: `${p}%` }}/>
            </div>
            <div className="qz-tile__meta muted small">
              <span>{done.toLocaleString('uz-UZ')} / {total.toLocaleString('uz-UZ')}</span>
              <span>{p}%</span>
            </div>
            <div className="qz-tile__actions">
              <button className="qz-btn qz-btn--plus"
                aria-label={`${f.label}: qazo qo'shish`}
                disabled={!!busy}
                onClick={() => bump(f.key, 'missed', 1)}>+</button>
              <button className="qz-btn qz-btn--minus"
                aria-label={`${f.label}: qazo o'qildi`}
                disabled={rem === 0 || !!busy}
                onClick={() => bump(f.key, 'completed', 1)}>−</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function eventLabel(e) {
  const undo = e.delta < 0;
  const n = Math.abs(e.delta);
  if (e.type === 'prayed') return undo ? "belgi olib tashlandi" : "o'z vaqtida o'qildi";
  if (e.type === 'completed') return undo ? `qazo bekor qilindi −${n}` : `qazo o'qildi +${n}`;
  if (e.source === 'daily') return undo ? 'belgi olib tashlandi' : 'qoldirildi';
  return undo ? `qazo kamaytirildi −${n}` : `qazoga qo'shildi +${n}`;
}

function CalendarTab() {
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api.qazaCalendar(month).then(setData).catch(() => setData({ month, events: {}, daily: {} }));
    setSelected(null);
  }, [month]);

  const cells = useMemo(() => buildMonthGrid(month), [month]);

  // Dots: green = qazo made up or prayed on time, red = left / added to qazo.
  // Daily on-time statuses come from the day log (current truth); counter
  // changes come from events (net of undo).
  function summarize(events = [], daily = {}) {
    let completed = 0, missedEv = 0, prayed = 0, missedDaily = 0;
    for (const e of events) {
      if (e.type === 'completed') completed += e.delta;
      else if (e.type === 'missed' && e.source !== 'daily') missedEv += e.delta;
    }
    for (const status of Object.values(daily)) {
      if (status === 'prayed') prayed += 1;
      else if (status === 'missed') missedDaily += 1;
    }
    return {
      good: Math.max(0, completed) + prayed,
      missed: Math.max(0, missedEv) + missedDaily,
    };
  }

  const selectedEvents = selected && data ? data.events[selected] : null;
  const today = todayIso();

  return (
    <div className="calendar">
      <div className="calendar__head">
        <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Oldingi oy">‹</button>
        <div className="calendar__month">{monthLabel(month)}</div>
        <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, +1))} aria-label="Keyingi oy">›</button>
      </div>

      <div className="calendar__dow">
        {['Du','Se','Cho','Pa','Ju','Sh','Ya'].map((d) => <span key={d}>{d}</span>)}
      </div>

      <div className="calendar__grid">
        {cells.map((cell, i) => {
          if (!cell) return <div key={i} className="cal-cell cal-cell--empty"/>;
          const { good, missed } = summarize(data?.events?.[cell], data?.daily?.[cell]);
          const day = Number(cell.slice(-2));
          const isToday = cell === today;
          const isSelected = cell === selected;
          return (
            <button
              key={cell}
              className={`cal-cell ${isToday ? 'cal-cell--today' : ''} ${isSelected ? 'cal-cell--selected' : ''}`}
              onClick={() => setSelected(isSelected ? null : cell)}
            >
              <span className="cal-cell__day">{day}</span>
              <span className="cal-cell__dots">
                {good > 0 && <span className="dot dot--green" title={`o'qildi ${good}`}/>}
                {missed > 0 && <span className="dot dot--red" title={`qoldirildi ${missed}`}/>}
              </span>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="day-detail">
          <div className="day-detail__head">{selected}</div>
          {(!selectedEvents || selectedEvents.length === 0)
            ? <div className="muted small">Ushbu kunda yozuv yo'q</div>
            : <ul className="day-detail__list">
                {selectedEvents.map((e, i) => (
                  <li key={i} className={`evt evt--${e.type === 'prayed' ? 'completed' : e.type}`}>
                    <span className="evt__dot"/>
                    <span className="evt__label">{PRAYER_LABEL[e.prayer] ?? e.prayer}</span>
                    <span className="evt__action">{eventLabel(e)}</span>
                  </li>
                ))}
              </ul>}
        </div>
      )}
    </div>
  );
}
