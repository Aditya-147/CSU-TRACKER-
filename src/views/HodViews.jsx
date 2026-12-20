import React, { useMemo } from 'react';
import { MAX_CREDITS, fmt, groupBy } from '../constants.js';
import { Icon } from '../components/Icons.jsx';
import AppealActionTable, { useAppealFilters } from '../components/AppealTable.jsx';
import {
  AnnouncementsCard,
  Hero,
  StatTile,
  StatusPill
} from '../components/Common.jsx';
import { usePortal } from '../PortalContext.js';

// Appeals the HOD can see for an advisor: forwarded ones (or already decided by the HOD).
const forwardedToHod = (a) => a.status !== 'advisor' && !(a.status === 'rejected' && !a.fwd);

export function HodDashboard() {
  const { S, advisors, hodAppeals, go } = usePortal();
  const counts = useMemo(() => {
    let pending = 0, approved = 0, rejected = 0;
    for (const a of S.appeals) {
      if (a.status === 'hod') pending++;
      else if (a.status === 'approved') approved++;
      else if (a.status === 'rejected' && a.fwd) rejected++;
    }
    return { pending, approved, rejected };
  }, [S.appeals]);

  return (
    <>
      <Hero />

      <section className="stats-row">
        <StatTile icon={Icon.Users} num={advisors.length} label="Faculty Advisors" sub="Department mentors" />
        <StatTile icon={Icon.Submit} num={counts.pending} label="Pending Approvals" sub="Awaiting final sign-off" />
        <StatTile icon={Icon.Appeals} num={counts.approved} label="Approved (SA)" sub="Credits awarded" />
        <StatTile icon={Icon.Alert} num={counts.rejected} label="Rejected (NS)" sub="Returned by HOD" />
      </section>

      <div className="dash-grid">
        <section className="card">
          <div className="card-head">
            <h3>Recent Forwarded Appeals</h3>
            <button className="card-link" onClick={() => go('appeals')}>
              Review All →
            </button>
          </div>
          <AppealActionTable list={hodAppeals.slice(0, 5)} role="hod" />
        </section>
        <AnnouncementsCard />
      </div>
    </>
  );
}

export function HodApprovals() {
  const { advisors, hodAppeals, selFA, setSelFA } = usePortal();
  const [shown, toolbar] = useAppealFilters(hodAppeals, 'hod');
  return (
    <section className="card">
      <div className="card-head">
        <h3>Credit Approvals — Forwarded by Advisors ({hodAppeals.length})</h3>
        <select
          className="f"
          style={{ maxWidth: '300px', margin: 0 }}
          value={selFA}
          onChange={(e) => setSelFA(e.target.value)}
        >
          <option value="">All faculty advisors</option>
          {advisors.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.email || f.id})
            </option>
          ))}
        </select>
      </div>
      {toolbar}
      <AppealActionTable list={shown} role="hod" />
    </section>
  );
}

export function HodFaculty() {
  const { S, advisors, studentsByAdvisor, viewFA, setViewFA, viewFAMode, setViewFAMode } = usePortal();
  const appealsByAdvisor = useMemo(() => groupBy(S.appeals, (a) => a.advisor), [S.appeals]);
  const selected = viewFA ? advisors.find((f) => f.id === viewFA) : null;

  if (selected) {
    return (
      <FacultyDetail
        fa={selected}
        students={studentsByAdvisor.get(selected.id) || []}
        appeals={(appealsByAdvisor.get(selected.id) || []).slice().sort((a, b) => b.ts - a.ts)}
        mode={viewFAMode}
        setMode={setViewFAMode}
        back={() => {
          setViewFA('');
          setViewFAMode('all');
        }}
      />
    );
  }

  return (
    <section className="card">
      <h3>Faculty Advisors ({advisors.length})</h3>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Name</th>
              <th>Gmail / Email</th>
              <th>Staff ID</th>
              <th>Students</th>
              <th>Forwarded Appeals</th>
              <th>Pending HOD</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {advisors.map((f) => {
              const fwd = (appealsByAdvisor.get(f.id) || []).filter(forwardedToHod);
              return (
                <tr key={f.id}>
                  <td>
                    <b>{f.name}</b>
                  </td>
                  <td>{f.email || '—'}</td>
                  <td>
                    <span className="code-pill">{f.id}</span>
                  </td>
                  <td>{(studentsByAdvisor.get(f.id) || []).length}</td>
                  <td>{fwd.length}</td>
                  <td>{fwd.filter((a) => a.status === 'hod').length}</td>
                  <td>
                    <div className="act-row">
                      <button
                        className="btn sm"
                        onClick={() => {
                          setViewFA(f.id);
                          setViewFAMode('all');
                        }}
                      >
                        View
                      </button>
                      <button
                        className="btn outline sm"
                        onClick={() => {
                          setViewFA(f.id);
                          setViewFAMode('students');
                        }}
                      >
                        View Students
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FacultyDetail({ fa, students, appeals, mode, setMode, back }) {
  const { openStudent, openDocs, nameOf } = usePortal();
  return (
    <>
      <section className="card">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <h3>
            {fa.name} ({fa.email || fa.id})
          </h3>
          <div className="act-row">
            {mode !== 'students' && (
              <button className="btn sm" onClick={() => setMode('students')}>
                View Students ({students.length})
              </button>
            )}
            <button className="btn outline sm" onClick={back}>
              ← Back to Faculty list
            </button>
          </div>
        </div>
      </section>

      <section className="card">
        <h3>
          Assigned Students under {fa.name} ({students.length})
        </h3>
        {students.length ? (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>SRN</th>
                  <th>Sem / Div</th>
                  <th>Credits</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <b>{s.name}</b>
                    </td>
                    <td>
                      <span className="code-pill">{s.id}</span>
                    </td>
                    <td>
                      {s.sem} / {s.div}
                    </td>
                    <td>
                      <b>
                        {s.credits || 0} / {MAX_CREDITS}
                      </b>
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
          <p className="empty-msg">No students assigned.</p>
        )}
      </section>

      {mode === 'all' && (
        <section className="card">
          <h3>Appeal &amp; Credit Records ({appeals.length})</h3>
          {appeals.length ? (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Activity Details</th>
                    <th>Status</th>
                    <th>Awarded</th>
                    <th>Documents</th>
                  </tr>
                </thead>
                <tbody>
                  {appeals.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <b>{nameOf(a.sid)}</b>
                        <div className="mu" style={{ fontSize: '12px' }}>
                          {a.sid}
                        </div>
                      </td>
                      <td>
                        <span className="code-pill">{a.code || '—'}</span>
                        <b>{a.title}</b>
                        <div className="mu" style={{ fontSize: '12px' }}>
                          {a.hours}h · {a.cr} cr · Sem {a.sem} · {fmt(a.ts)}
                        </div>
                      </td>
                      <td>
                        <StatusPill status={a.status} />
                      </td>
                      <td>
                        <b>{a.status === 'approved' ? a.aw ?? 0 : '—'}</b>
                      </td>
                      <td>
                        <button className="btn outline sm" onClick={() => openDocs('appeals', a.id)}>
                          View Documents
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-msg">No appeal records yet.</p>
          )}
        </section>
      )}
    </>
  );
}
