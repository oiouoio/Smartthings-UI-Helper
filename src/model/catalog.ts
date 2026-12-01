import type { AttributeDef, CapabilityDef, EnumOption, WidgetDef } from './types';

// ---- 헬퍼: 자주 쓰는 형태를 함수로 만든다 ----

const opts = (...pairs: [string, string][]): EnumOption[] => pairs.map(([key, label]) => ({ key, label }));

interface Base {
  id: string;
  name: string;
  group: string;
  description?: string;
}

/** 읽기 전용 숫자 센서 (온도, 습도 등) */
function numericSensor(b: Base, attr: string, unit: string, min: number, max: number, type: 'integer' | 'number' = 'number'): CapabilityDef {
  return {
    ...b,
    version: 1,
    custom: false,
    attributes: [{ name: attr, type, unit, min, max }],
    widgets: [{ displayType: 'state', label: b.name, attribute: attr }],
    dashboardState: `{{${attr}.value}} {{${attr}.unit}}`,
    canCondition: true,
    canAction: false,
  };
}

/** 읽기 전용 상태 센서 (모션, 열림 등) */
function enumSensor(b: Base, attr: string, values: EnumOption[]): CapabilityDef {
  return {
    ...b,
    version: 1,
    custom: false,
    attributes: [{ name: attr, type: 'string', enum: values }],
    widgets: [{ displayType: 'state', label: b.name, attribute: attr }],
    dashboardState: `{{${attr}.value}}`,
    canCondition: true,
    canAction: false,
  };
}

/** on/off 명령이 따로 있는 2상태 제어 (switch, lock, valve 등) */
function twoState(b: Base, attr: string, values: EnumOption[], on: string, off: string, onCommand: string, offCommand: string): CapabilityDef {
  const widget: WidgetDef = { displayType: 'switch', label: b.name, attribute: attr, on, off, onCommand, offCommand };
  return {
    ...b,
    version: 1,
    custom: false,
    attributes: [{ name: attr, type: 'string', enum: values }],
    widgets: [widget],
    dashboardState: `{{${attr}.value}}`,
    dashboardAction: widget,
    canCondition: true,
    canAction: true,
  };
}

/** setter로 값을 정하는 숫자 (밝기, 볼륨 등) */
function settableNumber(
  b: Base,
  attr: AttributeDef,
  displayType: 'slider' | 'stepper' | 'numberField' = 'slider',
): CapabilityDef {
  return {
    ...b,
    version: 1,
    custom: false,
    attributes: [attr],
    widgets: [{ displayType, label: b.name, attribute: attr.name }],
    dashboardState: `{{${attr.name}.value}} {{${attr.name}.unit}}`,
    canCondition: true,
    canAction: true,
  };
}

/** setter로 값을 고르는 목록 (모드 등) */
function settableEnum(b: Base, attr: string, setter: string, values: EnumOption[]): CapabilityDef {
  return {
    ...b,
    version: 1,
    custom: false,
    attributes: [{ name: attr, type: 'string', enum: values, setter }],
    widgets: [{ displayType: 'list', label: b.name, attribute: attr }],
    dashboardState: `{{${attr}.value}}`,
    canCondition: true,
    canAction: true,
  };
}

const onOff = opts(['on', 'On'], ['off', 'Off']);

// ---- 카탈로그 ----

