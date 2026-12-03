import { camelName, customCapId, CUSTOM_PREFIX, isTwoStateSwitch, resolveCap, setterName } from '../model/custom';
import { PREFERENCE_ID, STANDARD_PREFS } from '../model/preferences';
import type { CustomCapSpec, PreferenceDef, Project } from '../model/types';
import { safeFileName } from './common';
import { buildCapabilityDefinition, buildCapabilityPresentation, buildLuaSnippet } from './customCapability';
import { buildDeviceConfig } from './deviceConfig';
import { profileYaml, VID_PLACEHOLDER } from './profile';

export interface ExportFile {
  path: string;
  content: string;
  lang: 'yaml' | 'json' | 'markdown' | 'lua';
  title: string;
}

const json = (o: unknown) => JSON.stringify(o, null, 2) + '\n';

/** 실제로 배치된 커스텀 capability만 내보낸다 */
export function usedCustomCaps(p: Project) {
  const used = new Set(p.components.flatMap((c) => c.caps.map((x) => x.capId)));
  return p.customCaps.filter((s) => used.has(CUSTOM_PREFIX + s.key));
}

export function buildFiles(p: Project, vid?: string): ExportFile[] {
  const name = safeFileName(p.name);
  const files: ExportFile[] = [
    { path: `profiles/${name}.yml`, content: profileYaml(p, vid || undefined), lang: 'yaml', title: '프로필' },
    { path: `presentation/${name}.device-config.json`, content: json(buildDeviceConfig(p)), lang: 'json', title: 'Device Config' },
  ];
  const customs = usedCustomCaps(p);
  for (const spec of customs) {
    const id = customCapId(spec, p.namespace);
    files.push({ path: `capabilities/${spec.key}.json`, content: json(buildCapabilityDefinition(spec)), lang: 'json', title: `${spec.name} 정의` });
    files.push({
      path: `capabilities/${spec.key}.presentation.json`,
      content: json(buildCapabilityPresentation(spec, id)),
      lang: 'json',
      title: `${spec.name} 프레젠테이션`,
    });
  }
  if (customs.length || p.preferences.length) {
    files.push({ path: 'src/ui_helper_example.lua', content: buildLuaSnippet(customs, p.namespace, p.preferences), lang: 'lua', title: 'Lua 예시' });
  }
  files.push({ path: 'SETUP.md', content: buildGuide(p, files), lang: 'markdown', title: 'CLI 등록 순서' });
  return files;
}

function buildGuide(p: Project, files: ExportFile[]): string {
  const name = safeFileName(p.name);
  const customs = usedCustomCaps(p);
  const ns = p.namespace || '<namespace>';
  const out: string[] = [
    `# ${p.name} 등록 순서`,
    '',
    '[SmartThings CLI](https://github.com/SmartThingsCommunity/smartthings-cli)가 필요합니다. 모든 명령은 드라이버 폴더에서 실행합니다.',
    '',
  ];
  let step = 1;
  if (customs.length) {
    out.push(`## ${step++}. 커스텀 capability 만들기`, '');
    if (!p.namespace) {
      out.push('> 네임스페이스가 비어 있습니다. 처음 만들 때 `-n` 없이 실행하면 CLI가 네임스페이스를 만들어 줍니다. 그 뒤 편집기에 입력하고 다시 export 하세요.', '');
    }
    out.push('```sh');
    for (const s of customs) {
      out.push(`smartthings capabilities:create -n ${ns} -i capabilities/${s.key}.json`);
      out.push(`smartthings capabilities:presentation:create ${ns}.${s.key} 1 -i capabilities/${s.key}.presentation.json`);
    }
    out.push('```', '');
    out.push('capability 이름을 바꾸면 id도 바뀝니다. 이미 만든 것은 `capabilities:update` / `capabilities:presentation:update`로 갱신합니다.', '');
  }
  out.push(
    `## ${step++}. Device Config 등록 → vid 받기`,
    '',
    '```sh',
    `smartthings presentation:device-config:create -i presentation/${name}.device-config.json`,
    '```',
    '',
    `출력된 \`vid\`와 \`mnmn\`을 \`profiles/${name}.yml\`의 \`metadata\`에 넣습니다. (\`${VID_PLACEHOLDER}\` 자리)`,
    '편집기의 Export 창에 vid를 입력하면 프로필에 바로 들어갑니다.',
    '',
    `## ${step++}. 드라이버 패키징과 설치`,
    '',
    '```sh',
    'smartthings edge:drivers:package .',
    'smartthings edge:channels:assign',
    'smartthings edge:drivers:install',
    '```',
    '',
    '이미 설치된 기기는 앱 캐시 때문에 화면이 바로 안 바뀔 수 있습니다. 앱을 재시작하거나 vid를 새로 만들어 보세요.',
    '',
    '## 포함 파일',
    '',
    ...files.map((f) => `- \`${f.path}\` — ${f.title}`),
    `- \`SETUP.md\` — 이 문서`,
    '',
  );
  return out.join('\n');
}

