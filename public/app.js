// State
let currentFileId = null;
let currentTaskId = null;
let presetsData = [];
let pollTimer = null;
let confirmedIntent = null;

// Vision DOM refs
const visionSection = document.getElementById('vision-section');
const visionSampleRate = document.getElementById('vision-sample-rate');
const visionLang = document.getElementById('vision-lang');
const visionOcrBtn = document.getElementById('vision-ocr-btn');
const visionLoading = document.getElementById('vision-loading');
const visionStatus = document.getElementById('vision-status');
const visionResult = document.getElementById('vision-result');
const visionError = document.getElementById('vision-error');

// DOM refs
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const uploadProgress = document.getElementById('upload-progress');
const uploadFill = document.getElementById('upload-fill');
const uploadStatus = document.getElementById('upload-status');
const uploadError = document.getElementById('upload-error');
const probeSection = document.getElementById('probe-section');
const probeContent = document.getElementById('probe-content');
const nlSection = document.getElementById('nl-section');
const nlInput = document.getElementById('nl-input');
const nlParseBtn = document.getElementById('nl-parse-btn');
const nlLoading = document.getElementById('nl-loading');
const nlStatus = document.getElementById('nl-status');
const nlError = document.getElementById('nl-error');
const intentSection = document.getElementById('intent-section');
const intentContent = document.getElementById('intent-content');
const intentExecuteBtn = document.getElementById('intent-execute-btn');
const intentCancelBtn = document.getElementById('intent-cancel-btn');
const presetSection = document.getElementById('preset-section');
const presetSelect = document.getElementById('preset-select');
const paramFields = document.getElementById('param-fields');
const applyBtn = document.getElementById('apply-btn');
const taskProgress = document.getElementById('task-progress');
const taskFill = document.getElementById('task-fill');
const taskStatus = document.getElementById('task-status');
const taskError = document.getElementById('task-error');
const downloadSection = document.getElementById('download-section');
const downloadLink = document.getElementById('download-link');

// ── Drag & Drop ──────────────────────────────────────────

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => { e.preventDefault(); dropZone.classList.remove('dragover'); handleFile(e.dataTransfer.files[0]); });
fileInput.addEventListener('change', () => { if (fileInput.files[0]) handleFile(fileInput.files[0]); });

// ── Upload ──────────────────────────────────────────────

async function handleFile(file) {
  clearAllState();
  uploadError.hidden = true;
  dropZone.hidden = true;
  uploadProgress.hidden = false;
  uploadFill.style.width = '0%';
  uploadStatus.textContent = t('uploading');

  const maxBytes = 500 * 1024 * 1024;
  if (file.size > maxBytes) {
    showUploadError(`File exceeds 500 MB limit (${(file.size / 1024 / 1024).toFixed(1)} MB)`);
    return;
  }

  const formData = new FormData();
  formData.append('file', file);

  try {
    const resp = await fetch('/api/upload', { method: 'POST', body: formData });
    if (!resp.ok) {
      const err = await resp.json();
      showUploadError(err.error || 'Upload failed');
      return;
    }
    const data = await resp.json();
    uploadFill.style.width = '100%';
    uploadStatus.textContent = t('uploadDone');
    currentFileId = data.fileId;
    showProbeInfo(data.mediaInfo);
    await loadPresets();
    uploadProgress.hidden = true;
    nlSection.hidden = false;
    presetSection.hidden = false;
    visionSection.hidden = false;
    nlParseBtn.disabled = false;
  } catch (e) {
    showUploadError(e.message);
  }
}

function showUploadError(msg) {
  dropZone.hidden = false;
  uploadProgress.hidden = true;
  uploadError.hidden = false;
  uploadError.textContent = msg;
}

// ── Probe Info ───────────────────────────────────────────

