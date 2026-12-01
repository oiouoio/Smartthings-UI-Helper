// 핵심 모델
// 표준 capability와 커스텀 capability를 같은 구조(CapabilityDef)로 표현한다.
// 미리보기와 export는 이 구조 하나만 보고 동작한다.

export type ValueType = 'string' | 'integer' | 'number';

/** SmartThings presentation의 displayType. colorPicker는 미리보기 전용(표준 전용). */
export type DisplayType =
  | 'switch' // on/off 명령이 따로 있는 스위치 (예: switch, lock)
  | 'toggleSwitch' // setter 하나로 두 값을 오가는 스위치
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
  /** 대시보드 버튼으로 쓸 위젯 (switch/toggleSwitch만) */
  dashboardAction?: WidgetDef;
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
  dashboardStateAttr?: string;
  dashboardActionAttr?: string; // toggleSwitch 속성만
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
