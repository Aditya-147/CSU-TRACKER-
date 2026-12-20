import React, { useState } from 'react';
import { MAX_CREDITS } from '../constants.js';
import { Icon } from '../components/Icons.jsx';
import AppealActionTable, { useAppealFilters } from '../components/AppealTable.jsx';
import {
  AlertBanner,
  AnnouncementsCard,
  Hero,
  StatTile
} from '../components/Common.jsx';
import { usePortal } from '../PortalContext.js';

export function FaDashboard() {
  const { faStudents, faAppeals, zeroStudents, go } = usePortal();
  const pending = faAppeals.filter((a) => a.status === 'advisor');
  const forwarded = faAppeals.filter((a) => a.fwd);

  return (
    <>
      {zeroStudents.length > 0 && (
        <AlertBanner
          title={`${zeroStudents.length} Assigned Student(s) Have No CSU Credits or Applications`}
          actionLabel="View Assigned Students"
          onAction={() => go('students')}
        >
          {zeroStudents.map((u) => `${u.name} (${u.id}, Sem ${u.sem})`).join(' · ')}
        </AlertBanner>
      )}

      <Hero />

      <section className="stats-row">
        <StatTile icon={Icon.Users} num={faStudents.length} label="Assigned Students" sub="Advisee roster" />
        <StatTile icon={Icon.Submit} num={pending.length} label="Pending Verification" sub="Awaiting review" />
        <StatTile icon={Icon.Appeals} num={forwarded.length} label="Forwarded" sub="Sent to HOD" />
        <StatTile icon={Icon.Alert} num={zeroStudents.length} label="Zero-Credit Alerts" sub="No credits / appeals" />
      </section>

      <div className="dash-grid">
        <section className="card">
          <div className="card-head">
            <h3>Recent Student Appeals</h3>
            <button className="card-link" onClick={() => go('appeals')}>
              Review All →
            </button>
          </div>
          <AppealActionTable list={faAppeals.slice(0, 5)} role="fa" />
        </section>
        <AnnouncementsCard />
      </div>
    </>
  );
}

export function FaAppeals() {
  const { faAppeals } = usePortal();
  const [shown, toolbar] = useAppealFilters(faAppeals, 'fa');
  return (
    <section className="card">
      <h3>Appeal Verification ({faAppeals.length})</h3>
      {toolbar}
      <AppealActionTable list={shown} role="fa" />
    </section>
  );
}

export function FaStudents() {
  const { faStudents: allStudents, zeroIds, openStudent } = usePortal();
  const [text, setText] = useState('');
  const [onlyZero, setOnlyZero] = useState(false);
  const q = text.trim().toLowerCase();
  const faStudents = allStudents.filter(
    (s) => (!onlyZero || zeroIds.has(s.id)) && (!q || `${s.name} ${s.id}`.toLowerCase().includes(q))
  );
  return (
    <section className="card">
      <h3>Assigned Students ({allStudents.length})</h3>
      <div className="filter-bar">
        <input
          className="f filter-search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search by name or SRN…"
        />
        <label className="filter-count" style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
          <input type="checkbox" checked={onlyZero} onChange={(e) => setOnlyZero(e.target.checked)} />
          Only students with no credits / appeals ({zeroIds.size})
        </label>
      </div>
      {faStudents.length ? (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>SRN</th>
                <th>Sem</th>
                <th>Div</th>
                <th>Credits</th>
                <th>Alert Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {faStudents.map((s) => (
                <tr key={s.id}>
                  <td>
                    <b>{s.name}</b>
                  </td>
                  <td>
                    <span className="code-pill">{s.id}</span>
                  </td>
                  <td>{s.sem}</td>
                  <td>{s.div}</td>
                  <td>
                    <b>
                      {s.credits || 0} / {MAX_CREDITS}
                    </b>
                  </td>
                  <td>
                    {zeroIds.has(s.id) ? (
                      <span className="status-pill advisor">No Credits / Appeals</span>
                    ) : (
                      <span className="status-pill approved">On Track</span>
                    )}
                  </td>
                  <td>
                    <button className="btn sm" onClick={() => openStudent(s.id)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty-msg">No students match.</p>
      )}
    </section>
  );
}
