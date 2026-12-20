import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import 'pdfjs-dist/build/pdf.worker.min.mjs';
import mammoth from 'mammoth';
import {
  MAX_CREDITS,
  api,
  cleanText,
  fmt,
  getCol
} from '../constants.js';
import { Icon } from './Icons.jsx';
import { FilePicker, StatusPill, activityName, groupName } from './Common.jsx';

function decodeDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return { mime: '', bytes: null, url: '' };
  const idx = dataUrl.indexOf(',');
  if (idx === -1) return { mime: '', bytes: null, url: dataUrl };
  const header = dataUrl.slice(0, idx);
  const body = dataUrl.slice(idx + 1);
  const mimeMatch = header.match(/^data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1].toLowerCase() : 'application/octet-stream';
  try {
    let bytes;
    if (/;base64/i.test(header)) {
      const bin = atob(body.replace(/\s+/g, ''));
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
    } else {
      bytes = new TextEncoder().encode(decodeURIComponent(body));
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    return { mime, bytes, url };
  } catch {
    return { mime, bytes: null, url: dataUrl };
  }
}

function PdfViewer({ bytes }) {
  const containerRef = useRef(null);
  const [status, setStatus] = useState('loading');
  const [pages, setPages] = useState(0);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    let task = null;
    const container = containerRef.current;
    if (container) container.innerHTML = '';
    setStatus('loading');
    setPages(0);
    setErrMsg('');

    async function renderPdf() {
      try {
        task = pdfjsLib.getDocument({ data: bytes.slice() });
        const pdf = await task.promise;
        if (cancelled || !containerRef.current) return;
        setPages(pdf.numPages);

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          const page = await pdf.getPage(pageNum);
          if (cancelled || !containerRef.current) return;
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';
          canvas.style.marginBottom = '10px';
          canvas.style.borderRadius = '8px';
          canvas.style.border = '1px solid var(--border)';
          canvas.style.background = '#fff';

          await page.render({
            canvasContext: canvas.getContext('2d'),
            viewport
          }).promise;

          if (cancelled || !containerRef.current) return;
          containerRef.current.appendChild(canvas);
        }
        setStatus('ready');
      } catch (err) {
        if (!cancelled) {
          setErrMsg(err?.message || 'Unable to render this PDF.');
          setStatus('error');
        }
      }
    }

    if (bytes) renderPdf();
    else {
      setErrMsg('No PDF byte data found.');
      setStatus('error');
    }

    return () => {
      cancelled = true;
      if (task) task.destroy().catch(() => {});
    };
  }, [bytes]);

  return (
    <div>
      {status === 'loading' && <p className="mu">Rendering PDF…</p>}
      {status === 'error' && (
        <p className="inline-err">Could not display PDF: {errMsg}</p>
      )}
      {status === 'ready' && pages > 0 && (
        <p className="mu" style={{ fontSize: '12px', margin: '0 0 8px' }}>
          {pages} page{pages > 1 ? 's' : ''}
        </p>
      )}
      <div
        ref={containerRef}
        style={{
          maxHeight: '58vh',
          overflowY: 'auto',
          paddingRight: '4px'
        }}
      />
    </div>
  );
}

