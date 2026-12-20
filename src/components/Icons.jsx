import React from 'react';

export function KleLogo({ size = 54 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="KLE Technological University Logo"
      style={{ display: 'block', borderRadius: '14px', flexShrink: 0 }}
    >
      <defs>
        <clipPath id="kle-badge-clip">
          <rect x="4" y="4" width="112" height="112" rx="18" />
        </clipPath>
      </defs>
      <g clipPath="url(#kle-badge-clip)">
        <rect x="4" y="4" width="112" height="80" fill="#c89d66" />
        <rect x="4" y="84" width="112" height="32" fill="#fffaf3" />
        {/* Stylized KLE Tech Q-swirl */}
        <circle cx="88" cy="21" r="7.5" fill="#fffaf3" />
        <path
          d="M78 31 C52 24, 24 44, 26 62 C28 73, 46 72, 65 55 C76 45, 81 36, 78 31 Z M40 59 C39 49, 54 37, 70 38 C68 48, 52 63, 40 59 Z"
          fill="#fffaf3"
        />
        <path
          d="M28 74 C44 74, 62 72, 76 62 C64 78, 43 79, 25 78 Z"
          fill="#fffaf3"
        />
        <text
          x="60"
          y="106"
          textAnchor="middle"
          fill="#2a170d"
          fontFamily="DM Sans, system-ui, sans-serif"
          fontWeight="700"
          fontSize="16.5"
          letterSpacing="0.8"
        >
          KLE TECH
        </text>
      </g>
      <rect
        x="4"
        y="4"
        width="112"
        height="112"
        rx="18"
        fill="none"
        stroke="#e0be8e"
        strokeWidth="2.5"
      />
    </svg>
  );
}

export function CreditStars({ credits = 0, max = 3 }) {
  const val = Math.max(0, Math.min(max, Number(credits) || 0));
  return (
    <div className="credit-stars" aria-label={`${val} out of ${max} stars`}>
      {[0, 1, 2].map((i) => {
        const fill = Math.max(0, Math.min(1, val - i));
        const pct = Math.round(fill * 100);
        const gradId = `csu-star-grad-${i}`;
        return (
          <svg
            key={i}
            width="30"
            height="30"
            viewBox="0 0 24 24"
            className="credit-star-svg"
          >
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset={`${pct}%`} stopColor="#c89d66" />
                <stop offset={`${pct}%`} stopColor="#f3e8db" />
              </linearGradient>
            </defs>
            <path
              d="M12 2.5l2.92 5.92 6.53.95-4.72 4.6 1.11 6.51L12 17.4l-5.84 3.08 1.11-6.51-4.72-4.6 6.53-.95L12 2.5z"
              fill={`url(#${gradId})`}
              stroke={fill > 0 ? '#9e6f34' : '#bfa892'}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </div>
  );
}

const baseProps = {
  width: 17,
  height: 17,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.85,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  style: { flexShrink: 0 }
};

export const Icon = {
  Dashboard: (p) => (
    <svg {...baseProps} {...p}>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  ),
  Submit: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="12" y1="18" x2="12" y2="12" />
      <line x1="9" y1="15" x2="15" y2="15" />
    </svg>
  ),
  Appeals: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  ),
  Users: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  Events: (p) => (
    <svg {...baseProps} {...p}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
  Settings: (p) => (
    <svg {...baseProps} {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  Logout: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
  Bell: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
  Megaphone: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M3 11l18-5v12L3 14v-3z" />
      <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    </svg>
  ),
  Alert: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
  Refresh: (p) => (
    <svg {...baseProps} {...p}>
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </svg>
  ),
  File: (p) => (
    <svg {...baseProps} {...p}>
      <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <polyline points="13 2 13 9 20 9" />
    </svg>
  )
};