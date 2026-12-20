"""Rebuild data/db.json (and data/new-passwords.csv) from the III CSE counselling list.

Usage:
  python3 seed_from_counselling.py [list.docx]
  python3 seed_from_counselling.py [list.docx] --demo-pw Abcd@12345   # optional fixed demo password
"""
import argparse, base64, csv, hashlib, json, random, re, secrets, string, time, uuid
from pathlib import Path

import docx

ROOT = Path(__file__).resolve().parent
PASSWORDS = {}  # user object id -> password (written to data/new-passwords.csv, never committed)
DEPT = 'Computer Science & Engineering'
EMAIL_DOMAIN = 'kletech.ac.in'
CREDIT_LEVELS = (1, 0.5, 0)

HALF = [('25SO01031', 'Coding Club'), ('25SO01041', 'AI/ML Club'), ('25SO04011', 'Hackathons'),
        ('25SO04021', 'MOOC Courses'), ('25SO07041', 'Music'), ('25SO06021', 'Universal Human Values')]
FULL = [('25SO02021', 'Sports'), ('25SO02011', 'NCC'), ('25SO03011', 'NSS'),
        ('25SO02041', 'Yoga & Meditation Sessions')]
T0, T1 = int(time.mktime((2026, 9, 7, 9, 0, 0, 0, 0, 0))) * 1000, int(time.mktime((2026, 11, 20, 17, 0, 0, 0, 0, 0))) * 1000


def pbkdf2(pw, salt):
    return hashlib.pbkdf2_hmac('sha256', pw.encode(), salt.encode(), 100000, 32).hex()


def nice(name):
    return ' '.join(w if len(w) == 1 else w.capitalize() for w in re.sub(r'\s+', ' ', name).strip().split(' '))


def slug(name):
    name = re.sub(r'^(prof|dr|ms|mr|mrs)\.?\s+', '', name.strip(), flags=re.I)
    return re.sub(r'[^a-z0-9]+', '.', name.lower()).strip('.')


HOD_NAME = 'Dr. Vijayalakshmi M'
HOD = ('HOD01', HOD_NAME, f'{slug(HOD_NAME)}@{EMAIL_DOMAIN}')