function showProbeInfo(info) {
  probeSection.hidden = false;
  let html = '<table class="probe-table">';
  html += `<tr><th>${t('format')}</th><td>${info.format || 'unknown'}</td></tr>`;
  html += `<tr><th>${t('duration')}</th><td>${info.duration ? formatDuration(info.duration) : 'unknown'}</td></tr>`;
  html += `<tr><th>${t('fileSize')}</th><td>${formatSize(info.size)}</td></tr>`;
  html += `<tr><th>${t('bitrate')}</th><td>${info.bitrate ? `${(info.bitrate / 1000).toFixed(0)} kb/s` : 'unknown'}</td></tr>`;
  html += `<tr><th>${t('streams')}</th><td>`;

  if (info.video && info.video.length > 0) {
    for (const s of info.video) {
      html += `<div style="margin-bottom:6px"><span class="stream-badge video">Video</span> ${s.codec} &middot; ${s.width}x${s.height} &middot; ${s.frameRate || '?'} fps</div>`;
    }
  }
  if (info.audio && info.audio.length > 0) {
    for (const s of info.audio) {
      html += `<div style="margin-bottom:6px"><span class="stream-badge audio">Audio</span> ${s.codec} &middot; ${s.sampleRate} Hz &middot; ${s.channels} ch</div>`;
    }
  }
  if ((!info.video || info.video.length === 0) && (!info.audio || info.audio.length === 0)) {
    html += '<span class="text-muted">No recognized media streams</span>';
  }
  html += '</td></tr></table>';
  probeContent.innerHTML = html;
}

function formatDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── NL Parse ─────────────────────────────────────────────

nlInput.addEventListener('input', () => {
  nlParseBtn.disabled = nlInput.value.trim().length === 0 || !currentFileId;
});

nlParseBtn.addEventListener('click', async () => {
  const desc = nlInput.value.trim();
  if (!desc || !currentFileId) return;

  nlError.hidden = true;
  intentSection.hidden = true;
  nlLoading.hidden = false;
  nlStatus.textContent = t('nlLoading');
  nlParseBtn.disabled = true;

  try {
    const resp = await fetch('/api/intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: desc, fileId: currentFileId }),
    });
    const data = await resp.json();
    nlLoading.hidden = true;
    nlParseBtn.disabled = false;

    if (data.kind === 'ready') {
      confirmedIntent = data;
      showIntentConfirmation(data);
    } else if (data.kind === 'need_clarification') {
      showClarification(data);
    } else {
      nlError.hidden = false;
      nlError.textContent = data.error || 'Could not parse request.';
    }
  } catch (e) {
    nlLoading.hidden = true;
    nlParseBtn.disabled = false;
    nlError.hidden = false;
    nlError.textContent = e.message;
  }
});

function showIntentConfirmation(data) {
  intentSection.hidden = false;
  const exp = data.explanation || {};
  const effects = data.intent?.effects || [];
  let html = '';

  if (exp.summary) {
    html += `<p class="intent-summary">${exp.summary}</p>`;
  }

  for (const eff of effects) {
    html += `<div class="intent-effect">`;
    html += `<span class="intent-effect-name">${eff.type}</span>`;
    if (eff.params && Object.keys(eff.params).length > 0) {
      html += '<div class="intent-params">';
      for (const [k, v] of Object.entries(eff.params)) {
        html += `<span class="intent-param-tag">${k}=${v}</span>`;
      }
      html += '</div>';
    }
    if (eff.note) {
      html += `<p class="intent-note">${eff.note}</p>`;
    }
    html += '</div>';
  }

  if (exp.warnings && exp.warnings.length > 0) {
    html += '<div class="intent-warnings">';
    for (const w of exp.warnings) {
      html += `<p class="intent-warning">⚠ ${w}</p>`;
    }
    html += '</div>';
  }

  intentContent.innerHTML = html;
}

function showClarification(data) {
  intentSection.hidden = false;
  const questions = data.questions || ['Could you provide more details?'];
  let html = `<p class="text-muted">${t('clarityPrefix')}</p><ul class="clarity-list">`;
  for (const q of questions) {
    html += `<li>${q}</li>`;
  }
  html += '</ul>';
  if (data.partialIntent?.effects) {
    html += '<p class="text-muted" style="margin-top:12px">Partially detected:</p>';
    for (const eff of data.partialIntent.effects) {
      html += `<span class="intent-effect-name">${eff.type}</span> `;
    }
  }
  intentContent.innerHTML = html;
  intentExecuteBtn.disabled = true;
}

// ── Intent Execute ────────────────────────────────────────

