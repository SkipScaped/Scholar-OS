import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_OPTION_ID,
  DEGREE_GROUPS,
  DEGREE_PROGRAMS,
  EDUCATION_BOARDS,
  UNIVERSITIES,
} from '../data/academicCatalog';
import {
  DEFAULT_ACADEMIC_PROFILE,
  DEFAULT_WORKSPACE_PREFS,
  TRACK_OPTIONS,
  buildAcademicSystemInstruction,
  filterCatalogItems,
  getAcademicProfileSummary,
  getRecommendedSubjectsForProfile,
  getRequestedWorkspaceScopes,
  getTailoredHubCopy,
  getTailoredPersonaLabel,
  getTailoredStarterPrompts,
  normalizeAcademicProfile,
  normalizeWorkspacePrefs,
} from './academicProfile';
import {
  applyStateSyncDiff,
  computeStateSyncDiff,
  createDefaultScholarState,
} from './storage';

test('Academic catalog includes required tracks, global boards, Pakistan boards, universities, and all 5 degree faculties', () => {
  assert.deepEqual(
    TRACK_OPTIONS.map((t) => t.id),
    ['high-school', 'university', 'self-learner'],
  );

  const boardLabels = EDUCATION_BOARDS.map((b) => b.label.toLowerCase()).join(' | ');
  for (const required of [
    'cambridge igcse',
    'pearson edexcel',
    'aqa',
    'ocr',
    'wjec',
    'scottish sqa',
    'international baccalaureate',
    'advanced placement',
    'fbise',
    'bise rawalpindi',
    'bise lahore',
    'bise karachi',
    'aku-eb',
    'bise gujranwala',
    'bise faisalabad',
    'bise multan',
    'bise bahawalpur',
    'bise sargodha',
    'bise sahiwal',
    'bise dg khan',
    'bise peshawar',
    'bise abbottabad',
    'bise kohat',
    'bise bannu',
    'bise malakand',
    'bise mardan',
    'bise swat',
    'bise quetta',
    'bise mirpur',
    'pbte',
    'sbte',
    'cbse',
    'cisce',
    'nios',
    'maharashtra',
    'up board',
    'tamil nadu',
    'karnataka',
    'west bengal',
    'kerala',
    'telangana',
    'andhra pradesh',
    'rajasthan',
    'gujarat',
    'bihar',
    'bangladesh',
    'nepal',
    'sri lanka',
    'bhutan',
    'ontario',
    'british columbia',
    'alberta',
    'baccalauréat',
    'abitur',
    'bachillerato',
    'esame di stato',
    'vwo',
    'polish matura',
    'gymnasiet',
    'swiss matura',
    'thanaweya amma',
    'waec',
    'wassce',
    'kcse',
    'ieb',
    'gaokao',
    'hkdse',
    'singapore',
    'atar',
    'ncea',
    'japan',
    'south korea',
    'spm',
    'indonesia',
    'enem',
    'mexico',
    'argentina',
  ]) {
    assert.ok(boardLabels.includes(required), `Missing required board: ${required}`);
  }

  const uniLabels = UNIVERSITIES.map((u) => u.label.toLowerCase()).join(' | ');
  for (const required of [
    'nust',
    'fast-nuces',
    'comsats',
    'lums',
    'giki',
    'university of the punjab',
    'quaid-i-azam',
    'virtual university',
    'mit',
    'stanford',
    'harvard',
    'oxford',
    'cambridge',
    'eth zurich',
    'nus',
    'tu munich',
    'university of toronto',
  ]) {
    assert.ok(uniLabels.includes(required), `Missing required university: ${required}`);
  }

  assert.equal(DEGREE_GROUPS.length, 5);
  for (const group of DEGREE_GROUPS) {
    assert.ok(
      DEGREE_PROGRAMS.some((d) => d.group === group),
      `Missing degree programs for group: ${group}`,
    );
  }
});

test('filterCatalogItems supports multi-token, case-insensitive, and keyword searches while preserving groups', () => {
  const rawalpindi = filterCatalogItems(EDUCATION_BOARDS, 'rawalpindi');
  assert.equal(rawalpindi.length, 1);
  assert.equal(rawalpindi[0].group, 'Pakistan');
  assert.equal(rawalpindi[0].items[0].id, 'pk-bise-rawalpindi');

  const federal = filterCatalogItems(EDUCATION_BOARDS, 'federal islamabad');
  assert.ok(federal[0]?.items.some((b) => b.id === 'pk-fbise'));

  const nust = filterCatalogItems(UNIVERSITIES, 'seecs nust');
  assert.equal(nust[0]?.items[0]?.id, 'uni-nust');

  const empty = filterCatalogItems(EDUCATION_BOARDS, 'nonexistent-xyz-board-999');
  assert.equal(empty.length, 0);
});

