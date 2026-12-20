import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CATS,
  api,
  cleanText,
  getCol,
  groupBy,
  hasNoCreditsOrApplications,
  indexApplied
} from './constants.js';
import { useForm, useIdleLogout, useLiveCollections, useNotifPopups, useToast, useZeroAlerts } from './hooks.js';
import { PortalContext } from './PortalContext.js';
import { validateAppealSubmission } from './validation.js';
import LoginPage from './components/LoginPage.jsx';
import { Icon, KleLogo } from './components/Icons.jsx';
import { AlertPopup, AnnouncementsModal, DocsModal, RejectModal, StudentDetailModal } from './components/Modals.jsx';
import { StudentAppeals, StudentDashboard, ApplyAppeal } from './views/StudentViews.jsx';
import { FaAppeals, FaDashboard, FaStudents } from './views/FaViews.jsx';
import { HodApprovals, HodDashboard, HodFaculty } from './views/HodViews.jsx';
import { EventsView, SettingsView } from './views/SharedViews.jsx';
import { HodAudit, HodUsers } from './views/AdminViews.jsx';

const EMPTY = { users: [], appeals: [], notifs: [], events: [] };
const APPEAL_FORM = { g: 0, c: 0, hours: '', title: '', desc: '' };
const EVENT_FORM = { title: '', cat: CATS[0], date: '' };
const PASSWORD_FORM = { cur: '', next: '', confirm: '' };

const ROLE_LABEL = { st: 'Student', fa: 'Faculty Advisor', hod: 'Head of Department' };
const NAV = {
  st: [
    ['dashboard', 'Dashboard', Icon.Dashboard],
    ['apply', 'Submit Appeal', Icon.Submit],
    ['appeals', 'Credit Appeals', Icon.Appeals],
    ['events', 'University Events', Icon.Events],
    ['settings', 'Account Settings', Icon.Settings]
  ],
  fa: [
    ['dashboard', 'Dashboard', Icon.Dashboard],
    ['appeals', 'Appeal Verification', Icon.Appeals],
    ['students', 'Assigned Students', Icon.Users],
    ['events', 'University Events', Icon.Events],
    ['settings', 'Account Settings', Icon.Settings]
  ],
  hod: [
    ['dashboard', 'Dashboard', Icon.Dashboard],
    ['appeals', 'Credit Approvals', Icon.Appeals],
    ['faculty', 'Faculty Advisors', Icon.Users],
    ['users', 'Manage Accounts', Icon.Settings],
    ['audit', 'Audit & Credit History', Icon.Appeals],
    ['events', 'University Events', Icon.Events],
    ['settings', 'Account Settings', Icon.Settings]
  ]
};