intentExecuteBtn.addEventListener('click', async () => {
  if (!confirmedIntent || !currentFileId) return;

  const effects = confirmedIntent.intent?.effects;
  if (!effects || effects.length === 0) return;

  // Take the first effect and apply it
  const effect = effects[0];
  intentSection.hidden = true;
  startTask(effect.type, effect.params || {});
});

intentCancelBtn.addEventListener('click', () => {
  intentSection.hidden = true;
  confirmedIntent = null;
});

// ── Presets (manual) ──────────────────────────────────────

async function loadPresets() {
  try {
    const resp = await fetch('/api/presets');
    const data = await resp.json();
    presetsData = data.presets;

    presetSelect.innerHTML = '<option value="">-- Select preset --</option>';
    for (const p of presetsData) {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = `${p.name} (${p.domain})`;
      presetSelect.appendChild(opt);
    }
    presetSelect.addEventListener('change', renderParamFields);
  } catch (e) {
    console.error('Failed to load presets:', e);
  }
}

function renderParamFields() {
  const name = presetSelect.value;
  const preset = presetsData.find(p => p.name === name);
  paramFields.innerHTML = '';

  if (!preset) return;

  const entries = Object.entries(preset.params || {});
  if (entries.length === 0) {
    paramFields.innerHTML = '<p class="text-muted" style="font-size:0.85rem">No parameters.</p>';
    return;
  }

  for (const [key, schema] of entries) {
    const displayKey = key.includes('.') ? key.split('.').pop() : key;
    const isRange = schema.min !== undefined && schema.max !== undefined;
    const hasEnum = schema.enum && schema.enum.length > 0;
    const defaultValue = schema.default ?? (isRange ? schema.min : '');

    const field = document.createElement('div');
    field.className = 'param-field';
    const label = document.createElement('label');
    label.textContent = displayKey;
    field.appendChild(label);

    if (hasEnum) {
      const select = document.createElement('select');
      select.name = key;
      for (const opt of schema.enum) {
        const o = document.createElement('option');
        o.value = String(opt);
        o.textContent = String(opt);
        if (opt === defaultValue) o.selected = true;
        select.appendChild(o);
      }
      field.appendChild(select);
    } else if (isRange) {
      const range = document.createElement('input');
      range.type = 'range';
      range.name = key;
      range.min = String(schema.min);
      range.max = String(schema.max);
      range.step = schema.integer ? '1' : '0.01';
      range.value = String(defaultValue);
      const valueDisplay = document.createElement('span');
      valueDisplay.className = 'param-value';
      valueDisplay.textContent = range.value;
      range.addEventListener('input', () => { valueDisplay.textContent = range.value; });
      field.appendChild(range);
      field.appendChild(valueDisplay);
    } else {
      const input = document.createElement('input');
      input.type = 'number';
      input.name = key;
      input.step = '0.01';
      input.value = String(defaultValue);
      if (schema.min !== undefined) input.min = String(schema.min);
      if (schema.max !== undefined) input.max = String(schema.max);
      field.appendChild(input);
    }

    paramFields.appendChild(field);
  }
}

applyBtn.addEventListener('click', async () => {
  const presetName = presetSelect.value;
  if (!presetName || !currentFileId) return;

  const preset = presetsData.find(p => p.name === presetName);
  if (!preset) return;

  const params = {};
  const paramFieldEls = paramFields.querySelectorAll('[name]');
  for (const el of paramFieldEls) {
    const key = el.name.includes('.') ? el.name.split('.').pop() : el.name;
    let val = el.type === 'range' ? parseFloat(el.value) : el.value;
    if (el.type === 'number') val = parseFloat(val);
    params[key] = val;
  }

  startTask(presetName, params);
});

// ── Task execution ────────────────────────────────────────

async function startTask(presetName, params) {
  taskError.hidden = true;
  downloadSection.hidden = true;
  taskProgress.hidden = false;
  taskFill.style.width = '0%';
  taskStatus.textContent = t('taskProcessing');

  try {
    const resp = await fetch('/api/apply-preset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId: currentFileId, preset: presetName, params }),
    });
    if (!resp.ok) {
      const err = await resp.json();
      showTaskError(err.error || 'Failed to start task');
      return;
    }
    const data = await resp.json();
    currentTaskId = data.taskId;
    startPolling(data.taskId);
  } catch (e) {
    showTaskError(e.message);
  }
}

