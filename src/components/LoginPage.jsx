import React, { useEffect, useRef, useState } from 'react';
import { api } from '../constants.js';
import { Icon } from './Icons.jsx';

export default function LoginPage({ onLogin, serverError }) {
  const [identifier, setIdentifier] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [cap, setCap] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef(null);
  const lockRef = useRef({ n: 0, until: 0 });

  function newCap() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const chars = 'ABDEFGHJLMNQRTYabdefghjmnqrty23456789';
    let generated = '';

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 146, 44);

    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = '#a89687';
      ctx.beginPath();
      ctx.moveTo(Math.random() * 146, Math.random() * 44);
      ctx.lineTo(Math.random() * 146, Math.random() * 44);
      ctx.stroke();
    }

    for (let i = 0; i < 5; i++) {
      const rand = globalThis.crypto?.getRandomValues
        ? globalThis.crypto.getRandomValues(new Uint8Array(1))[0]
        : Math.floor(Math.random() * 256);
      const ch = chars[rand % chars.length];
      generated += ch;
      ctx.save();
      ctx.translate(15 + i * 26, 31);
      ctx.rotate((Math.random() - 0.5) * 0.48);
      ctx.font = 'italic 26px Georgia, serif';
      ctx.fillStyle = '#3b2214';
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }

    setCap(generated);
  }

  useEffect(() => {
    newCap();
  }, []);

  function fail(msg) {
    const lock = lockRef.current;
    lock.n += 1;
    let message = msg;
    if (lock.n >= 5) {
      lock.until = Date.now() + 60000;
      lock.n = 0;
      message = 'Too many attempts. Locked for 60 seconds.';
    }
    newCap();
    setCode('');
    setErr(message);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (serverError) return setErr(serverError);

    const now = Date.now();
    if (now < lockRef.current.until) {
      return setErr(
        `Locked. Try again in ${Math.ceil((lockRef.current.until - now) / 1000)}s`
      );
    }

    if (!identifier.trim() || !pw) {
      return setErr('Enter SRN / Gmail and password');
    }

    if (code.trim() !== cap) {
      return fail('Incorrect security code');
    }

    setBusy(true);
    setErr('');
    try {
      const res = await api('POST', '/api/login', {
        identifier: identifier.trim(),
        pw
      });
      lockRef.current.n = 0;
      onLogin(res.user);
    } catch (error) {
      fail(error.message || 'Invalid credentials');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-card-wrap">
        <section className="login-left">
          <img
            src="/images/kle-campus-login.png"
            alt="KLE Technological University Campus"
            className="login-photo"
          />
          <div className="login-left-overlay" />
          <div className="login-left-content">
            <div className="login-accent-line" />
            <h1>Activity Credit Portal</h1>
            <p>
              Credited Student Driven Ungraded (CSU) credit tracking, activity
              appeals, faculty verification, and official university updates.
            </p>
          </div>
        </section>

        <section className="login-right">
          <div className="login-brand-row">
            <div className="login-brand">KLE Technological University</div>
          </div>
          <h2 className="login-title">Login</h2>

          {serverError && <p className="login-error">{serverError}</p>}

          <form onSubmit={handleSubmit}>
            <label className="login-label" htmlFor="login-id">
              SRN / Gmail
            </label>
            <input
              id="login-id"
              className="login-input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter SRN or Gmail"
              autoComplete="username"
            />

            <label className="login-label" htmlFor="login-pw">
              Password
            </label>
            <input
              id="login-pw"
              className="login-input"
              type="password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="Enter Password"
              autoComplete="current-password"
            />

            <label className="login-label" htmlFor="login-cap">
              Security Code
            </label>
            <div className="captcha-row">
              <input
                id="login-cap"
                className="login-input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter Security Code"
                autoComplete="off"
              />
              <canvas
                ref={canvasRef}
                width={146}
                height={44}
                className="captcha-canvas"
              />
              <button
                type="button"
                className="captcha-refresh"
                onClick={newCap}
                title="Refresh security code"
                aria-label="Refresh security code"
              >
                <Icon.Refresh />
              </button>
            </div>

            <button type="submit" className="login-submit" disabled={busy}>
              {busy ? 'SIGNING IN…' : 'LOGIN'}
            </button>

            <div className="login-error">{err}</div>
          </form>

        </section>
      </div>
    </div>
  );
}