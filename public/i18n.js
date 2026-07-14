const LANG = {
  zh: {
    headerSubtitle: '上传媒体，应用预设，下载结果',
    sectionUpload: '上传文件',
    dropText: '拖拽文件到此区域或点击浏览',
    dropHint: '支持常见音视频格式，最大 500 MB',
    uploadStatus: '上传中...',
    uploadDone: '上传完成',
    sectionProbe: '媒体信息',
    sectionNl: '自然语言描述效果',
    nlHint: '用自然语言描述你需要的效果，如 "水下人声加轻回声" 或 "降噪并调大音量"',
    nlPlaceholder: '例如 "水下人声加轻回声"',
    nlParseBtn: '用 LLM 解析',
    nlLoading: '调用 LLM 中...',
    sectionIntent: '确认效果',
    intentExecute: '执行',
    intentCancel: '取消',
    sectionPreset: '手动选择预设',
    presetLabel: '预设',
    applyBtn: '应用预设',
    sectionTask: '处理进度',
    taskProcessing: '处理中...',
    taskDone: '完成！',
    taskFailed: '失败',
    taskTimeout: '超时',
    taskCancelled: '已取消',
    downloadBtn: '下载结果',
    sectionRealtime: '实时预览',
    rtPresetLabel: '预设',
    rtSampleLabel: '采样率',
    rtStartBtn: '开始预览',
    rtStopBtn: '停止',
    sectionObs: 'OBS 桥接',
    obsPresetLabel: '预设',
    obsSetPreset: '设置预设',
    obsClearPreset: '清除预设',
    clarityPrefix: '请补充说明',
    noFile: '请先上传文件',
    uploading: '上传中...',
    statusRunning: '运行中',
    format: '格式',
    duration: '时长',
    fileSize: '文件大小',
    bitrate: '码率',
    streams: '流',
  },
  en: {
    headerSubtitle: 'Upload media, apply presets, download results',
    sectionUpload: 'Upload',
    dropText: 'Drop a media file here or click to browse',
    dropHint: 'All common formats supported &middot; max 500 MB',
    uploadStatus: 'Uploading...',
    uploadDone: 'Upload complete',
    sectionProbe: 'Media Info',
    sectionNl: 'Describe Effect',
    nlHint: 'Describe what you want in natural language, e.g. "underwater voice with light echo"',
    nlPlaceholder: 'e.g. "underwater voice with light echo"',
    nlParseBtn: 'Parse with LLM',
    nlLoading: 'Calling LLM...',
    sectionIntent: 'Confirm Effect',
    intentExecute: 'Execute',
    intentCancel: 'Cancel',
    sectionPreset: 'Apply Preset (Manual)',
    presetLabel: 'Preset',
    applyBtn: 'Apply Preset',
    sectionTask: 'Progress',
    taskProcessing: 'Processing...',
    taskDone: 'Done!',
    taskFailed: 'Failed',
    taskTimeout: 'Timeout',
    taskCancelled: 'Cancelled',
    downloadBtn: 'Download Result',
    sectionRealtime: 'Realtime Preview',
    rtPresetLabel: 'Preset',
    rtSampleLabel: 'Sample Rate',
    rtStartBtn: 'Start Preview',
    rtStopBtn: 'Stop',
    sectionObs: 'OBS Bridge',
    obsPresetLabel: 'Preset',
    obsSetPreset: 'Set Preset',
    obsClearPreset: 'Clear Preset',
    clarityPrefix: 'Please clarify:',
    noFile: 'Please upload a file first',
    uploading: 'Uploading...',
    statusRunning: 'Running',
    format: 'Format',
    duration: 'Duration',
    fileSize: 'File size',
    bitrate: 'Bitrate',
    streams: 'Streams',
  },
};

let _currentLang = 'zh';

function t(key) {
  return LANG[_currentLang][key] || LANG.en[key] || key;
}

function setLang(lang) {
  _currentLang = lang;
  document.getElementById('lang-toggle').textContent = lang === 'zh' ? 'EN' : '中文';
  document.getElementById('header-subtitle').innerHTML = t('headerSubtitle');
  document.getElementById('section-upload').textContent = t('sectionUpload');
  document.getElementById('drop-text').textContent = t('dropText');
  document.getElementById('drop-hint').innerHTML = t('dropHint');
  document.getElementById('section-probe').textContent = t('sectionProbe');
  document.getElementById('section-nl').textContent = t('sectionNl');
  document.getElementById('nl-hint').textContent = t('nlHint');
  document.getElementById('nl-input').placeholder = t('nlPlaceholder');
  document.getElementById('nl-parse-btn').textContent = t('nlParseBtn');
  document.getElementById('section-intent').textContent = t('sectionIntent');
  document.getElementById('intent-execute-btn').textContent = t('intentExecute');
  document.getElementById('intent-cancel-btn').textContent = t('intentCancel');
  document.getElementById('section-preset').textContent = t('sectionPreset');
  document.getElementById('preset-label').textContent = t('presetLabel');
  document.getElementById('apply-btn').textContent = t('applyBtn');
  document.getElementById('section-task').textContent = t('sectionTask');
  document.getElementById('section-realtime').textContent = t('sectionRealtime');
  document.getElementById('rt-preset-label').textContent = t('rtPresetLabel');
  document.getElementById('rt-sample-label').textContent = t('rtSampleLabel');
  document.getElementById('rt-start-btn').textContent = t('rtStartBtn');
  document.getElementById('rt-stop-btn').textContent = t('rtStopBtn');
  document.getElementById('section-obs').textContent = t('sectionObs');
  document.getElementById('obs-preset-label').textContent = t('obsPresetLabel');
  document.getElementById('obs-preset-btn').textContent = t('obsSetPreset');
  document.getElementById('obs-preset-stop').textContent = t('obsClearPreset');
}

function getLang() { return _currentLang; }

document.getElementById('lang-toggle').addEventListener('click', () => {
  setLang(getLang() === 'zh' ? 'en' : 'zh');
});