def make_proof_pdf(srn, name, div, batch, code, subject, hours, credit, advisor_name):
    def esc(s):
        return re.sub(r'[^\x20-\x7E]', '-', str(s)).replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')

    h1 = max(1, round(hours * 0.2))
    h2 = max(1, round(hours * 0.3))
    h3 = max(1, round(hours * 0.3))
    h4 = max(1, hours - h1 - h2 - h3)
    logs = [
        ("1", "Week 1 - 2", f"Orientation, registration & planning for {subject}", f"{h1} h"),
        ("2", "Week 3 - 5", "Active participation, sessions & core work", f"{h2} h"),
        ("3", "Week 6 - 8", "Execution, collaboration & milestone review", f"{h3} h"),
        ("4", "Week 9 - 10", "Final showcase, reflection report & verification", f"{h4} h"),
    ]

    ops = [
        "0.231 0.133 0.078 rg 40 742 515 56 re f",
        "1 1 1 rg BT /F2 14 Tf 1 0 0 1 56 774 Tm (KLE TECHNOLOGICAL UNIVERSITY) Tj ET",
        "0.88 0.75 0.56 rg BT /F1 10 Tf 1 0 0 1 56 755 Tm (Department of Computer Science & Engineering - CSU Activity Log & Proof) Tj ET",
        "0.98 0.96 0.93 rg 40 598 515 132 re f",
        "0.85 0.78 0.70 RG 1 w 40 598 515 132 re S",
        "0.16 0.10 0.06 rg",
        f"BT /F2 10 Tf 1 0 0 1 54 708 Tm (Student Name       :) Tj /F1 10 Tf 1 0 0 1 178 708 Tm ({esc(name)}) Tj ET",
        f"BT /F2 10 Tf 1 0 0 1 54 688 Tm (SRN                :) Tj /F1 10 Tf 1 0 0 1 178 688 Tm ({esc(srn)}) Tj ET",
        f"BT /F2 10 Tf 1 0 0 1 54 668 Tm (Semester / Div     :) Tj /F1 10 Tf 1 0 0 1 178 668 Tm (Sem III / {esc(div)} (Batch {batch})  |  {esc(code)}) Tj ET",
        f"BT /F2 10 Tf 1 0 0 1 54 648 Tm (Activity / Course  :) Tj /F1 10 Tf 1 0 0 1 178 648 Tm ({esc(subject)}) Tj ET",
        f"BT /F2 10 Tf 1 0 0 1 54 628 Tm (Faculty Advisor    :) Tj /F1 10 Tf 1 0 0 1 178 628 Tm ({esc(advisor_name)}) Tj ET",
        f"BT /F2 10 Tf 1 0 0 1 54 608 Tm (Credits / Status   :) Tj /F1 10 Tf 1 0 0 1 178 608 Tm ({credit} credit(s)  |  APPROVED (SA)) Tj ET",
        "BT /F2 12 Tf 1 0 0 1 40 564 Tm (ACTIVITY ENGAGEMENT LOG) Tj ET",
        "0.95 0.92 0.88 rg 40 530 515 24 re f",
        "0.78 0.70 0.62 RG 1 w 40 530 515 24 re S",
        "0.23 0.13 0.08 rg BT /F2 9.5 Tf 1 0 0 1 50 538 Tm (Sl) Tj 1 0 0 1 84 538 Tm (Duration) Tj 1 0 0 1 175 538 Tm (Activity / Work Carried Out) Tj 1 0 0 1 500 538 Tm (Hours) Tj ET",
    ]
    y = 504
    for sl, dur, work, hr in logs:
        ops.append(f"0.85 0.78 0.70 RG 0.7 w 40 {y - 8} 515 26 re S")
        ops.append(
            f"0.16 0.10 0.06 rg BT /F1 9.5 Tf 1 0 0 1 50 {y} Tm ({esc(sl)}) Tj 1 0 0 1 84 {y} Tm ({esc(dur)}) Tj 1 0 0 1 175 {y} Tm ({esc(work[:56])}) Tj 1 0 0 1 502 {y} Tm ({esc(hr)}) Tj ET"
        )
        y -= 26
    ops.append(f"0.95 0.92 0.88 rg 40 {y - 8} 515 24 re f")
    ops.append(f"0.78 0.70 0.62 RG 1 w 40 {y - 8} 515 24 re S")
    ops.append(f"0.23 0.13 0.08 rg BT /F2 10 Tf 1 0 0 1 175 {y} Tm (Total Notional Learning Hours Logged) Tj 1 0 0 1 500 {y} Tm ({hours} h) Tj ET")

    stream = "\n".join(ops).encode("ascii", "replace")
    objs = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
        f"6 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("ascii") + stream + b"\nendstream\nendobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for o in objs:
        offsets.append(len(out))
        out.extend(o)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF".encode("ascii"))
    return "data:application/pdf;base64," + base64.b64encode(bytes(out)).decode("ascii")


def read_batches(path):
    batches, cur = [], None
    for t in docx.Document(path).tables:
        rows = [[c.text.strip() for c in r.cells] for r in t.rows]
        if not rows:
            continue
        head = ' '.join(rows[0])
        if 'Semester' in head:
            m = re.search(r'Semester:\s*III\s*([A-Z])\s*\(Batch(\d)\)', head)
            staff = re.search(r'Staff:\s*(.+)', ' '.join(rows[1])).group(1).strip()
            cur = dict(div=m.group(1), batch=int(m.group(2)), staff=staff, students=[])
            batches.append(cur)
        elif rows[0][0].startswith('SL'):
            cur['students'] += [(r[1].strip(), nice(r[2])) for r in rows[1:]]
    return batches


def random_pw():
    return ''.join(secrets.choice(string.ascii_letters + string.digits) for _ in range(12)) + '#7'


def make_user(name, role, email='', advisor='', sem=0, div='', credits=0, fixed_pw=None, **extra):
    salt = str(uuid.uuid4())
    pw = fixed_pw or random_pw()
    u = dict(
        name=name,
        role=role,
        salt=salt,
        h=pbkdf2(pw, salt),
        dept=DEPT,
        advisor=advisor,
        sem=sem,
        div=div,
        credits=credits,
        interests=[],
        setup=False,
        email=email,
        mustChange=(fixed_pw is None),
        **extra,
    )
    PASSWORDS[id(u)] = pw
    return u