export const STANDARD_CAPS: CapabilityDef[] = [
  // 제어
  twoState({ id: 'switch', name: 'Switch', group: '제어', description: '전원 켜기/끄기' }, 'switch', onOff, 'on', 'off', 'on', 'off'),
  settableNumber(
    { id: 'switchLevel', name: 'Dimmer', group: '제어', description: '밝기/레벨 0–100' },
    { name: 'level', type: 'integer', min: 0, max: 100, step: 1, unit: '%', setter: 'setLevel' },
  ),
  settableNumber(
    { id: 'colorTemperature', name: 'Color Temperature', group: '제어' },
    { name: 'colorTemperature', type: 'integer', min: 2700, max: 6500, step: 100, unit: 'K', setter: 'setColorTemperature' },
  ),
  {
    id: 'colorControl',
    name: 'Color',
    group: '제어',
    version: 1,
    custom: false,
    attributes: [
      { name: 'hue', type: 'number', min: 0, max: 100, setter: 'setHue' },
      { name: 'saturation', type: 'number', min: 0, max: 100, setter: 'setSaturation' },
    ],
    widgets: [{ displayType: 'colorPicker', label: 'Color', attribute: 'hue' }],
    canCondition: false,
    canAction: true,
  },
  settableNumber(
    { id: 'fanSpeed', name: 'Fan Speed', group: '제어' },
    { name: 'fanSpeed', type: 'integer', min: 0, max: 4, step: 1, setter: 'setFanSpeed' },
  ),
  {
    id: 'momentary',
    name: 'Momentary',
    group: '제어',
    description: '누르기 버튼',
    version: 1,
    custom: false,
    attributes: [],
    widgets: [{ displayType: 'pushButton', label: 'Momentary', buttons: [{ command: 'push', label: 'Push' }] }],
    canCondition: false,
    canAction: true,
  },
  {
    id: 'refresh',
    name: 'Refresh',
    group: '제어',
    description: '화면에 표시되지 않음',
    version: 1,
    custom: false,
    attributes: [],
    widgets: [],
    canCondition: false,
    canAction: false,
  },

  // 잠금/개폐
  twoState(
    { id: 'lock', name: 'Lock', group: '잠금/개폐' },
    'lock',
    opts(['locked', 'Locked'], ['unlocked', 'Unlocked'], ['unknown', 'Unknown']),
    'locked',
    'unlocked',
    'lock',
    'unlock',
  ),
  twoState(
    { id: 'doorControl', name: 'Door', group: '잠금/개폐' },
    'door',
    opts(['open', 'Open'], ['closed', 'Closed'], ['opening', 'Opening'], ['closing', 'Closing']),
    'open',
    'closed',
    'open',
    'close',
  ),
  twoState(
    { id: 'valve', name: 'Valve', group: '잠금/개폐' },
    'valve',
    opts(['open', 'Open'], ['closed', 'Closed']),
    'open',
    'closed',
    'open',
    'close',
  ),
  {
    id: 'windowShade',
    name: 'Window Shade',
    group: '잠금/개폐',
    version: 1,
    custom: false,
    attributes: [
      {
        name: 'windowShade',
        type: 'string',
        enum: opts(['open', 'Open'], ['closed', 'Closed'], ['partially open', 'Partially open'], ['opening', 'Opening'], ['closing', 'Closing']),
      },
    ],
    widgets: [
      { displayType: 'state', label: 'Window Shade', attribute: 'windowShade' },
      {
        displayType: 'pushButton',
        label: '',
        buttons: [
          { command: 'open', label: 'Open' },
          { command: 'pause', label: 'Pause' },
          { command: 'close', label: 'Close' },
        ],
      },
    ],
    dashboardState: '{{windowShade.value}}',
    canCondition: true,
    canAction: true,
  },
  settableNumber(
    { id: 'windowShadeLevel', name: 'Shade Level', group: '잠금/개폐' },
    { name: 'shadeLevel', type: 'integer', min: 0, max: 100, step: 1, unit: '%', setter: 'setShadeLevel' },
  ),

  // 냉난방
  settableEnum(
    { id: 'thermostatMode', name: 'Thermostat Mode', group: '냉난방' },
    'thermostatMode',
    'setThermostatMode',
    opts(['off', 'Off'], ['heat', 'Heat'], ['cool', 'Cool'], ['auto', 'Auto'], ['emergency heat', 'Emergency heat']),
  ),
  settableNumber(
    { id: 'thermostatHeatingSetpoint', name: 'Heating Setpoint', group: '냉난방' },
    { name: 'heatingSetpoint', type: 'number', min: 5, max: 35, step: 0.5, unit: '°C', setter: 'setHeatingSetpoint' },
    'stepper',
  ),
  settableNumber(
    { id: 'thermostatCoolingSetpoint', name: 'Cooling Setpoint', group: '냉난방' },
    { name: 'coolingSetpoint', type: 'number', min: 16, max: 32, step: 0.5, unit: '°C', setter: 'setCoolingSetpoint' },
    'stepper',
  ),
  enumSensor(
    { id: 'thermostatOperatingState', name: 'Operating State', group: '냉난방' },
    'thermostatOperatingState',
    opts(['idle', 'Idle'], ['heating', 'Heating'], ['cooling', 'Cooling'], ['fan only', 'Fan only']),
  ),
  settableEnum(
    { id: 'thermostatFanMode', name: 'Fan Mode', group: '냉난방' },
    'thermostatFanMode',
    'setThermostatFanMode',
    opts(['auto', 'Auto'], ['on', 'On'], ['circulate', 'Circulate']),
  ),

  // 환경 센서
  numericSensor({ id: 'temperatureMeasurement', name: 'Temperature', group: '환경 센서' }, 'temperature', '°C', -20, 50),
  numericSensor({ id: 'relativeHumidityMeasurement', name: 'Humidity', group: '환경 센서' }, 'humidity', '%', 0, 100),
  numericSensor({ id: 'illuminanceMeasurement', name: 'Illuminance', group: '환경 센서' }, 'illuminance', 'lux', 0, 10000),
  numericSensor({ id: 'carbonDioxideMeasurement', name: 'Carbon Dioxide', group: '환경 센서' }, 'carbonDioxide', 'ppm', 400, 5000),
  numericSensor({ id: 'airQualitySensor', name: 'Air Quality', group: '환경 센서' }, 'airQuality', 'CAQI', 0, 100, 'integer'),
  {
    id: 'dustSensor',
    name: 'Dust',
    group: '환경 센서',
    version: 1,
    custom: false,
    attributes: [
      { name: 'dustLevel', type: 'integer', unit: 'μg/m^3', min: 0, max: 500 },
      { name: 'fineDustLevel', type: 'integer', unit: 'μg/m^3', min: 0, max: 500 },
    ],
    widgets: [
      { displayType: 'state', label: 'PM10', attribute: 'dustLevel' },
      { displayType: 'state', label: 'PM2.5', attribute: 'fineDustLevel' },
    ],
    dashboardState: 'PM2.5 {{fineDustLevel.value}}',
    canCondition: true,
    canAction: false,
  },
  numericSensor({ id: 'ultravioletIndex', name: 'UV Index', group: '환경 센서' }, 'ultravioletIndex', '', 0, 11),
  numericSensor({ id: 'atmosphericPressureMeasurement', name: 'Pressure', group: '환경 센서' }, 'atmosphericPressure', 'kPa', 90, 110),

  // 보안 센서
  enumSensor({ id: 'motionSensor', name: 'Motion', group: '보안 센서' }, 'motion', opts(['active', 'Motion'], ['inactive', 'No motion'])),
  enumSensor({ id: 'contactSensor', name: 'Contact', group: '보안 센서' }, 'contact', opts(['open', 'Open'], ['closed', 'Closed'])),
  enumSensor({ id: 'presenceSensor', name: 'Presence', group: '보안 센서' }, 'presence', opts(['present', 'Present'], ['not present', 'Away'])),
  enumSensor({ id: 'waterSensor', name: 'Water Leak', group: '보안 센서' }, 'water', opts(['dry', 'Dry'], ['wet', 'Wet'])),
  enumSensor({ id: 'smokeDetector', name: 'Smoke', group: '보안 센서' }, 'smoke', opts(['clear', 'Clear'], ['detected', 'Detected'], ['tested', 'Tested'])),
  enumSensor({ id: 'tamperAlert', name: 'Tamper', group: '보안 센서' }, 'tamper', opts(['clear', 'Clear'], ['detected', 'Detected'])),
  enumSensor(
    { id: 'button', name: 'Button', group: '보안 센서', description: '버튼 이벤트' },
    'button',
    opts(['pushed', 'Pushed'], ['held', 'Held'], ['double', 'Double'], ['up', 'Up'], ['down', 'Down']),
  ),

  // 전력
  numericSensor({ id: 'battery', name: 'Battery', group: '전력' }, 'battery', '%', 0, 100, 'integer'),
  numericSensor({ id: 'powerMeter', name: 'Power', group: '전력' }, 'power', 'W', 0, 3000),
  numericSensor({ id: 'energyMeter', name: 'Energy', group: '전력' }, 'energy', 'kWh', 0, 10000),
  numericSensor({ id: 'voltageMeasurement', name: 'Voltage', group: '전력' }, 'voltage', 'V', 0, 250),

  // 미디어
  settableNumber(
    { id: 'audioVolume', name: 'Volume', group: '미디어' },
    { name: 'volume', type: 'integer', min: 0, max: 100, step: 1, unit: '%', setter: 'setVolume' },
  ),
  twoState({ id: 'audioMute', name: 'Mute', group: '미디어' }, 'mute', opts(['muted', 'Muted'], ['unmuted', 'Unmuted']), 'muted', 'unmuted', 'mute', 'unmute'),
  {
    id: 'mediaPlayback',
    name: 'Media Playback',
    group: '미디어',
    version: 1,
    custom: false,
    attributes: [{ name: 'playbackStatus', type: 'string', enum: opts(['playing', 'Playing'], ['paused', 'Paused'], ['stopped', 'Stopped']) }],
    widgets: [
      {
        displayType: 'playPause',
        label: 'Media Playback',
        attribute: 'playbackStatus',
        buttons: [
          { command: 'play', label: 'Play' },
          { command: 'pause', label: 'Pause' },
        ],
      },
    ],
    dashboardState: '{{playbackStatus.value}}',
    canCondition: true,
    canAction: true,
  },
];

