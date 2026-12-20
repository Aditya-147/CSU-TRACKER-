import { G, MAX_CREDITS, MAX_FILES } from './constants.js';

const BANNED_TRIAL_WORDS = new Set([
  'test', 'testing', 'tested', 'trial', 'demo', 'dummy', 'sample',
  'asdf', 'qwer', 'qwerty', 'zxcv', 'abcd', 'abc', 'xyz', 'temp',
  'random', 'nothing', 'none', 'nil', 'na', 'hello', 'hi', 'hey',
  'check', 'checking', 'foo', 'bar', 'baz', 'lorem', 'ipsum', 'lol',
  'idk', 'ok', 'okay', 'aaa', 'bbb', 'xxx', 'yyy', 'zzz', 'spam'
]);

const RELEVANCE_WORDS = [
  'participat', 'attend', 'organiz', 'complet', 'volunt', 'member',
  'develop', 'built', 'build', 'design', 'present', 'publish', 'won',
  'winner', 'runner', 'finalist', 'certif', 'workshop', 'hackathon',
  'seminar', 'confer', 'course', 'mooc', 'nptel', 'coursera', 'club',
  'nss', 'ncc', 'sport', 'tournament', 'match', 'yoga', 'meditat',
  'music', 'dance', 'cultur', 'art', 'debate', 'quiz', 'lead',
  'coordinat', 'team', 'project', 'intern', 'community', 'camp',
  'drive', 'event', 'competit', 'university', 'college', 'campus',
  'kletech', 'kle', 'role', 'responsib', 'learn', 'skill', 'outcome',
  'mentor', 'session', 'training', 'human', 'values', 'research'
];

const TIME_PATTERN =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|202[4-9]|sem(?:ester)?|week|weeks|day|days|month|months|hour|hours|hrs)\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/i;

function hasGibberish(text) {
  if (/(.)\1{3,}/i.test(text)) return true;
  const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  if (!words.length) return true;
  if (words.some((w) => BANNED_TRIAL_WORDS.has(w))) return true;
  if (/^[a-z]{1,2}(\s+[a-z]{1,2})+$/i.test(text.trim())) return true;
  return false;
}

export function getHoursCredit(g, hours) {
  const h = Number(hours);
  if (!Number.isFinite(h) || h < 23) return 0;
  if (g === 7) return h <= 45 ? 0.5 : 0;
  return Math.floor((h / 45) * 2) / 2;
}

export function isValidCsuHourBand(g, hours) {
  const h = Number(hours);
  if (!Number.isInteger(h)) return false;
  if (g === 7) return h >= 23 && h <= 45;
  return (
    (h >= 23 && h <= 30) ||
    (h >= 45 && h <= 55) ||
    (h >= 68 && h <= 75) ||
    h === 90
  );
}

export function getAppealEligibility(me, appeals, g) {
  const myActive = appeals.filter(
    (a) => a.sid === me.id && a.status !== 'rejected'
  );
  const approvedCr = Number(me.credits || 0);
  const pendingCr = myActive
    .filter((a) => a.status === 'advisor' || a.status === 'hod')
    .reduce((sum, a) => sum + Number(a.cr || 0), 0);

  const semUsed = myActive
    .filter((a) => a.sem === me.sem)
    .reduce(
      (sum, a) => sum + Number(a.status === 'approved' ? a.aw ?? a.cr ?? 0 : a.cr || 0),
      0
    );

  const groupMeta = G[g] || ['Selected Group', 1, 'sem', []];
  const groupCap = Number(groupMeta[1] || 1);
  const groupPeriod = groupMeta[2];
  const myYear = Math.ceil((me.sem || 3) / 2);

  const groupUsed = myActive
    .filter((a) => {
      if (a.gid !== g) return false;
      if (groupPeriod === 'yr') return Math.ceil((a.sem || 3) / 2) === myYear;
      return a.sem === me.sem;
    })
    .reduce(
      (sum, a) => sum + Number(a.status === 'approved' ? a.aw ?? a.cr ?? 0 : a.cr || 0),
      0
    );

  const remainingDegreeCr = Math.max(0, MAX_CREDITS - (approvedCr + pendingCr));
  const remainingSemCr = Math.max(0, 2 - semUsed);
  const remainingGroupCr = Math.max(0, groupCap - groupUsed);
  const maxAllowedCr = Math.min(remainingDegreeCr, remainingSemCr, remainingGroupCr);
  const maxAllowedHours =
    g === 7
      ? maxAllowedCr >= 0.5
        ? 45
        : 0
      : Math.min(90, Math.round(maxAllowedCr * 45));

  return {
    approvedCr,
    pendingCr,
    semUsed,
    groupCap,
    groupPeriod,
    groupUsed,
    remainingDegreeCr,
    remainingSemCr,
    remainingGroupCr,
    maxAllowedCr,
    maxAllowedHours
  };
}