def registration(srn, student_name, div, batch, fid, advisor_name, credit, rng):
    code, subject = rng.choice(FULL if credit == 1 else HALF)
    hours = int(credit * 45) if credit == 1 else 23
    pdf_data = make_proof_pdf(srn, student_name, div, batch, code, subject, hours, credit, advisor_name)
    return dict(
        sid=srn,
        advisor=fid,
        title=subject,
        subject=subject,
        desc='CSU Registration added by faculty advisor',
        code=code,
        hours=hours,
        cr=credit,
        aw=credit,
        sem=3,
        status='approved',
        registeredBy=fid,
        ts=rng.randint(T0, T1),
        files={
            'f0': {
                'name': f'{srn}_{code}_Activity_Log.pdf',
                'data': pdf_data,
            }
        }
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('docx', nargs='?', default=str(ROOT / 'Councelling_Data_III_CSE_students_.docx'))
    parser.add_argument('--demo-pw', default=None, help='Optional fixed password for local testing/demo')
    args = parser.parse_args()

    batches = read_batches(args.docx)
    users = {HOD[0]: make_user(HOD[1], 'hod', HOD[2], fixed_pw=args.demo_pw)}
    appeals, emails, seen = {}, set(), set()

    for i, b in enumerate(batches, 1):
        fid = f'FA{i:03d}'
        email = f"{slug(b['staff'])}@{EMAIL_DOMAIN}"
        assert email not in emails, f'duplicate advisor email {email}'
        emails.add(email)
        users[fid] = make_user(
            b['staff'], 'fa', email, fixed_pw=args.demo_pw, section=f"III {b['div']} (Batch{b['batch']})"
        )

        rng = random.Random(fid)
        roster = b['students'][:]
        rng.shuffle(roster)
        third = len(roster) // 3
        sizes = (third, third, len(roster) - 2 * third)
        credit_of, k = {}, 0
        for level, n in zip(CREDIT_LEVELS, sizes):
            for srn, _ in roster[k:k + n]:
                credit_of[srn] = level
            k += n

        for srn, name in b['students']:
            assert srn not in seen, f'duplicate SRN {srn}'
            seen.add(srn)
            credit = credit_of[srn]
            users[srn] = make_user(
                name, 'st', '', fid, 3, b['div'], fixed_pw=args.demo_pw, batch=b['batch'], credits=credit
            )
            if credit:
                appeals[uuid.uuid4().hex[:20]] = registration(
                    srn, name, b['div'], b['batch'], fid, b['staff'], credit, rng
                )

    db = dict(meta=dict(v=4), users=users, appeals=appeals, notifs={}, events={}, ledger={}, audit={})
    (ROOT / 'data').mkdir(exist_ok=True)
    (ROOT / 'data' / 'db.json').write_text(json.dumps(db, indent=2), encoding='utf-8')

    pw_path = ROOT / 'data' / 'new-passwords.csv'
    with open(pw_path, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['role', 'login_id', 'name', 'advisor_id', 'division', 'batch', 'credits', 'password'])
        for k, u in users.items():
            w.writerow([u['role'], u['email'] or k, u['name'], u['advisor'], u['div'],
                        u.get('batch', ''), u['credits'] if u['role'] == 'st' else '', PASSWORDS[id(u)]])

    sts = [u for u in users.values() if u['role'] == 'st']
    print(f"{len(users)} users: 1 HOD, {len(batches)} advisors, {len(sts)} students, {len(appeals)} registrations")
    print(f"All credentials written to: {pw_path}")
    print("\nSample Demo Logins:")
    for uid in ('HOD01', 'FA001', '01FE25BCS006', '01FE25BCS007', '01FE25BCS004'):
        if uid in users:
            u = users[uid]
            print(f"  [{u['role'].upper()}] {u['email'] or uid}  |  password: {PASSWORDS[id(u)]}  ({u['name']})")


if __name__ == '__main__':
    main()