// ---- 검증 ----

export interface Issue {
  level: 'error' | 'warn';
  msg: string;
}

const COMPONENT_ID = /^[A-Za-z0-9]+$/;
const ATTR_NAME = /^[a-z][A-Za-z0-9]{0,35}$/;
const CAP_NAME = /^[A-Za-z][A-Za-z0-9 ]{1,35}$/;
const NAMESPACE = /^[a-z0-9]+$/;

export function validate(p: Project): Issue[] {
  const issues: Issue[] = [];
  const err = (msg: string) => issues.push({ level: 'error', msg });
  const warn = (msg: string) => issues.push({ level: 'warn', msg });

  if (!p.name.trim()) err('프로필 이름이 비어 있습니다.');
  if (!p.components.length || p.components[0].id !== 'main') err("첫 번째 컴포넌트 id는 'main'이어야 합니다.");

  const ids = new Set<string>();
  for (const c of p.components) {
    if (!COMPONENT_ID.test(c.id)) err(`컴포넌트 id '${c.id}'는 영문/숫자만 쓸 수 있습니다.`);
    if (ids.has(c.id)) err(`컴포넌트 id '${c.id}'가 중복됩니다.`);
    ids.add(c.id);
    if (!c.caps.length) err(`컴포넌트 '${c.id}'에 capability가 없습니다.`);
    for (const inst of c.caps) {
      if (!resolveCap(p, inst.capId)) warn(`'${inst.capId}' 정의를 몰라서 미리보기가 정확하지 않습니다.`);
    }
  }

  if (!p.dashboard.state) warn('대시보드 상태가 지정되지 않았습니다.');

  const customs = usedCustomCaps(p);
  if (customs.length) {
    if (!p.namespace) warn('커스텀 capability를 쓰려면 네임스페이스가 필요합니다. (SETUP.md 참고)');
    else if (!NAMESPACE.test(p.namespace)) err('네임스페이스는 영문 소문자/숫자만 쓸 수 있습니다.');
  }
  const keys = new Set<string>();
  for (const spec of p.customCaps) {
    if (keys.has(spec.key)) err(`커스텀 capability id '${spec.key}'가 중복됩니다.`);
    keys.add(spec.key);
    issues.push(...validateCustomCap(spec));
  }
  for (const pref of p.preferences) issues.push(...validatePreference(pref, p.preferences));
  return issues;
}