export function validateAppealSubmission({ g, c, hours, title, desc, files, me, appeals }) {
  if ((me.sem || 0) < 3) {
    return 'CSU registration opens from Semester 3 for UG students.';
  }

  const elig = getAppealEligibility(me, appeals, g);
  if (elig.maxAllowedCr < 0.5) {
    if (elig.remainingDegreeCr < 0.5) {
      return `Degree CSU limit (${MAX_CREDITS} cr) is already covered by your earned and pending credits.`;
    }
    if (elig.remainingSemCr < 0.5) {
      return `Semester ${me.sem} CSU limit (2.0 cr) is already reached with earned and pending appeals.`;
    }
    return `Group cap (${elig.groupCap} cr / ${elig.groupPeriod === 'yr' ? 'year' : 'sem'}) is already reached.`;
  }

  const h = Number(hours);
  if (!hours || !Number.isInteger(h) || h < 23) {
    return 'Enter valid whole engagement hours (minimum 23h for 0.5 credit).';
  }
  if (h > elig.maxAllowedHours) {
    return `Hours exceed your eligible limit (max ${elig.maxAllowedHours}h for ${elig.maxAllowedCr} remaining credit(s)).`;
  }
  if (!isValidCsuHourBand(g, h)) {
    return g === 7
      ? 'For this group, enter whole hours between 23 and 45 (0.5 credit).'
      : 'Enter hours within official CSU credit slabs: 23–30h (0.5 cr), 45–55h (1.0 cr), 68–75h (1.5 cr), or 90h (2.0 cr).';
  }

  const cr = getHoursCredit(g, h);
  if (cr < 0.5 || cr > elig.maxAllowedCr) {
    return `Requested ${cr} credit(s) exceeds your remaining eligible cap (${elig.maxAllowedCr} cr).`;
  }

  const cleanTitle = title.trim().replace(/\s+/g, ' ');
  const titleWords = cleanTitle.match(/[a-zA-Z]{2,}/g) || [];
  const titleLetters = (cleanTitle.match(/[a-zA-Z]/g) || []).length;
  if (cleanTitle.length < 8 || titleWords.length < 2 || titleLetters < cleanTitle.length * 0.55) {
    return 'Enter a specific, real activity title (at least 8 characters and 2 meaningful words).';
  }
  if (hasGibberish(cleanTitle)) {
    return 'Please enter a genuine activity title (trial/placeholder or gibberish words are not allowed).';
  }

  const duplicate = appeals.some(
    (a) =>
      a.sid === me.id &&
      a.status !== 'rejected' &&
      a.title?.trim().toLowerCase() === cleanTitle.toLowerCase()
  );
  if (duplicate) {
    return 'You already have an active or approved appeal with this exact activity title.';
  }

  const cleanDesc = desc.trim().replace(/\s+/g, ' ');
  const descWords = cleanDesc.match(/[a-zA-Z]{2,}/g) || [];
  const uniqueWords = new Set(descWords.map((w) => w.toLowerCase()));
  if (cleanDesc.length < 40 || descWords.length < 8 || uniqueWords.size < 6) {
    return 'Description must be at least 40 characters (8+ words) explaining your participation, dates, and role.';
  }
  if (hasGibberish(cleanDesc)) {
    return 'Description appears invalid or contains trial/placeholder text. Describe your actual work.';
  }
  if (cleanDesc.toLowerCase() === cleanTitle.toLowerCase()) {
    return 'Description cannot just repeat the activity title.';
  }

  const compName = (G[g]?.[3]?.[c] || '').toLowerCase();
  const groupName = (G[g]?.[0] || '').toLowerCase();
  const contextTokens = `${compName} ${groupName}`
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3);

  const lowerDesc = cleanDesc.toLowerCase();
  const hasTimeRef = TIME_PATTERN.test(cleanDesc);
  const hasRelevance =
    RELEVANCE_WORDS.some((kw) => lowerDesc.includes(kw)) ||
    contextTokens.some((tok) => lowerDesc.includes(tok));

  if (!hasTimeRef || !hasRelevance) {
    return 'Description must mention relevant activity details (your role/contribution, venue or event) and dates/duration.';
  }

  if (!files.length || files.length > MAX_FILES) {
    return 'Attach 1 to 5 valid supporting documents (PDF, image, or Word .docx).';
  }
  const invalidFile = files.find((f) => {
    if (!f?.data || f.data.length < 200) return true;
    const isPdf = f.data.startsWith('data:application/pdf') || /\.pdf$/i.test(f.name || '');
    const isImg = /^data:image\/(png|jpe?g|gif|webp)/.test(f.data);
    const isDocx =
      f.data.startsWith('data:application/vnd.openxmlformats-officedocument.wordprocessingml.document') ||
      /\.docx$/i.test(f.name || '');
    return !(isPdf || isImg || isDocx);
  });
  if (invalidFile) {
    return `Invalid or unsupported file: ${invalidFile.name || 'document'}. Upload PDF, image (PNG/JPG/GIF/WEBP), or Word (.docx).`;
  }

  return null;
}