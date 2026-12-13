import { useState } from 'react';
import { api } from '../lib/api.js';
import { daysBetween, formatDate, formatDuration, shiftDays, todayIso, weekdayShort } from '../lib/dates.js';
import { hapticNotify } from '../lib/telegram.js';
import { sfx } from '../lib/sound.js';
import { Icon } from './Icons.jsx';

const PER_DAY = [3, 6, 12, 18];
const PERIODS = [
  { label: '6 oy', days: 183 },
  { label: '1 yil', days: 365 },
  { label: '2 yil', days: 730 },
  { label: '3 yil', days: 1095 },
];
const MAX_PER_DAY = 1000;
const num = (n) => n.toLocaleString('uz-UZ');

export function GoalCard({ stat, onChange }) {
  const [editing, setEditing] = useState(false);
  const { goal, pace } = stat;

  if (editing) {
    return <GoalEditor stat={stat} onClose={() => setEditing(false)} onSaved={(s) => { onChange(s); setEditing(false); }} />;
  }

  if (stat.totals.remaining === 0) {
    if (!stat.totals.total) return null;
    return (
      <section className="card goal">
        <h2 className="goal__title">Barcha qazolar ado etildi</h2>
        <p className="muted small goal__sub">Alloh qabul qilsin!</p>
      </section>
    );
  }

  if (!goal) {
    return (
      <section className="card goal">
        <h2 className="goal__title">Qachon tugatmoqchisiz?</h2>
        <p className="muted small goal__sub">Maqsad qo'ying — kuniga nechta o'qish kerakligini va qachon tugashini hisoblab beramiz.</p>
        {pace && <p className="goal__pace">Hozirgi sur'atda: <b>{formatDate(pace.finishDate)}</b></p>}
        <button className="btn goal__cta" onClick={() => setEditing(true)}>Maqsad qo'yish</button>
      </section>
    );
  }

  const done = goal.doneToday >= goal.perDay;
  const pct = Math.min(100, Math.round((goal.doneToday / Math.max(1, goal.perDay)) * 100));
  const max = Math.max(goal.perDay, ...stat.week.map((d) => d.count), 1);

  return (
    <section className="card goal">
      <div className="goal__head">
        <div>
          <div className="muted small">Tugash sanasi</div>
          <h2 className="goal__date">{formatDate(goal.finishDate)}</h2>
          <div className={`small ${goal.overdue ? 'goal__late' : 'muted'}`}>
            {goal.overdue ? "Muddat o'tdi, yangi sana tanlang"
              : goal.daysLeft === 0 ? 'Bugun tugaydi' : `${formatDuration(goal.daysLeft)} qoldi`}
          </div>
        </div>
        <button className="icon-btn" onClick={() => setEditing(true)} aria-label="Maqsadni o'zgartirish"><Icon name="edit" size={17} /></button>
      </div>

      {!goal.overdue && (
        <div className="goal__today">
          <div className="goal__today-row">
            <span>{done ? 'Bugungi maqsad bajarildi' : `Bugun yana ${num(goal.perDay - goal.doneToday)} ta`}</span>
            <b>{num(goal.doneToday)} / {num(goal.perDay)}</b>
          </div>
          <div className="goal__bar"><div className={`goal__bar-fill ${done ? 'is-done' : ''}`} style={{ width: `${pct}%` }} /></div>
        </div>
      )}

      <div className="goal__week">
        {stat.week.map((d) => (
          <div key={d.date} className="goal__day">
            <span className="goal__day-num">{d.count || ''}</span>
            <div className="goal__day-track">
              <div className={`goal__day-fill ${d.count >= goal.perDay ? 'is-done' : ''}`} style={{ height: `${(d.count / max) * 100}%` }} />
            </div>
            <span className="goal__day-name">{weekdayShort(d.date)}</span>
          </div>
        ))}
      </div>

      {pace && (
        <p className="goal__pace">
          O'rtacha kuniga <b>{num(pace.perDay)}</b> ta. Shu sur'atda: <b>{formatDate(pace.finishDate)}</b>
        </p>
      )}
    </section>
  );
}

function GoalEditor({ stat, onClose, onSaved }) {
  const today = todayIso();
  const { goal } = stat;
  const remaining = stat.totals.remaining;
  const [type, setType] = useState(goal?.type ?? 'daily');
  const [perDay, setPerDay] = useState(String(goal?.type === 'daily' ? goal.perDay : 6));
  const [targetDate, setTargetDate] = useState(goal?.type === 'date' && !goal.overdue ? goal.finishDate : shiftDays(today, 365));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const n = Number(perDay);
  const validN = Number.isInteger(n) && n >= 1 && n <= MAX_PER_DAY;
  const validDate = !!targetDate && targetDate > today;
  const valid = type === 'daily' ? validN : validDate;

  async function save(next) {
    setBusy(true); setErr(null);
    try {
      const s = await api.qazaGoal(next);
      hapticNotify('success'); sfx.success();
      onSaved(s);
    } catch (e) { setErr(e.message); sfx.error(); setBusy(false); }
  }

  let preview = null;
  if (valid && type === 'daily') {
    const days = Math.ceil(remaining / n);
    preview = <><b>{formatDate(shiftDays(today, days - 1))}</b> kuni tugaydi ({formatDuration(days)})</>;
  } else if (valid) {
    preview = <>Kuniga <b>{num(Math.ceil(remaining / (daysBetween(today, targetDate) + 1)))}</b> ta qazo o'qish kerak</>;
  }

  return (
    <section className="card goal">
      <h2 className="goal__title">Maqsad</h2>
      <div className="segmented goal__types">
        <button className={`segmented__btn ${type === 'daily' ? 'is-active' : ''}`} onClick={() => setType('daily')}>Kuniga nechta</button>
        <button className={`segmented__btn ${type === 'date' ? 'is-active' : ''}`} onClick={() => setType('date')}>Qaysi sanagacha</button>
      </div>

      {type === 'daily' ? (
        <>
          <div className="goal__presets">
            {PER_DAY.map((v) => (
              <button key={v} className={`mosq-chip ${n === v ? 'is-active' : ''}`} onClick={() => setPerDay(String(v))}>{v} ta</button>
            ))}
          </div>
          <label className="field">
            <span>Kunlik qazo soni</span>
            <input className="input" type="number" inputMode="numeric" min="1" max={MAX_PER_DAY}
              value={perDay} onChange={(e) => setPerDay(e.target.value)} />
            <span className="field__hint muted small">6 ta = bir kunlik qazo (vitr bilan)</span>
          </label>
        </>
      ) : (
        <>
          <div className="goal__presets">
            {PERIODS.map((p) => {
              const d = shiftDays(today, p.days);
              return <button key={p.days} className={`mosq-chip ${targetDate === d ? 'is-active' : ''}`} onClick={() => setTargetDate(d)}>{p.label}</button>;
            })}
          </div>
          <label className="field">
            <span>Tugatish sanasi</span>
            <input className="input input--date" type="date" min={shiftDays(today, 1)}
              value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </label>
        </>
      )}

      <div className="setup-preview">
        {preview ?? (type === 'daily' ? `1 dan ${MAX_PER_DAY} gacha son kiriting` : 'Bugundan keyingi sanani tanlang')}
      </div>
      {err && <div className="alert goal__err" role="alert">{err}</div>}

      <div className="row">
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>Bekor</button>
        <button className="btn" disabled={!valid || busy}
          onClick={() => save(type === 'daily' ? { type, perDay: n } : { type, targetDate })}>Saqlash</button>
      </div>
      {goal && <button className="reset-btn goal__remove" disabled={busy} onClick={() => save(null)}>Maqsadni olib tashlash</button>}
    </section>
  );
}
