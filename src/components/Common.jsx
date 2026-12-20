import React from 'react';
import { G, ST, MAX_FILES, MAX_FILE_BYTES, fmt } from '../constants.js';
import { Icon } from './Icons.jsx';
import { usePortal } from '../PortalContext.js';

export const StatusPill = ({ status }) => (
  <span className={`status-pill ${status}`}>{ST[status] || status}</span>
);

export const activityName = (a, miss = '', noGid = a.subject || '') =>
  a.gid !== undefined ? G[a.gid]?.[3][a.cid] || miss : noGid;
export const groupName = (a, miss = '') =>
  a.gid !== undefined ? G[a.gid]?.[0] || miss : 'CSU Registration';

export function StatTile({ icon: TileIcon, num, label, sub }) {
  return (
    <div className="stat-tile">
      <div className="stat-icon">
        <TileIcon width={20} height={20} />
      </div>
      <div>
        <div className="stat-num">{num}</div>
        <div className="stat-lbl">{label}</div>
        <div className="stat-sub">{sub}</div>
      </div>
    </div>
  );
}

export function AlertBanner({ title, children, actionLabel, onAction }) {
  return (
    <div className="alert-banner" role="alert">
      <div className="alert-banner-left">
        <span className="alert-banner-icon">
          <Icon.Alert width={20} height={20} />
        </span>
        <div className="alert-banner-body">
          <b>{title}</b>
          <p>{children}</p>
        </div>
      </div>
      <button className="btn gold sm" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}

export function Hero() {
  return (
    <section className="hero-banner">
      <img
        src="/images/kle-campus-banner.png"
        alt="KLE Technological University Campus"
        className="hero-bg-img"
      />
      <div className="hero-overlay" />
      <div className="hero-content">
        <h1>Your Academic Journey, Our Support</h1>
        <div className="hero-divider" />
        <p>Apply. Appeal. Get Credited.</p>
      </div>
    </section>
  );
}

export function AnnouncementsCard() {
  const { feed, openAnnouncements } = usePortal();
  const preview = feed.slice(0, 3);
  return (
    <aside className="announce-card">
      <div className="announce-head">
        <Icon.Megaphone width={19} height={19} />
        <h3>Announcements</h3>
      </div>
      {preview.length ? (
        preview.map((item) => (
          <div className="announce-item" key={item.id}>
            <div>
              <b>{item.badge}:</b> {item.title}
              {item.sub ? ` — ${item.sub}` : ''}
            </div>
            <small>{fmt(item.ts)}</small>
          </div>
        ))
      ) : (
        <div className="announce-item">No new announcements yet.</div>
      )}
      <button type="button" className="announce-more" onClick={openAnnouncements}>
        Read More →
      </button>
    </aside>
  );
}

export function FilePicker({ files, setFiles, toast, withIcon = true }) {
  function onPick(e) {
    const selected = [...(e.target.files || [])];
    e.target.value = '';
    if (!selected.length) return;
    if (files.length >= MAX_FILES) return toast('Maximum 5 documents allowed.', 'error');

    selected.forEach((f) => {
      if (!/\.(pdf|png|jpe?g|gif|webp|docx)$/i.test(f.name)) {
        return toast(`${f.name}: only PDF, image (PNG/JPG/GIF/WEBP) or Word (.docx) files are allowed.`, 'error');
      }
      if (f.size > MAX_FILE_BYTES) return toast(`${f.name} exceeds 500 KB.`, 'error');
      const r = new FileReader();
      r.onload = () =>
        setFiles((prev) =>
          prev.length < MAX_FILES ? [...prev, { name: f.name, data: r.result }] : prev
        );
      r.readAsDataURL(f);
    });
  }

  return (
    <>
      <div className="file-input-wrap">
        <input
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.docx"
          onChange={onPick}
        />
      </div>
      {files.length > 0 && (
        <div className="file-chip-list">
          {files.map((f, i) => (
            <div className="file-chip" key={i}>
              <span
                style={withIcon ? { display: 'inline-flex', alignItems: 'center', gap: '8px' } : undefined}
              >
                {withIcon && <Icon.File width={15} height={15} />}
                <b>{i + 1}.</b> {f.name}
              </span>
              <button
                type="button"
                className="btn outline sm"
                onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}