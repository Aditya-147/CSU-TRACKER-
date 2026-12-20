import React from 'react';
import { G, MAX_CREDITS, fmt } from '../constants.js';
import { CreditStars } from '../components/Icons.jsx';
import ActivityDirectory from '../components/ActivityDirectory.jsx';
import {
  activityName,
  AlertBanner,
  AnnouncementsCard,
  FilePicker,
  groupName,
  Hero,
  StatusPill
} from '../components/Common.jsx';
import { usePortal } from '../PortalContext.js';

const smallMuted = { fontSize: '12px' };
const shortDate = (ts) =>
  ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export function StudentDashboard() {
  const { me, byId, myAppeals, studentZero, go, openDocs } = usePortal();
  const approved = myAppeals.filter((a) => a.status === 'approved');
  const advisorName = byId.get(me.advisor)?.name || me.advisor || '—';
  const credits = Number(me.credits || 0);

  return (
    <>
      {studentZero && (
        <AlertBanner
          title={`Semester ${me.sem} CSU Credit Alert`}
          actionLabel="Submit Appeal"
          onAction={() => go('apply')}
        >
          You have not achieved or applied for any CSU credits in Semester {me.sem} yet. Submit an
          activity appeal to stay on track.
        </AlertBanner>
      )}

      <Hero />

      <div className="g2">
        <section className="card">
          <h3>Student Profile</h3>
          <table className="kv">
            <tbody>
              <tr>
                <td>Name</td>
                <td>
                  <b>{me.name}</b>
                </td>
              </tr>
              <tr>
                <td>SRN</td>
                <td>
                  <span className="code-pill">{me.id}</span>
                </td>
              </tr>
              <tr>
                <td>Department</td>
                <td>{me.dept || '—'}</td>
              </tr>
              <tr>
                <td>Faculty Advisor</td>
                <td>{advisorName}</td>
              </tr>
              <tr>
                <td>Semester / Division</td>
                <td>
                  {me.sem} / {me.div || '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="card">
          <h3>CSU Credits Progress</h3>
          <div className="credit-big">
            {credits} / {MAX_CREDITS}
          </div>
          <CreditStars credits={credits} max={MAX_CREDITS} />
          <p className="mu" style={{ margin: '4px 0 0', fontSize: '13px' }}>
            {Math.max(0, MAX_CREDITS - credits)} credit(s) remaining for degree requirement
          </p>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${Math.min(100, (credits / MAX_CREDITS) * 100)}%` }}
            />
          </div>
        </section>
      </div>

      <div className="dash-grid">
        <section className="card">
          <div className="card-head">
            <h3>Recent Credit Appeals</h3>
            <button className="card-link" onClick={() => go('appeals')}>
              View All →
            </button>
          </div>
          {myAppeals.length ? (
            <div className="table-wrap">
              <table className="tbl" style={{ minWidth: '480px' }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Request</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {myAppeals.slice(0, 5).map((a) => (
                    <tr key={a.id}>
                      <td>{shortDate(a.ts)}</td>
                      <td>
                        <b>{a.title}</b>
                        <div className="mu" style={smallMuted}>
                          {a.cr} credit(s) requested
                        </div>
                      </td>
                      <td>
                        <StatusPill status={a.status} />
                      </td>
                      <td>
                        <button className="btn outline sm" onClick={() => openDocs('appeals', a.id)}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-msg">No appeals submitted yet.</p>
          )}
        </section>

        <AnnouncementsCard />
      </div>

      <section className="card">
        <div className="card-head">
          <h3>Earned Credit Ledger</h3>
          <span className="pill">Total: {credits} cr</span>
        </div>
        {approved.length ? (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Group Name</th>
                  <th>Component &amp; Activity</th>
                  <th>Title</th>
                  <th>Credits Earned</th>
                </tr>
              </thead>
              <tbody>
                {approved.map((a) => (
                  <tr key={a.id}>
                    <td>{groupName(a, '—')}</td>
                    <td>
                      <span className="code-pill">{a.code || '—'}</span>
                      {activityName(a, '—', a.subject || a.title)}
                    </td>
                    <td>{a.title}</td>
                    <td>
                      <b>{a.aw ?? 0}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-msg">No credits earned yet.</p>
        )}
      </section>

      <ActivityDirectory />
    </>
  );
}

export function ApplyAppeal({ form, setField, files, setFiles, onSubmit }) {
  const { me, toast, busy } = usePortal();

  if ((me.sem || 0) < 3) {
    return (
      <section className="card">
        <h3>Submit Activity Appeal</h3>
        <p className="mu">CSU registration opens from Semester 3 for UG students.</p>
      </section>
    );
  }

  if ((me.credits || 0) >= MAX_CREDITS) {
    return (
      <section className="card">
        <h3>Degree CSU Requirement Completed</h3>
        <p className="mu">You have already achieved all 3.0 required CSU credits.</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h3>Submit Activity Appeal</h3>
      <p className="mu" style={{ marginTop: 0, fontSize: '13.5px' }}>
        Attach supporting proof (activity log, certificate, reflection — up to 5 files, 500 KB
        each). Refer to the CSU Activity Directory on your Dashboard for group codes and learning
        objectives.
      </p>
      <form onSubmit={onSubmit}>
        <div className="form-grid">
          <div>
            <label className="fl">Activity Group</label>
            <select
              className="f"
              value={form.g}
              onChange={(e) => {
                setField('g', Number(e.target.value));
                setField('c', 0);
              }}
            >
              {G.map((g, i) => (
                <option key={g[0]} value={i}>
                  {g[0]} (max {g[1]} cr / {g[2] === 'yr' ? 'year' : 'sem'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="fl">Component / Activity</label>
            <select
              className="f"
              value={form.c}
              onChange={(e) => setField('c', Number(e.target.value))}
            >
              {(G[form.g]?.[3] || []).map((c, i) => (
                <option key={c} value={i}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-grid">
          <div>
            <label className="fl">Engagement Hours (45 h = 1 credit)</label>
            <input
              className="f"
              type="number"
              min="1"
              value={form.hours}
              onChange={(e) => setField('hours', e.target.value)}
              placeholder="e.g. 23 or 45"
            />
          </div>
          <div>
            <label className="fl">Activity Title</label>
            <input
              className="f"
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="e.g. Smart India Hackathon"
            />
          </div>
        </div>
        <label className="fl">Description</label>
        <textarea
          className="f"
          rows={3}
          value={form.desc}
          onChange={(e) => setField('desc', e.target.value)}
          placeholder="Describe your participation, dates, and role"
        />
        <label className="fl">Attach supporting documents (max 5 files, 500 KB each)</label>
        <FilePicker files={files} setFiles={setFiles} toast={toast} />
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy === 'submit'}>
            {busy === 'submit' ? 'Submitting…' : 'Submit to Faculty Advisor'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function StudentAppeals() {
  const { myAppeals, openDocs } = usePortal();
  return (
    <section className="card">
      <h3>Credit Appeals ({myAppeals.length})</h3>
      {myAppeals.length ? (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Activity</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {myAppeals.map((a) => (
                <tr key={a.id}>
                  <td>
                    <span className="code-pill">{a.code || '—'}</span>
                    <b>{a.title}</b>
                    <div className="mu" style={{ fontSize: '12.5px', marginTop: '2px' }}>
                      {a.cr || ''} cr requested
                      {a.status === 'approved' ? ` · ${a.aw ?? 0} awarded` : ''}
                    </div>
                    {a.status === 'rejected' && a.reason && (
                      <div style={{ fontSize: '12.5px', color: '#6e3b26', marginTop: '4px' }}>
                        Reason: {a.reason}
                      </div>
                    )}
                  </td>
                  <td>{fmt(a.ts)}</td>
                  <td>
                    <StatusPill status={a.status} />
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
        <p className="empty-msg">No appeals submitted yet.</p>
      )}
    </section>
  );
}