test('normalizeAcademicProfile and normalizeWorkspacePrefs sanitize malformed input and preserve custom entries', () => {
  const fallback = normalizeAcademicProfile(null);
  assert.deepEqual(fallback, DEFAULT_ACADEMIC_PROFILE);

  const customUni = normalizeAcademicProfile({
    track: 'university',
    universityId: CUSTOM_OPTION_ID,
    customUniversity: '  UET Taxila\nCampus  ',
    degreeId: 'deg-cs',
    gradeLevel: 'Semester 5',
    onboardingCompleted: true,
  });
  assert.equal(customUni.track, 'university');
  assert.equal(customUni.customUniversity, 'UET Taxila Campus');
  assert.equal(customUni.degreeId, 'deg-cs');
  assert.equal(customUni.onboardingCompleted, true);

  const prefs = normalizeWorkspacePrefs({ drive: true, docs: false, calendar: false });
  assert.deepEqual(prefs, { drive: true, docs: false, calendar: false });
  assert.deepEqual(getRequestedWorkspaceScopes(prefs), [
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.readonly',
  ]);
  assert.deepEqual(getRequestedWorkspaceScopes(DEFAULT_WORKSPACE_PREFS), []);
  assert.equal(getRequestedWorkspaceScopes({ drive: true, docs: true, calendar: true }).length, 5);
});

test('AI prompts, Hub copy, persona labels, and starter prompts adapt accurately to the selected academic profile', () => {
  const caieSummary = getAcademicProfileSummary(DEFAULT_ACADEMIC_PROFILE);
  assert.equal(caieSummary.isCambridgeDefault, true);
  assert.equal(getTailoredPersonaLabel('physics', DEFAULT_ACADEMIC_PROFILE), 'Physics 5054');
  assert.equal(getTailoredHubCopy(DEFAULT_ACADEMIC_PROFILE).heading, 'O Level Command Center');

  const fbiseProfile = normalizeAcademicProfile({
    track: 'high-school',
    boardId: 'pk-fbise',
    gradeLevel: 'FSc Part 1',
  });
  assert.equal(getTailoredPersonaLabel('physics', fbiseProfile), 'Physics');
  assert.ok(getTailoredHubCopy(fbiseProfile).heading.includes('FBISE'));
  assert.ok(buildAcademicSystemInstruction('Be clear.', fbiseProfile).includes('FBISE'));

  const uniProfile = normalizeAcademicProfile({
    track: 'university',
    universityId: 'uni-nust',
    degreeId: 'deg-cs',
    gradeLevel: 'Year 2',
  });
  const uniSummary = getAcademicProfileSummary(uniProfile);
  assert.equal(uniSummary.isUniversity, true);
  assert.ok(uniSummary.compactLabel.includes('Computer Science'));
  assert.ok(uniSummary.compactLabel.includes('NUST'));
  assert.equal(getTailoredPersonaLabel('grader', uniProfile), 'Rubric Grader');
  assert.deepEqual(getRecommendedSubjectsForProfile(uniProfile), ['Computer Science', 'Mathematics']);
  assert.ok(getTailoredStarterPrompts(uniProfile).some((p) => p.tag === 'Algorithms'));
  assert.ok(buildAcademicSystemInstruction('Be clear.', uniProfile).includes('university-level'));

  const selfProfile = normalizeAcademicProfile({
    track: 'self-learner',
    customFocus: 'Quantum Computing',
  });
  assert.ok(getAcademicProfileSummary(selfProfile).compactLabel.includes('Quantum Computing'));
  assert.ok(getTailoredStarterPrompts(selfProfile)[0].prompt.includes('Quantum Computing'));
});

test('computeStateSyncDiff and applyStateSyncDiff batch academicProfile changes safely and block prototype pollution', () => {
  const prev = createDefaultScholarState();
  const next = {
    ...prev,
    academicProfile: {
      ...prev.academicProfile,
      track: 'university' as const,
      universityId: 'uni-fast',
      degreeId: 'deg-ai',
      updatedAt: '2026-12-17T03:00:00.000Z',
    },
    workspacePrefs: { drive: true, docs: true, calendar: false },
    lockSecurity: {
      ...prev.lockSecurity,
      enabled: true,
      passwordHash: 'secret-hash',
      passwordSalt: 'secret-salt',
      hint: 'my-hint',
    },
    updatedAt: '2026-12-17T03:00:00.000Z',
  };

  const diff = computeStateSyncDiff(prev, next);
  assert.ok(diff.changedKeys.includes('academicProfile'));
  assert.ok(diff.changedKeys.includes('workspacePrefs'));
  assert.ok(!diff.changedKeys.includes('notes'));
  assert.equal((diff.patch.academicProfile as { universityId: string }).universityId, 'uni-fast');

  const polluted = JSON.parse('{"__proto__":{"polluted":true},"evilKey":123,"academicProfile":{"track":"self-learner"},"lockSecurity":{"displayName":"Ali","passwordHash":"leak"}}');
  const merged = applyStateSyncDiff(prev, polluted);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(merged.evilKey, undefined);
  assert.equal((merged.lockSecurity as { passwordHash: string }).passwordHash, '');
  assert.equal((merged.lockSecurity as { displayName: string }).displayName, 'Ali');
});
