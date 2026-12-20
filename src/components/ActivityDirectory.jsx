import React, { useEffect, useState } from 'react';
import { activityGroups } from '../activityData.js';

export default function ActivityDirectory() {
  const [query, setQuery] = useState('');
  const [pdfReady, setPdfReady] = useState(false);
  // Show the official-document link only if the PDF has actually been uploaded on the server.
  useEffect(() => {
    fetch('/api/csu-pdf/status')
      .then((r) => r.json())
      .then((d) => setPdfReady(!!d.available))
      .catch(() => {});
  }, []);
  const q = query.trim().toLowerCase();

  const filtered = activityGroups
    .map((group) => ({
      ...group,
      activities: group.activities.filter(
        (activity) =>
          !q ||
          `${activity.name} ${activity.code} ${group.name} ${activity.sections
            .flatMap((s) => s.requirements)
            .join(' ')}`
            .toLowerCase()
            .includes(q)
      )
    }))
    .filter((group) => group.activities.length);

  return (
    <section className="card activity-directory">
      <div className="card-head">
        <div>
          <h3>CSU Activity Directory</h3>
          <p className="mu" style={{ margin: '4px 0 0', fontSize: '13px' }}>
            Explore activity groups, sub-activities, codes, and their official
            learning requirements.
          </p>
        </div>
        <div className="act-row">
          {pdfReady && (
            <a className="btn outline sm" href="/api/csu-pdf" target="_blank" rel="noreferrer">
              Official CSU PDF
            </a>
          )}
          <span className="pill">Groups 01–08</span>
        </div>
      </div>

      <input
        className="activity-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search activities, codes, or requirements…"
      />

      {filtered.length ? (
        filtered.map((group) => (
          <details className="activity-group" key={group.id}>
            <summary>
              <span>
                Group {group.id} — {group.name}
              </span>
              <small>{group.cap}</small>
            </summary>
            <div className="activity-components">
              {group.activities.map((activity) => (
                <details className="activity-component" key={activity.code}>
                  <summary>
                    <span>{activity.name}</span>
                    <small>{activity.code}</small>
                  </summary>
                  <div className="activity-objectives">
                    {activity.sections.map((section) => (
                      <div className="objective-section" key={section.title}>
                        <h4>{section.title}</h4>
                        <ol>
                          {section.requirements.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </details>
        ))
      ) : (
        <p className="empty-msg">No matching activities found.</p>
      )}

      <div className="activity-note">
        <b>Important CSU Rules</b>
        <ul>
          <li>Minimum engagement: 45 notional learning hours per credit.</li>
          <li>Objectives must be supported by verifiable evidence.</li>
          <li>
            Maximum overall registration: 2 CSU credits per semester, subject to
            group-level caps.
          </li>
          <li>
            Group 01 club objectives are year-wise: Second Year (Entry), Third
            Year (Contributor), Final Year (Lead).
          </li>
        </ul>
      </div>
    </section>
  );
}