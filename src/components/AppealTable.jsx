import React, { useMemo, useState } from 'react';
import { fmt } from '../constants.js';
import { activityName, StatusPill } from './Common.jsx';
import { usePortal } from '../PortalContext.js';

// Appeals awaiting action by `role` ('fa' | 'hod') with View / Approve / Reject controls.
export default function AppealActionTable({ list, role }) {
  const { nameOf, openDocs, decide, openReject, busy } = usePortal();
  const waitStatus = role === 'fa' ? 'advisor' : 'hod';
  if (!list.length) return <p className="empty-msg">No appeals to display.</p>;

  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Student</th>
            <th>Activity Details</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {list.map((a) => (
            <tr key={a.id}>
              <td>
                <b>{nameOf(a.sid)}</b>
                <div className="mu" style={{ fontSize: '12px' }}>
                  {a.sid}
                </div>
              </td>
              <td>
                <span className="code-pill">{a.code || '—'}</span>
                <span className="mu" style={{ fontSize: '12.5px' }}>
                  {activityName(a)}
                </span>
                <br />
                <b>{a.title}</b>
                <div className="mu" style={{ fontSize: '12.5px', marginTop: '2px' }}>
                  {a.desc}
                </div>
                <div className="mu" style={{ fontSize: '12px', marginTop: '4px' }}>
                  {a.hours}h · {a.cr} cr · Sem {a.sem} · {fmt(a.ts)}
                </div>
                {a.status === 'rejected' && a.reason && (
                  <div style={{ fontSize: '12px', color: '#6e3b26', marginTop: '4px' }}>
                    <b>Rejection note:</b> {a.reason}
                  </div>
                )}
              </td>
              <td>
                <StatusPill status={a.status} />
              </td>
              <td>
                <div className="act-col">
                  <button className="btn outline sm" onClick={() => openDocs('appeals', a.id)}>
                    View Documents
                  </button>
                  {a.status === waitStatus && (
                    <div className="act-row">
                      <button className="btn green sm" disabled={!!busy} onClick={() => decide(a, role, true)}>
                        {busy === a.id ? 'Working…' : 'Approve'}
                      </button>
                      <button className="btn danger sm" disabled={!!busy} onClick={() => openReject(a, role)}>
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


// ---------- filters for the review pages ----------
const FILTERS = {
  fa: [
    ['pending', 'Pending my review', (a) => a.status === 'advisor'],
    ['forwarded', 'Forwarded to HOD', (a) => a.fwd && a.status !== 'rejected'],
    ['approved', 'Approved (SA)', (a) => a.status === 'approved'],
    ['rejected', 'Rejected', (a) => a.status === 'rejected'],
    ['all', 'All appeals', () => true]
  ],
  hod: [
    ['pending', 'Pending my approval', (a) => a.status === 'hod'],
    ['approved', 'Approved (SA)', (a) => a.status === 'approved'],
    ['rejected', 'Rejected (NS)', (a) => a.status === 'rejected'],
    ['all', 'All forwarded', () => true]
  ]
};

// Returns [filteredList, toolbarElement]. Default view is "pending" so reviewers see what needs action first.
export function useAppealFilters(list, role) {
  const { nameOf } = usePortal();
  const [text, setText] = useState('');
  const [status, setStatus] = useState('pending');
  const [sem, setSem] = useState('');
  const options = FILTERS[role];
  const test = options.find((o) => o[0] === status)[2];

  const sems = useMemo(() => [...new Set(list.map((a) => a.sem).filter(Boolean))].sort((a, b) => a - b), [list]);
  const counts = useMemo(() => Object.fromEntries(options.map(([k, , fn]) => [k, list.filter(fn).length])), [list, options]);

  const filtered = useMemo(() => {
    const q = text.trim().toLowerCase();
    return list.filter(
      (a) =>
        test(a) &&
        (!sem || String(a.sem) === sem) &&
        (!q || `${nameOf(a.sid)} ${a.sid} ${a.title} ${a.code || ''}`.toLowerCase().includes(q))
    );
  }, [list, test, sem, text, nameOf]);

  const toolbar = (
    <div className="filter-bar">
      <input
        className="f filter-search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search student, SRN, activity title or code…"
      />
      <select className="f" value={status} onChange={(e) => setStatus(e.target.value)}>
        {options.map(([k, label]) => (
          <option key={k} value={k}>
            {label} ({counts[k]})
          </option>
        ))}
      </select>
      <select className="f" value={sem} onChange={(e) => setSem(e.target.value)}>
        <option value="">All semesters</option>
        {sems.map((x) => (
          <option key={x} value={x}>
            Semester {x}
          </option>
        ))}
      </select>
      <span className="filter-count">
        Showing {filtered.length} of {list.length}
      </span>
    </div>
  );
  return [filtered, toolbar];
}