/** 커스텀 capability 하나 검증 (편집 창에서도 사용) */
export function validateCustomCap(s: CustomCapSpec): Issue[] {
  const issues: Issue[] = [];
  const err = (msg: string) => issues.push({ level: 'error', msg });
  if (!CAP_NAME.test(s.name)) err(`이름 '${s.name}'은 영문으로 시작하고 영문/숫자/공백 2–36자여야 합니다.`);
  if (s.key !== camelName(s.name)) err(`'${s.name}'의 내부 id가 이름과 맞지 않습니다. 다시 저장해 주세요.`);
  if (!s.attributes.length && !s.buttons.length && !s.multiCommands?.length) err(`'${s.name}'에 속성이나 버튼이 하나도 없습니다.`);
  const names = new Set<string>();
  for (const a of s.attributes) {
    if (!ATTR_NAME.test(a.name)) err(`속성 '${a.name}'은 영문 소문자로 시작하는 camelCase여야 합니다.`);
    if (names.has(a.name)) err(`속성 '${a.name}'이 중복됩니다.`);
    names.add(a.name);
    if (a.type === 'string') {
      const ks = a.enum.map((e) => e.key);
      if (ks.some((k) => !k.trim())) err(`속성 '${a.name}'에 빈 값이 있습니다.`);
      if (new Set(ks).size !== ks.length) err(`속성 '${a.name}'의 값이 중복됩니다.`);
    }
    if (isTwoStateSwitch(a.displayType) && a.enum.length !== 2) err(`속성 '${a.name}': ${a.displayType}는 값이 정확히 2개여야 합니다.`);
    if (a.type !== 'string' && a.min !== undefined && a.max !== undefined && a.min >= a.max) err(`속성 '${a.name}': 최소값이 최대값보다 작아야 합니다.`);
  }
  const cmds = new Set(s.attributes.filter((a) => a.settable).map((a) => setterName(a.name)));
  for (const b of s.buttons) {
    if (!ATTR_NAME.test(b.command)) err(`버튼 명령 '${b.command}'은 camelCase여야 합니다.`);
    if (cmds.has(b.command)) err(`명령 '${b.command}'이 중복됩니다.`);
    cmds.add(b.command);
  }
  for (const m of s.multiCommands ?? []) {
    if (!ATTR_NAME.test(m.command)) err(`명령 '${m.command}'은 camelCase여야 합니다.`);
    if (cmds.has(m.command)) err(`명령 '${m.command}'이 중복됩니다.`);
    cmds.add(m.command);
    if (!m.args.length) err(`명령 '${m.command}'에 인자로 쓸 속성을 하나 이상 고르세요.`);
    for (const n of m.args) if (!names.has(n)) err(`명령 '${m.command}'의 인자 '${n}' 속성이 없습니다.`);
  }
  return issues;
}

const PREF_NAME = /^[A-Za-z][A-Za-z0-9]*$/;

/** 설정 항목 검증 (설정 패널에서도 사용) */
export function validatePreference(p: PreferenceDef, all: PreferenceDef[] = []): Issue[] {
  const issues: Issue[] = [];
  const err = (msg: string) => issues.push({ level: 'error', msg: `설정 '${p.name || '(이름 없음)'}': ${msg}` });
  if (p.preferenceId !== undefined) {
    if (!PREFERENCE_ID.test(p.preferenceId)) err('preferenceId 형식이 맞지 않습니다. (예: tempOffset, ns.myPref)');
    if (all.some((x) => x.uid !== p.uid && x.name === p.name)) err('같은 설정이 이미 있습니다.');
    if (!STANDARD_PREFS.some((s) => s.id === p.preferenceId)) {
      issues.push({ level: 'warn', msg: `설정 '${p.name}': 목록에 없는 기본 설정입니다. SmartThings에 실제로 있는 id인지 확인하세요.` });
    }
    return issues;
  }
  if (!PREF_NAME.test(p.name)) err('이름은 영문으로 시작하고 영문/숫자만 쓸 수 있습니다.');
  if (all.some((x) => x.uid !== p.uid && x.name === p.name)) err('이름이 중복됩니다.');
  if (!p.title.trim()) err('제목이 비어 있습니다.');

  if (p.type === 'integer' || p.type === 'number') {
    const ints = [p.min, p.max, p.default].filter((v) => v !== undefined) as number[];
    if (p.type === 'integer' && ints.some((v) => !Number.isInteger(v))) err('정수 설정에 소수가 있습니다.');
    if (p.min !== undefined && p.max !== undefined && p.min >= p.max) err('최소값이 최대값보다 작아야 합니다.');
    if (typeof p.default === 'number' && ((p.min !== undefined && p.default < p.min) || (p.max !== undefined && p.default > p.max))) {
      err('기본값이 범위를 벗어납니다.');
    }
  }
  if (p.type === 'enumeration') {
    const keys = p.options.map((o) => o.key);
    if (!keys.length) err('선택지가 없습니다.');
    if (keys.some((k) => !k.trim())) err('빈 선택지 값이 있습니다.');
    if (new Set(keys).size !== keys.length) err('선택지 값이 중복됩니다.');
    if (p.default !== undefined && !keys.includes(String(p.default))) err('기본값이 선택지에 없습니다.');
  }
  if (p.type === 'string') {
    if (p.minLength !== undefined && p.maxLength !== undefined && p.minLength > p.maxLength) err('최소 길이가 최대 길이보다 큽니다.');
    const len = String(p.default ?? '').length;
    if (len && p.maxLength !== undefined && len > p.maxLength) err('기본값이 최대 길이보다 깁니다.');
  }
  return issues;
}
