// 핵심 모델
// 표준 capability와 커스텀 capability를 같은 구조(CapabilityDef)로 표현한다.
// 미리보기와 export는 이 구조 하나만 보고 동작한다.

export type ValueType = 'string' | 'integer' | 'number';

/** SmartThings presentation의 displayType. colorPicker는 미리보기 전용(표준 전용). */
export type DisplayType =
  | 'switch' // on/off 명령이 따로 있는 스위치 (예: switch, lock)
  | 'toggleSwitch' // setter 하나로 두 값을 오가는 스위치
  | 'standbyPowerSwitch' // toggleSwitch와 같은 구조, 켜짐/대기 전원 아이콘으로 보임
  | 'slider'
  | 'list'
  | 'state'
  | 'pushButton'
  | 'numberField'
  | 'textField'
  | 'stepper'
  | 'playPause'
  | 'colorPicker';

export interface EnumOption {
  key: string; // 실제 값
  label: string; // 화면 표시
}

export interface AttributeDef {
  name: string;
  type: ValueType;
  enum?: EnumOption[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** 값을 설정하는 명령(인자 1개). 없으면 읽기 전용. */
  setter?: string;
}

export interface ButtonDef {
  command: string; // 인자 없는 명령
  label: string;
}

/** 인자 여러 개를 받는 명령. 자동화 동작에서만 multiArgCommand로 보인다. */
export interface MultiArgCommandDef {
  command: string;
  label: string;
  /** 인자로 쓸 속성 이름. 인자의 형태·범위·값 목록은 그 속성을 그대로 따른다. */
  args: string[];
}

export interface WidgetDef {
  displayType: DisplayType;
  label: string;
  /** 상태를 보여줄 속성 이름 */
  attribute?: string;
  /** switch: on/off 상태값과 명령 */
  on?: string;
  off?: string;
  onCommand?: string;
  offCommand?: string;
  /** pushButton / playPause: 인자 없는 명령들 */
  buttons?: ButtonDef[];
}

export interface CapabilityDef {
  id: string; // 'switch' 또는 'namespace.camelName'
  name: string;
  version: number;
  custom: boolean;
  group: string; // 팔레트 분류
  attributes: AttributeDef[];
  widgets: WidgetDef[]; // 상세 화면 카드 (순서대로)
  /** 대시보드 상태 문구 템플릿. 예: '{{level.value}} %' */
  dashboardState?: string;
  /** 대시보드 버튼으로 쓸 위젯 (switch/toggleSwitch/standbyPowerSwitch만) */
  dashboardAction?: WidgetDef;
  /** 자동화 동작 전용 여러 인자 명령 */
  multiCommands?: MultiArgCommandDef[];
  /** 자동화에서 조건/동작으로 쓸 수 있는지 */
  canCondition: boolean;
  canAction: boolean;
  description?: string;
}

/** 프로필에서 속성 범위/허용값을 덮어쓰기 (profile config.values) */
export interface AttrOverride {
  min?: number;
  max?: number;
  step?: number;
  enabledValues?: string[];
}

export interface CapInstance {
  uid: string;
  capId: string;
  /** 상세 화면에 보일지 (false면 프로필에만 포함) */
  showInDetail: boolean;
  inConditions: boolean;
  inActions: boolean;
  overrides: Record<string, AttrOverride>;
}

export interface ComponentNode {
  uid: string;
  id: string; // 'main', 'switch1' ...
  label: string;
  caps: CapInstance[];
}

export interface DashboardRef {
  capUid: string;
}

/** 커스텀 capability 작성 양식. CapabilityDef로 변환해서 쓴다. */
export interface CustomAttrSpec {
  name: string;
  type: ValueType;
  enum: EnumOption[]; // string일 때 비어있으면 자유 문자열
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  settable: boolean;
  displayType: DisplayType;
  label: string;
}

export interface CustomCapSpec {
  key: string; // 내부 식별자 (camelName)
  name: string; // 'Fan Speed Mode'
  attributes: CustomAttrSpec[];
  buttons: ButtonDef[];
  /** 없을 수 있음 (이 기능 전에 저장한 프로젝트) */
  multiCommands?: MultiArgCommandDef[];
  dashboardStateAttr?: string;
  dashboardActionAttr?: string; // toggleSwitch / standbyPowerSwitch 속성만
}

export interface Project {
  name: string; // 프로필 이름
  deviceLabel: string; // 미리보기용 기기 이름
  category: string;
  ocfDeviceType: string;
  mnmn: string;
  namespace: string;
  components: ComponentNode[];
  customCaps: CustomCapSpec[];
  preferences: PreferenceDef[];
  dashboard: { state?: DashboardRef; action?: DashboardRef };
}

// ---- 설정 화면 (profile preferences) ----

export type PrefType = 'integer' | 'number' | 'boolean' | 'enumeration' | 'string';

export interface PreferenceDef {
  uid: string;
  name: string; // device.preferences.<name>
  title: string;
  description?: string;
  required: boolean;
  type: PrefType;
  /** integer / number */
  min?: number;
  max?: number;
  /** enumeration */
  options: EnumOption[];
  /** string */
  stringType?: 'text' | 'paragraph' | 'password';
  minLength?: number;
  maxLength?: number;
  default?: string | number | boolean;
  /** SmartThings 표준 설정 참조 (있으면 정의 없이 `preferenceId`로 내보냄) */
  preferenceId?: string;
}