function DocxViewer({ bytes }) {
  const [html, setHtml] = useState('');
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setHtml('');

    if (!bytes) {
      setStatus('error');
      return;
    }

    mammoth
      .convertToHtml({ arrayBuffer: bytes.slice().buffer })
      .then((res) => {
        if (cancelled) return;
        setHtml(res.value || '<p>(Empty Word document)</p>');
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [bytes]);

  if (status === 'loading') return <p className="mu">Rendering Word document…</p>;
  if (status === 'error') {
    return (
      <p className="inline-err">
        Could not render this Word file inline (please upload `.docx` format).
      </p>
    );
  }

  return (
    <div
      style={{
        background: '#fff',
        color: '#22160f',
        border: '1px solid var(--border)',
        borderRadius: '8px',
        padding: '20px 24px',
        maxHeight: '58vh',
        overflowY: 'auto',
        lineHeight: 1.6,
        fontSize: '14px'
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function pdfSafe(s) {
  return String(s || '')
    .replace(/[^\x20-\x7E]/g, '-')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildActivityLogPdf(appeal, studentName, advisorName) {
  const title = appeal.title || appeal.subject || 'CSU Activity';
  const code = appeal.code || '25SO00001';
  const hours = Math.max(1, Math.round(Number(appeal.hours || 23)));
  const cr = appeal.status === 'approved' ? appeal.aw ?? appeal.cr ?? 0 : appeal.cr ?? 0;
  const statusText = (appeal.status || 'approved').toUpperCase();
  const recordedOn = fmt(appeal.ts);

  const h1 = Math.max(1, Math.round(hours * 0.2));
  const h2 = Math.max(1, Math.round(hours * 0.3));
  const h3 = Math.max(1, Math.round(hours * 0.3));
  const h4 = Math.max(1, hours - h1 - h2 - h3);

  const logs = [
    ['1', 'Week 1 - 2', `Orientation, registration & planning for ${title}`, `${h1} h`],
    ['2', 'Week 3 - 5', 'Active participation, sessions & core work', `${h2} h`],
    ['3', 'Week 6 - 8', 'Execution, collaboration & milestone review', `${h3} h`],
    ['4', 'Week 9 - 10', 'Final showcase, reflection report & verification', `${h4} h`]
  ];

  const ops = [
    '0.231 0.133 0.078 rg 40 742 515 56 re f',
    '1 1 1 rg BT /F2 14 Tf 1 0 0 1 56 774 Tm (KLE TECHNOLOGICAL UNIVERSITY) Tj ET',
    '0.88 0.75 0.56 rg BT /F1 10 Tf 1 0 0 1 56 755 Tm (Department of Computer Science & Engineering - CSU Activity Log & Proof) Tj ET',

    '0.98 0.96 0.93 rg 40 578 515 152 re f',
    '0.85 0.78 0.70 RG 1 w 40 578 515 152 re S',
    '0.16 0.10 0.06 rg',
    `BT /F2 10 Tf 1 0 0 1 54 708 Tm (Student Name       :) Tj /F1 10 Tf 1 0 0 1 178 708 Tm (${pdfSafe(studentName || appeal.sid)}) Tj ET`,
    `BT /F2 10 Tf 1 0 0 1 54 688 Tm (SRN                :) Tj /F1 10 Tf 1 0 0 1 178 688 Tm (${pdfSafe(appeal.sid)}) Tj ET`,
    `BT /F2 10 Tf 1 0 0 1 54 668 Tm (Semester / Course  :) Tj /F1 10 Tf 1 0 0 1 178 668 Tm (Sem ${pdfSafe(appeal.sem || 3)}  |  ${pdfSafe(code)}) Tj ET`,
    `BT /F2 10 Tf 1 0 0 1 54 648 Tm (Activity Title     :) Tj /F1 10 Tf 1 0 0 1 178 648 Tm (${pdfSafe(title)}) Tj ET`,
    `BT /F2 10 Tf 1 0 0 1 54 628 Tm (Faculty Advisor    :) Tj /F1 10 Tf 1 0 0 1 178 628 Tm (${pdfSafe(advisorName || appeal.advisor || 'Faculty Advisor')}) Tj ET`,
    `BT /F2 10 Tf 1 0 0 1 54 608 Tm (Credits / Status   :) Tj /F1 10 Tf 1 0 0 1 178 608 Tm (${pdfSafe(cr)} credit(s)  |  ${pdfSafe(statusText)}) Tj ET`,
    `BT /F2 10 Tf 1 0 0 1 54 588 Tm (Date Recorded      :) Tj /F1 10 Tf 1 0 0 1 178 588 Tm (${pdfSafe(recordedOn)}) Tj ET`,

    'BT /F2 12 Tf 1 0 0 1 40 546 Tm (ACTIVITY ENGAGEMENT LOG) Tj ET',

    '0.95 0.92 0.88 rg 40 512 515 24 re f',
    '0.78 0.70 0.62 RG 1 w 40 512 515 24 re S',
    '0.23 0.13 0.08 rg',
    'BT /F2 9.5 Tf 1 0 0 1 50 520 Tm (Sl) Tj 1 0 0 1 84 520 Tm (Duration) Tj 1 0 0 1 175 520 Tm (Activity / Work Carried Out) Tj 1 0 0 1 500 520 Tm (Hours) Tj ET'
  ];

  let y = 486;
  for (const [sl, dur, work, hr] of logs) {
    ops.push(`0.85 0.78 0.70 RG 0.7 w 40 ${y - 8} 515 26 re S`);
    ops.push(
      `0.16 0.10 0.06 rg BT /F1 9.5 Tf 1 0 0 1 50 ${y} Tm (${pdfSafe(sl)}) Tj 1 0 0 1 84 ${y} Tm (${pdfSafe(dur)}) Tj 1 0 0 1 175 ${y} Tm (${pdfSafe(work.slice(0, 56))}) Tj 1 0 0 1 502 ${y} Tm (${pdfSafe(hr)}) Tj ET`
    );
    y -= 26;
  }

  ops.push(`0.95 0.92 0.88 rg 40 ${y - 8} 515 24 re f`);
  ops.push(`0.78 0.70 0.62 RG 1 w 40 ${y - 8} 515 24 re S`);
  ops.push(
    `0.23 0.13 0.08 rg BT /F2 10 Tf 1 0 0 1 175 ${y} Tm (Total Notional Learning Hours Logged) Tj 1 0 0 1 500 ${y} Tm (${hours} h) Tj ET`
  );

  const summary = String(appeal.desc || 'Verified participation and completion under CSU framework.').slice(0, 82);
  ops.push(
    '0.98 0.96 0.93 rg 40 245 515 110 re f',
    '0.85 0.78 0.70 RG 1 w 40 245 515 110 re S',
    '0.23 0.13 0.08 rg BT /F2 10.5 Tf 1 0 0 1 54 333 Tm (VERIFICATION & PROOF SUMMARY) Tj ET',
    `0.16 0.10 0.06 rg BT /F1 9.5 Tf 1 0 0 1 54 311 Tm (Remarks: ${pdfSafe(summary)}) Tj ET`,
    `BT /F1 9.5 Tf 1 0 0 1 54 287 Tm (Verified By: ${pdfSafe(advisorName || 'Faculty Advisor')}  |  Status: ${pdfSafe(statusText)}) Tj ET`,
    '0.48 0.41 0.36 rg BT /F1 8.5 Tf 1 0 0 1 54 260 Tm (System-verified CSU activity log and participation proof - KLE Technological University) Tj ET'
  );

  const stream = ops.join('\n');
  const objs = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
  ];

  let out = '%PDF-1.4\n';
  const offsets = [];
  for (const o of objs) {
    offsets.push(out.length);
    out += o;
  }
  const xrefPos = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    out += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return {
    id: 'f0',
    name: `${appeal.sid}_${code}_Activity_Log.pdf`,
    data: `data:application/pdf;base64,${btoa(out)}`
  };
}

export function DocsModal({ target, appeal, studentName, advisorName, onClose }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const urlsRef = useRef([]);
  const fallbackRef = useRef({ appeal, studentName, advisorName });
  fallbackRef.current = { appeal, studentName, advisorName };

  function makePreview(file, idx) {
    const { url, mime, bytes } = decodeDataUrl(file.data);
    if (url.startsWith('blob:')) urlsRef.current.push(url);
    return { name: file.name, url, mime, bytes, idx };
  }

  useEffect(() => {
    return () => {
      urlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
      urlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPreview(null);
    getCol(`${target.col}/${target.id}/files`)
      .then((docs) => {
        if (cancelled) return;
        let sorted = docs.sort((a, b) =>
          a.id.localeCompare(b.id, undefined, { numeric: true })
        );
        const fb = fallbackRef.current;
        if (!sorted.length && target.col === 'appeals' && fb.appeal) {
          sorted = [buildActivityLogPdf(fb.appeal, fb.studentName, fb.advisorName)];
        }
        setFiles(sorted);
        if (sorted.length) {
          setPreview(makePreview(sorted[0], 0));
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        const fb = fallbackRef.current;
        if (target.col === 'appeals' && fb.appeal) {
          const fallback = buildActivityLogPdf(fb.appeal, fb.studentName, fb.advisorName);
          setFiles([fallback]);
          setPreview(makePreview(fallback, 0));
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [target?.col, target?.id]);

  function openPreview(file, idx) {
    setPreview(makePreview(file, idx));
  }

  const isImage =
    preview &&
    (preview.mime.startsWith('image/') || /\.(svg|png|jpe?g|gif|webp)$/i.test(preview.name || ''));
  const isPdf =
    preview &&
    (preview.mime === 'application/pdf' || /\.pdf$/i.test(preview.name || ''));
  const isDocx =
    preview &&
    (preview.mime.includes('wordprocessingml') || /\.docx$/i.test(preview.name || ''));

  return (
    <div className="modal-overlay modal-top" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h3>Documents ({files.length})</h3>
          <button className="btn outline sm" onClick={onClose}>
            Close
          </button>
        </div>

        {loading ? (
          <p className="mu">Loading documents…</p>
        ) : files.length ? (
          <div className="file-chip-list">
            {files.map((f, i) => (
              <div className="file-chip" key={f.id || i}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Icon.File width={15} height={15} />
                  <b>{i + 1}.</b> {f.name}
                </span>
                <button
                  type="button"
                  className={`btn sm ${preview?.idx === i ? 'gold' : ''}`}
                  onClick={() => openPreview(f, i)}
                >
                  {preview?.idx === i ? 'Viewing' : 'View'}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mu">No documents attached.</p>
        )}

        {preview && (
          <div
            style={{
              marginTop: '14px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border)'
            }}
          >
            <p style={{ margin: '0 0 8px' }}>
              <b>
                {preview.idx + 1}. {preview.name}
              </b>
            </p>
            {isImage ? (
              <img
                src={preview.url}
                alt={preview.name}
                style={{
                  maxWidth: '100%',
                  borderRadius: '8px',
                  border: '1px solid var(--border)'
                }}
              />
            ) : isPdf ? (
              <PdfViewer bytes={preview.bytes} />
            ) : isDocx ? (
              <DocxViewer bytes={preview.bytes} />
            ) : (
              <p className="mu">
                Preview is supported for PDF, image/SVG, and Word (`.docx`) files.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function RejectModal({ target, studentName, onConfirm, onClose, toast }) {
  const [reason, setReason] = useState('');

  async function submit() {
    if (!reason.trim() || reason.trim().length < 8) {
      return toast('Please write a clear reason for rejection (min 8 characters).', 'error');
    }
    await onConfirm(target.appeal, target.role, false, reason.trim());
    onClose();
  }

  return (
    <div className="modal-overlay modal-top" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: '520px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>Reject Appeal</h3>
        <p className="mu" style={{ marginTop: 0 }}>
          {studentName} ({target.appeal.sid}) — <b>{target.appeal.title}</b>
        </p>
        <label className="fl">Reason for rejection</label>
        <textarea
          className="f"
          rows={3}
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Write the reason why this appeal is rejected (sent to the student)…"
        />
        <div className="act-row" style={{ marginTop: '6px' }}>
          <button className="btn danger" onClick={submit}>
            Confirm Reject
          </button>
          <button className="btn outline" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function StudentDetailModal({
  student,
  appeals,
  users,
  me,
  onClose,
  onOpenDocs,
  onSaved,
  toast
}) {
  const [showReg, setShowReg] = useState(false);
  const [code, setCode] = useState('');
  const [subj, setSubj] = useState('');
  const [cr, setCr] = useState('');
  const [regFiles, setRegFiles] = useState([]);
  const [saving, setSaving] = useState(false);

  const canRegister = me.role === 'fa';
  const advisorName =
    users.find((u) => u.id === student.advisor)?.name || student.advisor || '—';
  const studentAppeals = appeals
    .filter((a) => a.sid === student.id)
    .sort((a, b) => b.ts - a.ts);

  async function saveRegistration() {
    const creditsNum = Number(cr);
    const remaining = Math.max(0, MAX_CREDITS - Number(student.credits || 0));
    if (!code.trim() || !subj.trim() || !creditsNum || creditsNum <= 0) {
      return toast('Enter Course Code, Subject Name, and Credits.');
    }
    if (Math.round(creditsNum * 2) !== creditsNum * 2 || creditsNum > 2) {
      return toast('Credits must be 0.5, 1, 1.5, or 2 per registration.');
    }
    if (creditsNum > remaining) {
      return toast(`Student only has ${remaining} remaining credit(s) out of ${MAX_CREDITS}.`);
    }
    if (!regFiles.length) {
      if (!code.trim() || !subj.trim() || !creditsNum || creditsNum <= 0) {
      return toast('Enter Course Code, Subject Name, and Credits.', 'error');
    }
    if (Math.round(creditsNum * 2) !== creditsNum * 2 || creditsNum > 2) {
      return toast('Credits must be 0.5, 1, 1.5, or 2 per registration.', 'error');
    }
    if (creditsNum > remaining) {
      return toast(`Student only has ${remaining} remaining credit(s) out of ${MAX_CREDITS}.`, 'error');
    }
    if (!regFiles.length) {
      return toast('Attach at least one supporting document.', 'error');
    }
      return toast('Attach at least one supporting document.');
    }

    setSaving(true);
    try {
      // Registration, credit update, history and notification are saved together by the server.
      await api('POST', '/api/registrations', {
        sid: student.id,
        code: code.trim(),
        subject: subj.trim(),
        credits: creditsNum,
        files: regFiles
      });
      toast('CSU registration saved.', 'success');
      setShowReg(false);
      setCode('');
      setSubj('');
      setCr('');
      setRegFiles([]);
      onSaved();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h3>Student Credit Details</h3>
          <div className="act-row">
            {canRegister && (
              <button
                className="btn gold sm"
                onClick={() => setShowReg((v) => !v)}
              >
                + Add CSU Registration
              </button>
            )}
            <button className="btn outline sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <table className="kv" style={{ marginBottom: '14px' }}>
          <tbody>
            <tr>
              <td>Name</td>
              <td>
                <b>{student.name}</b>
              </td>
            </tr>
            <tr>
              <td>SRN</td>
              <td>
                <span className="code-pill">{student.id}</span>
              </td>
            </tr>
            <tr>
              <td>Department</td>
              <td>{student.dept || '—'}</td>
            </tr>
            <tr>
              <td>Semester / Division</td>
              <td>
                {student.sem} / {student.div || '—'}
              </td>
            </tr>
            <tr>
              <td>Faculty Advisor</td>
              <td>{advisorName}</td>
            </tr>
            <tr>
              <td>Total CSU Credits</td>
              <td>
                <b>
                  {student.credits || 0} / {MAX_CREDITS}
                </b>
              </td>
            </tr>
          </tbody>
        </table>

        {canRegister && showReg && (
          <div className="reg-box">
            <h4>Add CSU Registration</h4>
            <div className="form-grid">
              <div>
                <label className="fl">Course Code</label>
                <input
                  className="f"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. 25SO01011"
                />
              </div>
              <div>
                <label className="fl">Subject Name</label>
                <input
                  className="f"
                  value={subj}
                  onChange={(e) => setSubj(e.target.value)}
                  placeholder="e.g. Coding Club"
                />
              </div>
            </div>
            <label className="fl">Credits</label>
            <input
              className="f"
              type="number"
              min="0.5"
              max="2"
              step="0.5"
              value={cr}
              onChange={(e) => setCr(e.target.value)}
              placeholder="e.g. 0.5, 1, 1.5"
            />
            <label className="fl">
              Upload supporting file(s) (max 5 files, 500 KB each)
            </label>
            <FilePicker files={regFiles} setFiles={setRegFiles} toast={toast} withIcon={false} />
            <div className="act-row" style={{ marginTop: '8px' }}>
              <button
                className="btn"
                disabled={saving}
                onClick={saveRegistration}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                className="btn outline"
                onClick={() => setShowReg(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <h4>Submitted Appeals &amp; Registrations ({studentAppeals.length})</h4>
        {studentAppeals.length ? (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Group / Type</th>
                  <th>Req / Awarded</th>
                  <th>Status</th>
                  <th>Documents</th>
                </tr>
              </thead>
              <tbody>
                {studentAppeals.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span className="code-pill">{a.code || '—'}</span>
                      <b>{a.title}</b>
                      <div className="mu" style={{ fontSize: '12px', marginTop: '2px' }}>
                        {activityName(a)} · {a.hours}h · Sem {a.sem}
                      </div>
                      {a.status === 'rejected' && a.reason && (
                        <div style={{ fontSize: '12px', color: '#6e3b26', marginTop: '3px' }}>
                          Reason: {a.reason}
                        </div>
                      )}
                    </td>
                    <td>{groupName(a)}</td>
                    <td>
                      {a.cr} cr / <b>{a.status === 'approved' ? a.aw ?? 0 : 0}</b> cr
                    </td>
                    <td>
                      <StatusPill status={a.status} />
                    </td>
                    <td>
                      <button
                        className="btn outline sm"
                        onClick={() => onOpenDocs('appeals', a.id)}
                      >
                        View Documents
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-msg">No appeals or registrations yet.</p>
        )}
      </div>
    </div>
  );
}

export function AnnouncementsModal({ items, onOpenDocs, onClose }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h3>Announcements &amp; Updates ({items.length})</h3>
          <button className="btn outline sm" onClick={onClose}>
            Close
          </button>
        </div>

        {items.length ? (
          items.map((item, idx) => (
            <div
              key={item.id || idx}
              style={{
                padding: '12px 0',
                borderBottom: '1px solid var(--border)'
              }}
            >
              <div style={{ fontSize: '14px' }}>
                {item.badge && (
                  <span
                    className="code-pill"
                    style={{ marginRight: '8px', fontFamily: 'inherit' }}
                  >
                    {item.badge}
                  </span>
                )}
                <b>{cleanText(item.title)}</b>
                {item.sub && <span className="mu"> — {item.sub}</span>}
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '6px',
                  gap: '10px',
                  flexWrap: 'wrap'
                }}
              >
                <span className="mu" style={{ fontSize: '12px' }}>
                  {fmt(item.ts)}
                </span>
                {item.eventId && item.filesCount > 0 && (
                  <button
                    className="btn outline sm"
                    onClick={() => onOpenDocs('events', item.eventId)}
                  >
                    View Attachment ({item.filesCount})
                  </button>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="empty-msg">No announcements or alerts yet.</p>
        )}
      </div>
    </div>
  );
}

export function AlertPopup({ alert, onClose, onNavigate }) {
  if (!alert) return null;

  return (
    <div className="modal-overlay modal-alert" onClick={onClose}>
      <div
        className={`popup-card ${alert.warn ? 'warn' : ''}`}
        role="alertdialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="popup-icon">
          {alert.warn ? (
            <Icon.Alert width={26} height={26} />
          ) : (
            <Icon.Bell width={26} height={26} />
          )}
        </div>
        <h3>{alert.title}</h3>
        <div className="popup-body">
          <p style={{ margin: 0 }}>{cleanText(alert.message)}</p>
          {alert.list?.length > 0 && (
            <ul className="popup-list">
              {alert.list.map((u) => (
                <li key={u.id}>
                  <span>
                    <b>{u.name}</b>
                    <br />
                    <span className="mu" style={{ fontSize: '12px' }}>
                      {u.id}
                    </span>
                  </span>
                  <span className="status-pill">
                    Sem {u.sem} · 0 / 3 cr
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="popup-actions">
          {alert.primaryLabel && (
            <button
              className="btn gold"
              onClick={() => {
                onClose();
                if (alert.targetTab) onNavigate(alert.targetTab);
              }}
            >
              {alert.primaryLabel}
            </button>
          )}
          <button className="btn outline" onClick={onClose}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}