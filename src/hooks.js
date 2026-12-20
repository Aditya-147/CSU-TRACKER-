import { useCallback, useEffect, useRef, useState } from 'react';
import { api, cleanText, getCol } from './constants.js';

export function useToast() {
  const [msg, setMsg] = useState(null);
  const timer = useRef(null);
  // kind: 'info' (default) | 'success' | 'error'
  const toast = useCallback((m, kind = 'info') => {
    setMsg({ text: m, kind });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 4500);
  }, []);
  return [msg, toast];
}

// Form state that lives in the parent so drafts survive switching tabs.
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const setField = useCallback((k, v) => setValues((p) => ({ ...p, [k]: v })), []);
  const reset = useCallback(() => setValues(initial), [initial]);
  return [values, setField, reset];
}

// Calls onTimeout after `ms` without mouse / keyboard / click activity while `active`.
export function useIdleLogout(active, onTimeout, ms = 600000) {
  const cb = useRef(onTimeout);
  cb.current = onTimeout;
  useEffect(() => {
    if (!active) return;
    let t;
    const reset = () => {
      clearTimeout(t);
      t = setTimeout(() => cb.current(), ms);
    };
    const evs = ['mousemove', 'keydown', 'click'];
    evs.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(t);
      evs.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [active, ms]);
}

// Initial load + server-sent-event refresh of changed collections while logged in.
export function useLiveCollections(meId, loadAll, setS, setMe, toast) {
  useEffect(() => {
    if (!meId) return;
    let active = true;
    loadAll().catch((e) => toast(e.message));

    const es = new EventSource('/api/stream');
    es.onmessage = (e) => {
      if (!active) return;
      try {
        const { col } = JSON.parse(e.data);
        if (!col) return;
        getCol(col)
          .then((docs) => {
            if (!active) return;
            setS((prev) => ({ ...prev, [col]: docs }));
            if (col === 'users') setMe((prev) => (prev ? docs.find((u) => u.id === prev.id) || prev : null));
          })
          .catch(() => {});
      } catch {}
    };
    return () => {
      active = false;
      es.close();
    };
  }, [meId, loadAll, setS, setMe, toast]);
}

// Pops up notifications that arrive after login (zero-credit alerts are shown separately).
export function useNotifPopups(me, notifs, setAlertPopup) {
  const loginTime = useRef(0);
  const seen = useRef(new Set());

  useEffect(() => {
    if (!me) return;
    for (const n of notifs) {
      if (n.to !== me.id || n.ts <= loginTime.current || seen.current.has(n.id)) continue;
      seen.current.add(n.id);
      if (n.kind !== 'zero') {
        setAlertPopup({ title: 'New Announcement / Update', message: cleanText(n.text), warn: false });
      }
    }
  }, [notifs, me, setAlertPopup]);

  return useCallback(() => {
    loginTime.current = Date.now();
    seen.current = new Set();
  }, []);
}

// Zero-credit / zero-application alerts for Faculty Advisors and Students (never HOD).
export function useZeroAlerts({ me, usersCount, notifs, zeroStudents, studentZero, setAlertPopup }) {
  const checked = useRef(false);

  useEffect(() => {
    if (!me || checked.current || !usersCount) return;
    if (me.role === 'hod') {
      checked.current = true;
      return;
    }
    // The server creates (and de-duplicates) the reminder notifications itself.
    const sendZero = (sid) => api('POST', '/api/zero-alert', { sid }).catch(() => {});

    if (me.role === 'fa' && zeroStudents.length > 0) {
      checked.current = true;
      (async () => {
        for (const u of zeroStudents) await sendZero(u.id);
      })();
      setAlertPopup({
        warn: true,
        title:
          zeroStudents.length === 1
            ? '1 Student Has No Credits or Appeals'
            : `${zeroStudents.length} Students Have No Credits or Appeals`,
        message:
          'The following student(s) under your advisory have not achieved or applied for any CSU credits in their current semester. Please follow up with them.',
        list: zeroStudents,
        primaryLabel: 'View Assigned Students',
        targetTab: 'students'
      });
    } else if (me.role === 'st' && studentZero) {
      checked.current = true;
      sendZero(me.id);
      setAlertPopup({
        warn: true,
        title: `No CSU Credits in Semester ${me.sem}`,
        message: `You have not achieved or applied for any CSU credits in Semester ${me.sem} yet. Review the CSU Activity Directory and submit an appeal to earn your mandatory credits.`,
        primaryLabel: 'Submit Appeal',
        targetTab: 'apply'
      });
    } else {
      checked.current = true;
    }
  }, [me, usersCount, notifs, zeroStudents, studentZero, setAlertPopup]);

  return useCallback(() => {
    checked.current = false;
  }, []);
}