function startPolling(taskId) {
  let attempts = 0;
  const maxAttempts = 600;

  taskStatus.textContent = `${t('statusRunning')}...`;

  pollTimer = setInterval(async () => {
    attempts++;
    if (attempts > maxAttempts) {
      clearInterval(pollTimer);
      showTaskError('Task timed out (no response after 10 min)');
      return;
    }

    try {
      const resp = await fetch(`/api/task/${taskId}`);
      if (!resp.ok) { clearInterval(pollTimer); showTaskError('Task lookup failed'); return; }
      const data = await resp.json();

      taskFill.style.width = `${data.progress}%`;
      taskStatus.textContent = `${data.status} (${data.progress}%)`;

      if (data.status === 'done') {
        clearInterval(pollTimer);
        taskFill.style.width = '100%';
        taskStatus.textContent = t('taskDone');
        downloadLink.href = `/api/download/${taskId}`;
        downloadLink.textContent = t('downloadBtn');
        downloadSection.hidden = false;
      } else if (['failed', 'timeout', 'cancelled'].includes(data.status)) {
        clearInterval(pollTimer);
        showTaskError(data.error || `Task ${data.status}`);
      }
    } catch (e) {
      clearInterval(pollTimer);
      showTaskError(e.message);
    }
  }, 1000);
}

function showTaskError(msg) {
  taskProgress.hidden = true;
  taskError.hidden = false;
  taskError.textContent = msg;
}

// ── Utilities ─────────────────────────────────────────────

function clearAllState() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  currentTaskId = null;
  confirmedIntent = null;
  probeSection.hidden = true;
  nlSection.hidden = true;
  intentSection.hidden = true;
  presetSection.hidden = true;
  taskProgress.hidden = true;
  taskError.hidden = true;
  downloadSection.hidden = true;
  nlLoading.hidden = true;
  nlError.hidden = true;
  paramFields.innerHTML = '';
  nlParseBtn.disabled = true;
  visionSection.hidden = true;
  visionResult.hidden = true;
  visionError.hidden = true;
  visionLoading.hidden = true;
}

// ── Vision OCR ────────────────────────────────────────────

visionOcrBtn.addEventListener('click', async () => {
  if (!currentFileId) return;

  visionError.hidden = true;
  visionResult.hidden = true;
  visionLoading.hidden = false;
  visionStatus.textContent = 'Running OCR...';
  visionOcrBtn.disabled = true;

  const sampleRate = parseFloat(visionSampleRate.value) || 1;
  const lang = visionLang.value.trim() || 'en';

  try {
    const resp = await fetch('/api/vision/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId: currentFileId, sampleRate, lang }),
    });
    const data = await resp.json();
    visionLoading.hidden = true;
    visionOcrBtn.disabled = false;

    if (!resp.ok || !data.success) {
      visionError.hidden = false;
      visionError.textContent = data.error || 'OCR failed';
      return;
    }

    const frames = data.data.frames || [];
    if (frames.length === 0) {
      visionResult.innerHTML = '<p class="text-muted">No text detected.</p>';
    } else {
      let html = `<p class="text-muted">OCR completed in ${data.durationMs}ms, ${frames.length} frame(s)</p>`;
      for (const f of frames) {
        const valid = f.texts.filter(t => !t.error);
        if (valid.length === 0) continue;
        html += `<div class="ocr-frame"><strong>@ ${f.t}s</strong><ul>`;
        for (const t of valid) {
          html += `<li><span class="ocr-text">${escapeHtml(t.text)}</span> <span class="ocr-conf">(${(t.conf * 100).toFixed(0)}%)</span></li>`;
        }
        html += '</ul></div>';
      }
      visionResult.innerHTML = html;
    }
    visionResult.hidden = false;
  } catch (e) {
    visionLoading.hidden = true;
    visionOcrBtn.disabled = false;
    visionError.hidden = false;
    visionError.textContent = e.message;
  }
});

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}