/** SmartThings 기기 카테고리 → ocfDeviceType */
export const CATEGORIES: { name: string; ocf: string; icon: string }[] = [
  { name: 'Light', ocf: 'oic.d.light', icon: 'lightbulb' },
  { name: 'Switch', ocf: 'oic.d.switch', icon: 'toggle' },
  { name: 'SmartPlug', ocf: 'oic.d.smartplug', icon: 'plug' },
  { name: 'Thermostat', ocf: 'oic.d.thermostat', icon: 'thermometer' },
  { name: 'AirConditioner', ocf: 'oic.d.airconditioner', icon: 'snowflake' },
  { name: 'Fan', ocf: 'oic.d.fan', icon: 'fan' },
  { name: 'Blind', ocf: 'oic.d.blind', icon: 'blinds' },
  { name: 'SmartLock', ocf: 'oic.d.smartlock', icon: 'lock' },
  { name: 'GarageDoor', ocf: 'oic.d.garagedoor', icon: 'door' },
  { name: 'Valve', ocf: 'oic.d.watervalve', icon: 'droplet' },
  { name: 'ContactSensor', ocf: 'x.com.st.d.sensor.contact', icon: 'door' },
  { name: 'MotionSensor', ocf: 'x.com.st.d.sensor.motion', icon: 'activity' },
  { name: 'MultiFunctionalSensor', ocf: 'x.com.st.d.sensor.multifunction', icon: 'activity' },
  { name: 'LeakSensor', ocf: 'x.com.st.d.sensor.moisture', icon: 'droplet' },
  { name: 'SmokeDetector', ocf: 'x.com.st.d.sensor.smoke', icon: 'flame' },
  { name: 'AirPurifier', ocf: 'oic.d.airpurifier', icon: 'wind' },
  { name: 'Humidifier', ocf: 'x.com.st.d.humidifier', icon: 'droplet' },
  { name: 'Television', ocf: 'oic.d.tv', icon: 'tv' },
  { name: 'Speaker', ocf: 'oic.d.networkaudio', icon: 'speaker' },
  { name: 'RemoteController', ocf: 'x.com.st.d.remotecontroller', icon: 'remote' },
  { name: 'Others', ocf: 'oic.wk.d', icon: 'box' },
];