export default function App() {
  const [serverError, setServerError] = useState('');
  const [me, setMe] = useState(null);
  const [S, setS] = useState(EMPTY);
  const [tab, setTab] = useState('dashboard');
  const [toastMsg, toast] = useToast();
  const [busy, setBusy] = useState(''); // id of the action in progress (disables its buttons)

  // Modals & alerts
  const [docsTarget, setDocsTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [viewStudentId, setViewStudentId] = useState(null);
  const [showAnnouncements, setShowAnnouncements] = useState(false);
  const [alertPopup, setAlertPopup] = useState(null);

  // Forms live here so drafts survive switching tabs
  const [appealForm, setAppealField, resetAppealForm] = useForm(APPEAL_FORM);
  const [pendFiles, setPendFiles] = useState([]);
  const [eventForm, setEventField] = useForm(EVENT_FORM);
  const [evFiles, setEvFiles] = useState([]);
  const [pwForm, setPwField, resetPwForm] = useForm(PASSWORD_FORM);

  // HOD filters & drill-down
  const [selFA, setSelFA] = useState('');
  const [viewFA, setViewFA] = useState('');
  const [viewFAMode, setViewFAMode] = useState('all');

  // ---------- derived data ----------
  const byId = useMemo(() => new Map(S.users.map((u) => [u.id, u])), [S.users]);
  const nameOf = useCallback((id) => byId.get(id)?.name || id, [byId]);
  const appliedIdx = useMemo(() => indexApplied(S.appeals), [S.appeals]);
  const advisors = useMemo(() => S.users.filter((u) => u.role === 'fa'), [S.users]);
  const studentsByAdvisor = useMemo(
    () => groupBy(S.users.filter((u) => u.role === 'st'), (u) => u.advisor),
    [S.users]
  );

  const faStudents = useMemo(
    () => (me?.role === 'fa' ? studentsByAdvisor.get(me.id) || [] : []),
    [me, studentsByAdvisor]
  );
  const zeroStudents = useMemo(
    () => faStudents.filter((u) => hasNoCreditsOrApplications(u, appliedIdx)),
    [faStudents, appliedIdx]
  );
  const zeroIds = useMemo(() => new Set(zeroStudents.map((u) => u.id)), [zeroStudents]);
  const studentZero = useMemo(
    () => me?.role === 'st' && hasNoCreditsOrApplications(me, appliedIdx),
    [me, appliedIdx]
  );

  const myAppeals = useMemo(
    () => (me ? S.appeals.filter((a) => a.sid === me.id).sort((a, b) => b.ts - a.ts) : []),
    [me, S.appeals]
  );
  const faAppeals = useMemo(
    () =>
      me
        ? S.appeals
            .filter((a) => a.advisor === me.id)
            .sort((a, b) => (b.status === 'advisor') - (a.status === 'advisor') || b.ts - a.ts)
        : [],
    [me, S.appeals]
  );
  const hodAppeals = useMemo(
    () =>
      S.appeals
        .filter(
          (a) =>
            (!selFA || a.advisor === selFA) &&
            a.status !== 'advisor' &&
            !(a.status === 'rejected' && !a.fwd)
        )
        .sort((a, b) => (b.status === 'hod') - (a.status === 'hod') || b.ts - a.ts),
    [S.appeals, selFA]
  );

  // Combined announcements feed (events + personal notifications)
  const feed = useMemo(() => {
    if (!me) return [];
    const evItems = S.events.map((e) => ({
      id: 'ev_' + e.id,
      eventId: e.id,
      filesCount: e.filesCount || 0,
      badge: e.cat,
      title: e.title,
      sub: e.date || '',
      ts: e.ts
    }));
    const notifItems = S.notifs
      .filter((n) => n.to === me.id)
      .map((n) => ({
        id: 'nt_' + n.id,
        badge: n.kind === 'zero' ? 'Credit Alert' : 'Update',
        title: cleanText(n.text),
        sub: '',
        ts: n.ts
      }));
    return [...evItems, ...notifItems].sort((a, b) => b.ts - a.ts);
  }, [S.events, S.notifs, me]);

  const unreadCount = useMemo(() => {
    if (!me) return 0;
    const seen = me.seen || 0;
    return S.notifs.filter((n) => n.to === me.id && !n.read && n.ts > seen).length;
  }, [S.notifs, me]);

  const pendingBadge = useMemo(() => {
    if (me?.role === 'fa') return faAppeals.filter((a) => a.status === 'advisor').length;
    if (me?.role === 'hod') return S.appeals.filter((a) => a.status === 'hod').length;
    return 0;
  }, [me, faAppeals, S.appeals]);

  // ---------- data loading, live updates, alerts ----------
  useEffect(() => {
    api('GET', '/api/health')
      .then(async () => {
        try {
          // the server decides who is signed in (HttpOnly session cookie)
          const { user } = await api('GET', '/api/me');
          setMe(user);
        } catch {}
      })
      .catch(() =>
        setServerError('Backend server unreachable — run "npm run server" on port 3000.')
      );
  }, []);

  const loadAll = useCallback(async () => {
    const [users, appeals, notifs, events] = await Promise.all(
      ['users', 'appeals', 'notifs', 'events'].map(getCol)
    );
    setS({ users, appeals, notifs, events });
    setMe((prev) => (prev ? users.find((u) => u.id === prev.id) || prev : null));
  }, []);

  useLiveCollections(me?.id, loadAll, setS, setMe, toast);
  const resetNotifTracking = useNotifPopups(me, S.notifs, setAlertPopup);
  const resetZeroCheck = useZeroAlerts({
    me,
    usersCount: S.users.length,
    notifs: S.notifs,
    zeroStudents,
    studentZero,
    setAlertPopup
  });

  const logout = useCallback(() => {
    api('POST', '/api/logout').catch(() => {});
    setMe(null);
    setS(EMPTY);
    setTab('dashboard');
    setDocsTarget(null);
    setRejectTarget(null);
    setViewStudentId(null);
    setShowAnnouncements(false);
    setAlertPopup(null);
    setPendFiles([]);
    setEvFiles([]);
    setSelFA('');
    setViewFA('');
    resetPwForm();
    resetZeroCheck();
  }, [resetPwForm, resetZeroCheck]);

  useIdleLogout(!!me, () => {
    logout();
    toast('Signed out after 10 minutes of inactivity.');
  });

  // Server says the session is gone (expired / signed out elsewhere / account deactivated)
  useEffect(() => {
    const onUnauthorized = () => {
      if (!me) return;
      logout();
      toast('Your session has expired. Please sign in again.', 'error');
    };
    window.addEventListener('kle-unauthorized', onUnauthorized);
    return () => window.removeEventListener('kle-unauthorized', onUnauthorized);
  }, [me, logout, toast]);

  function handleLogin(user) {
    resetNotifTracking();
    resetZeroCheck();
    setMe(user);
    if (user.mustChange) {
      setTab('settings');
      toast('Please set a new password to replace your temporary one.');
    } else {
      setTab('dashboard');
    }
  }

  function openAnnouncements() {
    setShowAnnouncements(true);
    api('POST', '/api/notifs/read').catch(() => {});
  }

  // ---------- actions ----------
  async function handleSubmitAppeal(e) {
    e.preventDefault();
    const { g, c, hours, title, desc } = appealForm;
    const validationErr = validateAppealSubmission({
      g,
      c,
      hours,
      title,
      desc,
      files: pendFiles,
      me,
      appeals: S.appeals
    });
    if (validationErr) return toast(validationErr, 'error');

    setBusy('submit');
    toast('Submitting appeal…');
    try {
      // The server re-validates everything and computes the credit itself.
      await api('POST', '/api/appeals', { g, c, hours: Number(hours), title, desc, files: pendFiles });
      resetAppealForm();
      setPendFiles([]);
      await loadAll();
      setTab('appeals');
      toast('Appeal submitted to your faculty advisor.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function handleDecision(appeal, role, ok, reason = '') {
    if (busy) return;
    setBusy(appeal.id);
    try {
      // One server call: decision + credit award + notification + history are saved together.
      const r = await api('POST', `/api/appeals/${appeal.id}/decision`, {
        decision: ok ? 'approve' : 'reject',
        reason
      });
      await loadAll();
      if (r.already) toast('This appeal was already approved — no credit was added twice.');
      else toast(ok ? 'Appeal approved.' : 'Appeal rejected.', 'success');
    } catch (err) {
      await loadAll().catch(() => {});
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function handlePostEvent(e) {
    e.preventDefault();
    if (!eventForm.title.trim()) return toast('Enter an event title.', 'error');
    setBusy('event');
    toast('Publishing event…');
    try {
      await api('POST', '/api/events', {
        title: eventForm.title,
        cat: eventForm.cat,
        date: eventForm.date,
        files: evFiles
      });
      setEventField('title', '');
      setEventField('date', '');
      setEvFiles([]);
      await loadAll();
      toast('Event posted.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function runEventAction(promise, okMsg) {
    try {
      await promise;
      await loadAll();
      toast(okMsg, 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const handleDeleteEvent = (id) => runEventAction(api('DELETE', `/api/events/${id}`), 'Event deleted.');
  const handleEditEvent = (id, data) => runEventAction(api('PATCH', `/api/events/${id}`, data), 'Event updated.');
  const handleArchiveEvent = (id, archived) =>
    runEventAction(api('POST', `/api/events/${id}/archive`, { archived }), archived ? 'Event archived.' : 'Event restored.');

  async function handleChangePassword(e) {
    e.preventDefault();
    const { cur, next, confirm } = pwForm;
    if (!cur || !next || !confirm) return toast('Fill current password, new password, and confirm password.', 'error');
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) {
      return toast('New password must be at least 8 characters with letters and digits.', 'error');
    }
    if (next !== confirm) return toast('New password and confirm password do not match.', 'error');
    setBusy('password');
    try {
      await api('POST', '/api/change-password', { curPw: cur, newPw: next });
      resetPwForm();
      setMe((prev) => (prev ? { ...prev, mustChange: false } : prev));
      toast('Password updated successfully.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  }

  // ---------- render ----------
  if (!me) {
    return (
      <>
        <LoginPage onLogin={handleLogin} serverError={serverError} />
        {toastMsg && <div className={`toast ${toastMsg.kind}`}>{toastMsg.text}</div>}
      </>
    );
  }

  const ctx = {
    me,
    S,
    byId,
    nameOf,
    advisors,
    studentsByAdvisor,
    faStudents,
    zeroStudents,
    zeroIds,
    studentZero,
    myAppeals,
    faAppeals,
    hodAppeals,
    feed,
    selFA,
    setSelFA,
    viewFA,
    setViewFA,
    viewFAMode,
    setViewFAMode,
    roleLabel: ROLE_LABEL[me.role],
    toast,
    busy,
    reload: loadAll,
    go: setTab,
    openAnnouncements,
    openDocs: (col, id) => setDocsTarget({ col, id }),
    openStudent: setViewStudentId,
    openReject: (appeal, role) => setRejectTarget({ appeal, role }),
    decide: handleDecision
  };

  const { role } = me;

  function renderContent() {
    if (tab === 'dashboard') {
      return role === 'st' ? <StudentDashboard /> : role === 'fa' ? <FaDashboard /> : <HodDashboard />;
    }
    if (tab === 'apply' && role === 'st') {
      return (
        <ApplyAppeal
          form={appealForm}
          setField={setAppealField}
          files={pendFiles}
          setFiles={setPendFiles}
          onSubmit={handleSubmitAppeal}
        />
      );
    }
    if (tab === 'appeals') {
      return role === 'st' ? <StudentAppeals /> : role === 'fa' ? <FaAppeals /> : <HodApprovals />;
    }
    if (tab === 'students' && role === 'fa') return <FaStudents />;
    if (tab === 'faculty' && role === 'hod') return <HodFaculty />;
    if (tab === 'users' && role === 'hod') return <HodUsers />;
    if (tab === 'audit' && role === 'hod') return <HodAudit />;
    if (tab === 'events') {
      return (
        <EventsView
          form={eventForm}
          setField={setEventField}
          files={evFiles}
          setFiles={setEvFiles}
          onPost={handlePostEvent}
          onDelete={handleDeleteEvent}
          onEdit={handleEditEvent}
          onArchive={handleArchiveEvent}
        />
      );
    }
    return <SettingsView form={pwForm} setField={setPwField} onSubmit={handleChangePassword} />;
  }

  const studentModal = viewStudentId ? byId.get(viewStudentId) : null;
  const docsAppeal =
    docsTarget?.col === 'appeals'
      ? S.appeals.find((a) => a.id === docsTarget.id) || null
      : null;

  return (
    <PortalContext.Provider value={ctx}>
      <div className="portal-shell">
        <aside className="sidebar">
          <div className="sidebar-brand">
            <KleLogo size={56} />
            <span>KLE Technological University</span>
          </div>

          <nav className="sidebar-nav">
            {NAV[role].map(([id, label, NavIcon]) => (
              <button
                key={id}
                className={`nav-item ${tab === id ? 'active' : ''}`}
                onClick={() => {
                  setTab(id);
                  if (id !== 'faculty') {
                    setViewFA('');
                    setViewFAMode('all');
                  }
                }}
              >
                <span className="nav-item-label">
                  <NavIcon />
                  <span>{label}</span>
                </span>
                {id === 'appeals' && pendingBadge > 0 && <span className="nav-badge">{pendingBadge}</span>}
              </button>
            ))}
          </nav>

          <div className="sidebar-footer">
            <button className="nav-item" onClick={logout}>
              <span className="nav-item-label">
                <Icon.Logout />
                <span>Logout</span>
              </span>
            </button>
          </div>
        </aside>

        <div className="main-wrap">
          <header className="topbar">
            <div className="topbar-left">
              <b>KLE Technological University · Activity Credit Portal</b>
              <span>{me.dept || 'Computer Science & Engineering'}</span>
            </div>

            <div className="topbar-actions">
              <button
                type="button"
                className="bell-btn"
                onClick={openAnnouncements}
                title="View Announcements & Alerts"
                aria-label="View Announcements"
              >
                <Icon.Bell />
                {unreadCount > 0 && <span className="bell-dot">{unreadCount}</span>}
              </button>

              <div className="user-pill">
                <div className="avatar-circle">{me.name?.charAt(0)?.toUpperCase() || 'U'}</div>
                <div className="user-meta">
                  <b>{me.name}</b>
                  <small>{ctx.roleLabel}</small>
                </div>
              </div>
            </div>
          </header>

          <main className="page-body" key={tab}>{renderContent()}</main>
        </div>

        {studentModal && (
          <StudentDetailModal
            student={studentModal}
            appeals={S.appeals}
            users={S.users}
            me={me}
            onClose={() => setViewStudentId(null)}
            onOpenDocs={ctx.openDocs}
            onSaved={loadAll}
            toast={toast}
          />
        )}

        {showAnnouncements && (
          <AnnouncementsModal
            items={feed}
            onOpenDocs={ctx.openDocs}
            onClose={() => setShowAnnouncements(false)}
          />
        )}

        {docsTarget && (
          <DocsModal
            target={docsTarget}
            appeal={docsAppeal}
            studentName={docsAppeal ? nameOf(docsAppeal.sid) : ''}
            advisorName={docsAppeal ? nameOf(docsAppeal.advisor) : ''}
            onClose={() => setDocsTarget(null)}
          />
        )}

        {rejectTarget && (
          <RejectModal
            target={rejectTarget}
            studentName={nameOf(rejectTarget.appeal.sid)}
            onConfirm={handleDecision}
            onClose={() => setRejectTarget(null)}
            toast={toast}
          />
        )}

        <AlertPopup alert={alertPopup} onClose={() => setAlertPopup(null)} onNavigate={setTab} />

        {toastMsg && <div className={`toast ${toastMsg.kind}`}>{toastMsg.text}</div>}
      </div>
    </PortalContext.Provider>
  );
}