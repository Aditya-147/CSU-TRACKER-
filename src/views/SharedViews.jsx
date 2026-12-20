import React, { useMemo, useState } from 'react';
import { CATS } from '../constants.js';
import { FilePicker } from '../components/Common.jsx';
import { usePortal } from '../PortalContext.js';

export function EventsView({ form, setField, files, setFiles, onPost, onDelete, onEdit, onArchive }) {
  const { me, S, openDocs, toast, busy } = usePortal();
  const [showArchived, setShowArchived] = useState(false);
  const [editId, setEditId] = useState('');
  const [draft, setDraft] = useState({ title: '', cat: CATS[0], date: '' });
  const events = useMemo(
    () => [...S.events].filter((e) => showArchived || !e.archived).sort((a, b) => b.ts - a.ts),
    [S.events, showArchived]
  );
  const showDeleteCol = me.role !== 'st';
  const canManage = (ev) => ev.by === me.id || me.role === 'hod';

  function startEdit(ev) {
    setEditId(ev.id);
    setDraft({ title: ev.title, cat: ev.cat, date: ev.date || '' });
  }
  async function saveEdit() {
    if (!draft.title.trim()) return toast('Enter an event title.', 'error');
    await onEdit(editId, draft);
    setEditId('');
  }

  return (
    <>
      {me.role !== 'st' && (
        <section className="card">
          <h3>Post an Event / Announcement</h3>
          <form onSubmit={onPost}>
            <div className="form-grid">
              <div>
                <label className="fl">Event Title</label>
                <input
                  className="f"
                  value={form.title}
                  onChange={(e) => setField('title', e.target.value)}
                  placeholder="e.g. National Robotics Hackathon"
                />
              </div>
              <div>
                <label className="fl">Activity Category</label>
                <select
                  className="f"
                  value={form.cat}
                  onChange={(e) => setField('cat', e.target.value)}
                >
                  {CATS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <label className="fl">Date / Venue / Details</label>
            <input
              className="f"
              value={form.date}
              onChange={(e) => setField('date', e.target.value)}
              placeholder="Date, venue, registration link or instructions"
            />
            <label className="fl">Attach event posters / documents (max 5 files, 500 KB each)</label>
            <FilePicker files={files} setFiles={setFiles} toast={toast} />
            <div className="form-actions">
              <button type="submit" className="btn" disabled={busy === 'event'}>
                {busy === 'event' ? 'Publishing…' : 'Publish Event Announcement'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h3>University Events ({events.length})</h3>
          {me.role !== 'st' && (
            <label className="filter-count" style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
              <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
              Show archived
            </label>
          )}
        </div>
        {events.length ? (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Details</th>
                  <th>Documents</th>
                  {showDeleteCol && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {events.map((ev) =>
                  editId === ev.id ? (
                    <tr key={ev.id}>
                      <td>
                        <input className="f" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                      </td>
                      <td>
                        <select className="f" value={draft.cat} onChange={(e) => setDraft({ ...draft, cat: e.target.value })}>
                          {CATS.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input className="f" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
                      </td>
                      <td />
                      <td>
                        <div className="act-row">
                          <button className="btn green sm" onClick={saveEdit}>
                            Save
                          </button>
                          <button className="btn outline sm" onClick={() => setEditId('')}>
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <tr key={ev.id} style={ev.archived ? { opacity: 0.6 } : undefined}>
                      <td>
                        <b>{ev.title}</b>
                        {ev.archived && <span className="pill" style={{ marginLeft: '8px' }}>Archived</span>}
                      </td>
                      <td>{ev.cat}</td>
                      <td>{ev.date || '—'}</td>
                      <td>
                        {ev.filesCount ? (
                          <button className="btn outline sm" onClick={() => openDocs('events', ev.id)}>
                            View ({ev.filesCount})
                          </button>
                        ) : (
                          <span className="mu">None</span>
                        )}
                      </td>
                      {showDeleteCol && (
                        <td>
                          {canManage(ev) && (
                            <div className="act-row">
                              <button className="btn outline sm" onClick={() => startEdit(ev)}>
                                Edit
                              </button>
                              <button className="btn outline sm" onClick={() => onArchive(ev.id, !ev.archived)}>
                                {ev.archived ? 'Restore' : 'Archive'}
                              </button>
                              <button
                                className="btn danger sm"
                                onClick={() => window.confirm('Delete this event permanently?') && onDelete(ev.id)}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-msg">No events posted yet.</p>
        )}
      </section>
    </>
  );
}

const PASSWORD_FIELDS = [
  ['cur', 'Current Password', 'Enter current password'],
  ['next', 'New Password (min 8 characters, letters + digits)', 'Enter new password'],
  ['confirm', 'Confirm New Password', 'Re-enter new password']
];

export function SettingsView({ form, setField, onSubmit }) {
  const { me, roleLabel, busy } = usePortal();
  return (
    <div className="dash-grid">
      <section className="card">
        <h3>Account Profile</h3>
        <div className="profile-grid">
          <div className="profile-item">
            <span>Name</span>
            <b>{me.name}</b>
          </div>
          <div className="profile-item">
            <span>{me.role === 'st' ? 'SRN' : 'Staff ID'}</span>
            <b>{me.id}</b>
          </div>
          <div className="profile-item">
            <span>Role</span>
            <b>{roleLabel}</b>
          </div>
          <div className="profile-item">
            <span>Department</span>
            <b>{me.dept || '—'}</b>
          </div>
          {me.email && (
            <div className="profile-item">
              <span>Gmail / Email</span>
              <b>{me.email}</b>
            </div>
          )}
          {me.role === 'st' && (
            <div className="profile-item">
              <span>Semester / Division</span>
              <b>
                {me.sem} / {me.div}
              </b>
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <h3>Change Password</h3>
        {me.mustChange && (
          <p className="inline-err" style={{ width: 'auto', marginBottom: '12px' }}>
            You are using a temporary password. Please set a new one now.
          </p>
        )}
        <form onSubmit={onSubmit}>
          {PASSWORD_FIELDS.map(([key, label, placeholder]) => (
            <React.Fragment key={key}>
              <label className="fl">{label}</label>
              <input
                className="f"
                type="password"
                value={form[key]}
                onChange={(e) => setField(key, e.target.value)}
                placeholder={placeholder}
              />
            </React.Fragment>
          ))}
          <button type="submit" className="btn" disabled={busy === 'password'}>
            {busy === 'password' ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      </section>
    </div>
  );
}
