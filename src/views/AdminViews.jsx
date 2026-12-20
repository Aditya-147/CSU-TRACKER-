import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, fmt, getCol } from '../constants.js';
import { usePortal } from '../PortalContext.js';

const EMPTY_FORM = { id: '', name: '', role: 'st', email: '', advisor: '', sem: '3', div: '' };
const ROLE_NAME = { st: 'Student', fa: 'Faculty Advisor', hod: 'HOD' };
const LIMIT = 100;

// HOD only: create / edit / deactivate accounts, reset passwords and reassign advisors.
export function HodUsers() {
  const { S, advisors, toast, reload, me } = usePortal();
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState('');
  const [secret, setSecret] = useState(null); // { id, password } shown once
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [mv, setMv] = useState({ from: '', to: '' });

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const activeAdvisors = advisors.filter((a) => !a.disabled);

  const rows = useMemo(() => {
    const q = text.trim().toLowerCase();
    return S.users.filter(
      (u) =>
        (!roleFilter || u.role === roleFilter) &&
        (!q || `${u.name} ${u.id} ${u.email || ''}`.toLowerCase().includes(q))
    );
  }, [S.users, text, roleFilter]);

  async function run(promise, okMsg) {
    try {
      const r = await promise;
      await reload();
      toast(okMsg, 'success');
      return r;
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await run(api('PATCH', `/api/users/${editing}`, form), 'Account updated.');
        cancel();
      } else {
        const r = await run(api('POST', '/api/users', form), 'Account created.');
        if (r?.tempPassword) {
          setSecret({ id: form.id, password: r.tempPassword });
          setForm(EMPTY_FORM);
        }
      }
    } finally {
      setSaving(false);
    }
  }

  function startEdit(u) {
    setEditing(u.id);
    setSecret(null);
    setForm({ id: u.id, name: u.name, role: u.role, email: u.email || '', advisor: u.advisor || '', sem: String(u.sem || 3), div: u.div || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function cancel() {
    setEditing('');
    setForm(EMPTY_FORM);
  }

  async function toggleActive(u) {
    const active = !!u.disabled;
    if (!active && !window.confirm(`Deactivate ${u.name}? They will be signed out and unable to log in.`)) return;
    await run(api('POST', `/api/users/${u.id}/status`, { active }), active ? 'Account activated.' : 'Account deactivated.');
  }

  async function resetPw(u) {
    if (!window.confirm(`Generate a new temporary password for ${u.name}?`)) return;
    const r = await run(api('POST', `/api/users/${u.id}/reset-password`), 'Temporary password generated.');
    if (r?.tempPassword) setSecret({ id: u.id, password: r.tempPassword });
  }

  async function reassign() {
    if (!mv.from || !mv.to) return toast('Select both advisors.', 'error');
    const r = await run(api('POST', '/api/users/reassign', mv), 'Students reassigned.');
    if (r) toast(`${r.moved} student(s) reassigned.`, 'success');
  }

  const isStudent = form.role === 'st';

  return (
    <>
      <section className="card">
        <h3>{editing ? `Edit Account — ${editing}` : 'Create Account'}</h3>

        {secret && (
          <div className="reg-box">
            <b>Temporary password for {secret.id}:</b>{' '}
            <span className="code-pill" style={{ fontSize: '14px' }}>{secret.password}</span>
            <div className="mu" style={{ fontSize: '12.5px', marginTop: '6px' }}>
              Shown only once. Share it securely — the user must change it at first login.
            </div>
          </div>
        )}

        <form onSubmit={submit}>
          <div className="form-grid">
            <div>
              <label className="fl">{isStudent ? 'SRN' : 'Staff ID'}</label>
              <input className="f" value={form.id} disabled={!!editing} onChange={(e) => set('id', e.target.value.trim())} placeholder="e.g. 01FE25BCS200" />
            </div>
            <div>
              <label className="fl">Full Name</label>
              <input className="f" value={form.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <div>
              <label className="fl">Role</label>
              <select className="f" value={form.role} disabled={!!editing} onChange={(e) => set('role', e.target.value)}>
                <option value="st">Student</option>
                <option value="fa">Faculty Advisor</option>
              </select>
            </div>
            <div>
              <label className="fl">Email {isStudent ? '(optional)' : '(login ID)'}</label>
              <input className="f" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
            </div>
            {isStudent && (
              <>
                <div>
                  <label className="fl">Faculty Advisor</label>
                  <select className="f" value={form.advisor} onChange={(e) => set('advisor', e.target.value)}>
                    <option value="">Select advisor…</option>
                    {activeAdvisors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="fl">Semester / Division</label>
                  <div className="act-row">
                    <input className="f" type="number" min="1" max="8" value={form.sem} onChange={(e) => set('sem', e.target.value)} style={{ maxWidth: '90px' }} />
                    <input className="f" value={form.div} maxLength={2} onChange={(e) => set('div', e.target.value)} placeholder="Div" style={{ maxWidth: '90px' }} />
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="form-actions">
            <button type="submit" className="btn" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Account'}
            </button>
            {editing && (
              <button type="button" className="btn outline" onClick={cancel}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="card">
        <h3>Reassign Advisor’s Students</h3>
        <div className="filter-bar">
          <select className="f" value={mv.from} onChange={(e) => setMv({ ...mv, from: e.target.value })}>
            <option value="">From advisor…</option>
            {advisors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="f" value={mv.to} onChange={(e) => setMv({ ...mv, to: e.target.value })}>
            <option value="">To advisor…</option>
            {activeAdvisors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <button className="btn sm" onClick={reassign}>
            Move all students
          </button>
        </div>
        <p className="mu" style={{ fontSize: '12.5px', margin: 0 }}>
          Pending appeals move with the students. An advisor can be deactivated once no active students remain.
        </p>
      </section>

      <section className="card">
        <h3>Accounts ({rows.length})</h3>
        <div className="filter-bar">
          <input className="f filter-search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search name, ID or email…" />
          <select className="f" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All roles</option>
            <option value="st">Students</option>
            <option value="fa">Faculty Advisors</option>
            <option value="hod">HOD</option>
          </select>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>ID</th>
                <th>Role</th>
                <th>Advisor / Email</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, LIMIT).map((u) => (
                <tr key={u.id}>
                  <td><b>{u.name}</b></td>
                  <td><span className="code-pill">{u.id}</span></td>
                  <td>{ROLE_NAME[u.role]}</td>
                  <td>{u.role === 'st' ? S.users.find((a) => a.id === u.advisor)?.name || u.advisor || '—' : u.email || '—'}</td>
                  <td>
                    <span className={`status-pill ${u.disabled ? 'rejected' : 'approved'}`}>{u.disabled ? 'Deactivated' : 'Active'}</span>
                  </td>
                  <td>
                    {u.role !== 'hod' && (
                      <div className="act-row">
                        <button className="btn outline sm" onClick={() => startEdit(u)}>Edit</button>
                        <button className="btn outline sm" onClick={() => resetPw(u)}>Reset Password</button>
                        {u.id !== me.id && (
                          <button className={`btn sm ${u.disabled ? 'green' : 'danger'}`} onClick={() => toggleActive(u)}>
                            {u.disabled ? 'Activate' : 'Deactivate'}
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > LIMIT && <p className="mu" style={{ fontSize: '12.5px' }}>Showing the first {LIMIT}. Use search to narrow down.</p>}
      </section>
    </>
  );
}

// HOD only: read-only audit trail and credit history (nobody can edit or delete these entries).
export function HodAudit() {
  const { nameOf, toast } = usePortal();
  const [view, setView] = useState('audit');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    getCol(view)
      .then((d) => setRows(d.sort((a, b) => b.ts - a.ts)))
      .catch((e) => toast(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [view, toast]);
  useEffect(load, [load]);

  const shown = useMemo(() => {
    const q = text.trim().toLowerCase();
    const list = q
      ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q) || `${nameOf(r.by)} ${nameOf(r.sid || '')}`.toLowerCase().includes(q))
      : rows;
    return list.slice(0, 200);
  }, [rows, text, nameOf]);

  return (
    <section className="card">
      <div className="card-head">
        <h3>{view === 'audit' ? 'Audit History' : 'Credit History'}</h3>
        <div className="act-row">
          <button className={`btn sm ${view === 'audit' ? '' : 'outline'}`} onClick={() => setView('audit')}>Audit log</button>
          <button className={`btn sm ${view === 'ledger' ? '' : 'outline'}`} onClick={() => setView('ledger')}>Credit history</button>
          <button className="btn outline sm" onClick={load}>Refresh</button>
        </div>
      </div>
      <div className="filter-bar">
        <input className="f filter-search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search user, action, student, reason…" />
        <span className="filter-count">Showing {shown.length} of {rows.length} (latest first)</span>
      </div>
      {loading ? (
        <p className="mu">Loading…</p>
      ) : !shown.length ? (
        <p className="empty-msg">No entries.</p>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            {view === 'audit' ? (
              <>
                <thead>
                  <tr><th>When</th><th>User</th><th>Action</th><th>Record</th><th>Detail</th></tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id}>
                      <td>{fmt(r.ts)}</td>
                      <td><b>{nameOf(r.by)}</b><div className="mu" style={{ fontSize: '12px' }}>{r.by}</div></td>
                      <td><span className="code-pill">{r.action}</span></td>
                      <td className="mu">{r.target}</td>
                      <td>{r.detail || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr><th>When</th><th>Student</th><th>Credits</th><th>Action</th><th>By</th><th>Reason</th><th>Balance</th></tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id}>
                      <td>{fmt(r.ts)}</td>
                      <td><b>{nameOf(r.sid)}</b><div className="mu" style={{ fontSize: '12px' }}>{r.sid}</div></td>
                      <td><b>{r.amount > 0 ? `+${r.amount}` : r.amount}</b></td>
                      <td><span className="code-pill">{r.action}</span></td>
                      <td>{nameOf(r.by)}</td>
                      <td>{r.reason || '—'}</td>
                      <td>{r.balanceAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </div>
      )}
    </section>
  );
}
