#!/usr/bin/env python3
"""
ffmpeg-toolchain GUI — PySide6 desktop application.

Usage:
    python workers/gui/main.py
    toolchain gui
"""

import json
import os
import subprocess
import sys
import tempfile
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional, Union

from PySide6.QtCore import QThread, Signal, Qt
from PySide6.QtGui import QAction, QFont
from PySide6.QtWidgets import (
    QApplication, QMainWindow, QWidget, QVBoxLayout, QHBoxLayout,
    QTabWidget, QLabel, QLineEdit, QPushButton, QComboBox,
    QSlider, QSpinBox, QDoubleSpinBox, QTextEdit, QListWidget,
    QListWidgetItem, QProgressBar, QFileDialog, QMessageBox,
    QGroupBox, QFormLayout, QCheckBox, QSplitter, QFrame,
    QScrollArea, QGridLayout,
)


# ── Find toolchain CLI ──────────────────────────────────────────────

def find_toolchain_cli() -> list[str]:
    """Locate toolchain CLI: on PATH, or relative to this script. Returns argv list."""
    # 1) Try PATH (toolchain.cmd on Windows, toolchain on Unix)
    for name in ('toolchain.cmd', 'toolchain'):
        try:
            r = subprocess.run([name, '--help'], capture_output=True, text=True, timeout=5)
            if r.returncode == 0:
                return [name]
        except (FileNotFoundError, subprocess.TimeoutExpired):
            pass
    # 2) Relative to workers/gui/
    candidates = [
        Path(__file__).resolve().parent.parent.parent / 'dist' / 'cli' / 'main.js',
        Path(__file__).resolve().parent.parent.parent / 'src' / 'cli' / 'main.ts',
    ]
    node_paths = ['node', 'node.exe']
    for script in candidates:
        if script.exists():
            for node in node_paths:
                try:
                    r = subprocess.run([node, '--version'], capture_output=True, timeout=5)
                    if r.returncode == 0:
                        return [node, str(script)]
                except (FileNotFoundError, subprocess.TimeoutExpired):
                    pass
    raise RuntimeError('Cannot find toolchain CLI. Ensure toolchain is on PATH or node is available.')


def _decode(b: bytes) -> str:
    try:
        return b.decode('utf-8')
    except UnicodeDecodeError:
        try:
            return b.decode(sys.getdefaultencoding())
        except UnicodeDecodeError:
            return b.decode('utf-8', errors='replace')


@dataclass
class ToolchainResult:
    returncode: int
    stdout: str
    stderr: str


def _run_toolchain(args: list[str], timeout: int = 120) -> ToolchainResult:
    cli = find_toolchain_cli()
    r = subprocess.run(cli + args, capture_output=True, text=False, timeout=timeout)
    return ToolchainResult(r.returncode, _decode(r.stdout), _decode(r.stderr))


def _run_toolchain_streaming(args: list[str]) -> subprocess.Popen:
    cli = find_toolchain_cli()
    return subprocess.Popen(cli + args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=False, bufsize=0)


# ── Backend (toolchain CLI wrapper) ─────────────────────────────────




@dataclass
class PresetInfo:
    name: str
    domain: str
    description: str
    params: list = field(default_factory=list)


@dataclass
class ParamInfo:
    key: str
    description: str
    type: str
    default: Union[float, int, str, bool] = 0
    min: Optional[Union[float, int]] = None
    max: Optional[Union[float, int]] = None
    choices: Optional[list] = None


def fetch_presets() -> list[PresetInfo]:
    r = _run_toolchain(['preset', 'list', '--json'], timeout=15)
    if r.returncode != 0:
        raise RuntimeError(f'Failed to list presets: {r.stderr.strip()}')
    data = json.loads(r.stdout)
    result = []
    for p in data:
        params = []
        for param in p.get('params', []):
            params.append(ParamInfo(
                key=param['key'],
                description=param['description'],
                type=param.get('type', 'number'),
                default=param.get('default', 0),
                min=param.get('min'),
                max=param.get('max'),
                choices=param.get('choices'),
            ))
        result.append(PresetInfo(
            name=p['name'],
            domain=p['domain'],
            description=p['description'],
            params=params,
        ))
    return result


def probe_media(path: str) -> dict:
    r = _run_toolchain(['probe', path], timeout=30)
    if r.returncode != 0:
        raise RuntimeError(f'Probe failed: {r.stderr.strip()}')
    return json.loads(r.stdout)


def apply_preset(name: str, input_path: str, output_path: str, params: dict,
                 dry_run: bool = False) -> subprocess.CompletedProcess:
    args = ['preset', 'apply', name, '--input', input_path, '--output', output_path]
    if params:
        param_str = ','.join(f'{k}={v}' for k, v in params.items())
        args += ['--param', param_str]
    if dry_run:
        args.append('--dry-run')
    return _run_toolchain(args)


def process_media(input_path: str, description: str, output_path: str,
                  dry_run: bool = False) -> subprocess.CompletedProcess:
    args = ['process', input_path, '--describe', description]
    if output_path:
        args += ['--output', output_path]
    if dry_run:
        args.append('--dry-run')
    return _toolchain(args, timeout=300)


def run_batch(preset_name: str, files: list[str], params: dict,
              dry_run: bool = False) -> subprocess.CompletedProcess:
    args = ['batch', '--preset', preset_name]
    if params:
        param_str = ','.join(f'{k}={v}' for k, v in params.items())
        args += ['--param', param_str]
    if dry_run:
        args.append('--dry-run')
    args += files
    return _toolchain(args, timeout=600)


# ── Async worker thread ─────────────────────────────────────────────

class WorkerThread(QThread):
    finished = Signal(object, object)  # (result, error)
    progress = Signal(str)

    def __init__(self, fn, *args, **kwargs):
        super().__init__()
        self.fn = fn
        self.args = args
        self.kwargs = kwargs

    def run(self):
        try:
            result = self.fn(*self.args, **self.kwargs)
            self.finished.emit(result, None)
        except Exception as e:
            self.finished.emit(None, str(e))


# ── Presets Tab ─────────────────────────────────────────────────────

class PresetsTab(QWidget):
    log_signal = Signal(str)

    def __init__(self, backend_methods):
        super().__init__()
        self.backend = backend_methods
        self._presets: list[PresetInfo] = []
        self._param_widgets: dict[str, QWidget] = {}
        self._init_ui()
        self._load_presets()

    def _init_ui(self):
        layout = QVBoxLayout(self)

        top = QHBoxLayout()
        top.addWidget(QLabel('Preset:'))
        self.preset_combo = QComboBox()
        self.preset_combo.currentIndexChanged.connect(self._on_preset_changed)
        top.addWidget(self.preset_combo, 1)
        layout.addLayout(top)

        self.desc_label = QLabel('')
        self.desc_label.setWordWrap(True)
        layout.addWidget(self.desc_label)

        self.param_group = QGroupBox('Parameters')
        self.param_layout = QFormLayout(self.param_group)
        self.param_scroll = QScrollArea()
        self.param_scroll.setWidget(self.param_group)
        self.param_scroll.setWidgetResizable(True)
        layout.addWidget(self.param_scroll, 1)

        self.dry_run_cb = QCheckBox('Dry run')
        layout.addWidget(self.dry_run_cb)

        btn_layout = QHBoxLayout()
        self.output_edit = QLineEdit()
        self.output_edit.setPlaceholderText('Output path (optional)')
        self.browse_btn = QPushButton('Browse')
        self.browse_btn.clicked.connect(self._browse_output)
        self.apply_btn = QPushButton('Apply')
        self.apply_btn.clicked.connect(self._apply)
        btn_layout.addWidget(self.output_edit, 1)
        btn_layout.addWidget(self.browse_btn)
        btn_layout.addWidget(self.apply_btn)
        layout.addLayout(btn_layout)

        self.output_area = QTextEdit()
        self.output_area.setReadOnly(True)
        self.output_area.setMaximumHeight(150)
        layout.addWidget(self.output_area)

        self.log_signal.connect(self.output_area.append)

    def _load_presets(self):
        def work():
            return fetch_presets()
        self.thread = WorkerThread(work)
        def on_done(result, error):
            if error:
                self.log_signal.emit(f'Error: {error}')
                return
            self._presets = result
            self.preset_combo.blockSignals(True)
            self.preset_combo.clear()
            for p in self._presets:
                self.preset_combo.addItem(f'{p.name} ({p.domain})', p.name)
            self.preset_combo.blockSignals(False)
            if self._presets:
                self._on_preset_changed(0)
        self.thread.finished.connect(on_done)
        self.thread.start()

    def _on_preset_changed(self, idx):
        while self.param_layout.count():
            item = self.param_layout.takeAt(0)
            if item.widget():
                item.widget().deleteLater()
        self._param_widgets.clear()

        if idx < 0 or idx >= len(self._presets):
            return
        preset = self._presets[idx]
        self.desc_label.setText(f'{preset.description}')
        for param in preset.params:
            w = self._make_param_widget(param)
            if w:
                self.param_layout.addRow(f'{param.key}:', w)
                self._param_widgets[param.key] = w

    def _make_param_widget(self, param: ParamInfo) -> Optional[QWidget]:
        if param.choices:
            cb = QComboBox()
            cb.addItems(param.choices)
            idx = cb.findText(str(param.default))
            if idx >= 0:
                cb.setCurrentIndex(idx)
            return cb
        if param.type == 'boolean':
            cb = QCheckBox()
            cb.setChecked(bool(param.default))
            return cb
        if param.type == 'integer':
            w = QSpinBox()
            if param.min is not None:
                w.setMinimum(int(param.min))
            if param.max is not None:
                w.setMaximum(int(param.max))
            w.setValue(int(param.default))
            return w
        w = QDoubleSpinBox()
        if param.min is not None:
            w.setMinimum(float(param.min))
        if param.max is not None:
            w.setMaximum(float(param.max))
        w.setValue(float(param.default))
        w.setSingleStep(0.05)
        return w

    def _get_params(self) -> dict:
        result = {}
        for key, w in self._param_widgets.items():
            if isinstance(w, QDoubleSpinBox):
                result[key] = w.value()
            elif isinstance(w, QSpinBox):
                result[key] = w.value()
            elif isinstance(w, QCheckBox):
                result[key] = w.isChecked()
            elif isinstance(w, QComboBox):
                result[key] = w.currentText()
        return result

    def _browse_output(self):
        path, _ = QFileDialog.getSaveFileName(self, 'Save output')
        if path:
            self.output_edit.setText(path)

    def _apply(self):
        preset_name = self.preset_combo.currentData()
        if not preset_name:
            return
        input_path = self.backend.get_input_path()
        if not input_path:
            QMessageBox.warning(self, 'No input', 'Please select an input file first.')
            return
        output_path = self.output_edit.text().strip()
        if not output_path:
            base, ext = os.path.splitext(input_path)
            output_path = f'{base}_{preset_name}{ext}'
            self.output_edit.setText(output_path)
        params = self._get_params()

        def work():
            return apply_preset(preset_name, input_path, output_path, params, self.dry_run_cb.isChecked())

        self.apply_btn.setEnabled(False)
        self.output_area.clear()
        self.thread = WorkerThread(work)
        def on_done(result, error):
            self.apply_btn.setEnabled(True)
            if error:
                self.log_signal.emit(f'Error: {error}')
            else:
                self.log_signal.emit(result.stdout)
                if result.stderr.strip():
                    self.log_signal.emit(result.stderr.strip())
        self.thread.finished.connect(on_done)
        self.thread.start()


# ── Process Tab ─────────────────────────────────────────────────────

class ProcessTab(QWidget):
    log_signal = Signal(str)

    def __init__(self, backend_methods):
        super().__init__()
        self.backend = backend_methods
        self._init_ui()

    def _init_ui(self):
        layout = QVBoxLayout(self)

        layout.addWidget(QLabel('Describe the effect you want:'))
        self.desc_edit = QTextEdit()
        self.desc_edit.setPlaceholderText('e.g. "add reverb and pitch shift up"')
        self.desc_edit.setMaximumHeight(100)
        layout.addWidget(self.desc_edit)

        self.dry_run_cb = QCheckBox('Dry run')
        layout.addWidget(self.dry_run_cb)

        btn_layout = QHBoxLayout()
        self.output_edit = QLineEdit()
        self.output_edit.setPlaceholderText('Output path (optional)')
        self.browse_btn = QPushButton('Browse')
        self.browse_btn.clicked.connect(self._browse_output)
        self.process_btn = QPushButton('Process')
        self.process_btn.clicked.connect(self._process)
        btn_layout.addWidget(self.output_edit, 1)
        btn_layout.addWidget(self.browse_btn)
        btn_layout.addWidget(self.process_btn)
        layout.addLayout(btn_layout)

        self.output_area = QTextEdit()
        self.output_area.setReadOnly(True)
        layout.addWidget(self.output_area, 1)

        self.log_signal.connect(self.output_area.append)

    def _browse_output(self):
        path, _ = QFileDialog.getSaveFileName(self, 'Save output')
        if path:
            self.output_edit.setText(path)

    def _process(self):
        input_path = self.backend.get_input_path()
        if not input_path:
            QMessageBox.warning(self, 'No input', 'Please select an input file first.')
            return
        description = self.desc_edit.toPlainText().strip()
        if not description:
            QMessageBox.warning(self, 'No description', 'Please describe the effect.')
            return
        output_path = self.output_edit.text().strip()
        if not output_path:
            base, ext = os.path.splitext(input_path)
            output_path = f'{base}_processed{ext}'
            self.output_edit.setText(output_path)

        def work():
            return process_media(input_path, description, output_path, self.dry_run_cb.isChecked())

        self.process_btn.setEnabled(False)
        self.output_area.clear()
        self.thread = WorkerThread(work)
        def on_done(result, error):
            self.process_btn.setEnabled(True)
            if error:
                self.log_signal.emit(f'Error: {error}')
            else:
                self.log_signal.emit(result.stdout)
                if result.stderr.strip():
                    self.log_signal.emit(result.stderr.strip())
        self.thread.finished.connect(on_done)
        self.thread.start()


# ── Batch Tab ───────────────────────────────────────────────────────

class BatchTab(QWidget):
    log_signal = Signal(str)

    def __init__(self, backend_methods):
        super().__init__()
        self.backend = backend_methods
        self._presets: list[PresetInfo] = []
        self._init_ui()
        self._load_presets()

    def _init_ui(self):
        layout = QVBoxLayout(self)

        top = QHBoxLayout()
        self.add_btn = QPushButton('Add Files')
        self.add_btn.clicked.connect(self._add_files)
        self.clear_btn = QPushButton('Clear')
        self.clear_btn.clicked.connect(self._clear_files)
        top.addWidget(self.add_btn)
        top.addWidget(self.clear_btn)
        layout.addLayout(top)

        self.file_list = QListWidget()
        layout.addWidget(self.file_list)

        preset_row = QHBoxLayout()
        preset_row.addWidget(QLabel('Preset:'))
        self.preset_combo = QComboBox()
        preset_row.addWidget(self.preset_combo, 1)
        layout.addLayout(preset_row)

        param_row = QHBoxLayout()
        self.param_edit = QLineEdit()
        self.param_edit.setPlaceholderText('k=v,k=v (optional)')
        param_row.addWidget(QLabel('Params:'))
        param_row.addWidget(self.param_edit, 1)
        layout.addLayout(param_row)

        self.dry_run_cb = QCheckBox('Dry run')
        layout.addWidget(self.dry_run_cb)

        btn_layout = QHBoxLayout()
        self.run_btn = QPushButton('Run Batch')
        self.run_btn.clicked.connect(self._run)
        btn_layout.addWidget(self.run_btn)
        layout.addLayout(btn_layout)

        self.progress_bar = QProgressBar()
        layout.addWidget(self.progress_bar)

        self.output_area = QTextEdit()
        self.output_area.setReadOnly(True)
        layout.addWidget(self.output_area, 1)

        self.log_signal.connect(self.output_area.append)

    def _load_presets(self):
        def work():
            return fetch_presets()
        self.thread = WorkerThread(work)
        def on_done(result, error):
            if error:
                self.log_signal.emit(f'Error: {error}')
                return
            self._presets = result
            for p in self._presets:
                self.preset_combo.addItem(f'{p.name} ({p.domain})', p.name)
        self.thread.finished.connect(on_done)
        self.thread.start()

    def _add_files(self):
        files, _ = QFileDialog.getOpenFileNames(self, 'Select media files')
        for f in files:
            self.file_list.addItem(f)

    def _clear_files(self):
        self.file_list.clear()

    def _run(self):
        preset_name = self.preset_combo.currentData()
        if not preset_name:
            QMessageBox.warning(self, 'No preset', 'Please select a preset.')
            return
        files = [self.file_list.item(i).text() for i in range(self.file_list.count())]
        if not files:
            QMessageBox.warning(self, 'No files', 'Please add files to process.')
            return
        params = {}
        param_str = self.param_edit.text().strip()
        if param_str:
            for kv in param_str.split(','):
                if '=' in kv:
                    k, v = kv.split('=', 1)
                    params[k.strip()] = v.strip()

        self.run_btn.setEnabled(False)
        self.output_area.clear()
        self.progress_bar.setRange(0, 0)

        def work():
            return run_batch(preset_name, files, params, self.dry_run_cb.isChecked())

        def on_done(result, error):
            self.run_btn.setEnabled(True)
            self.progress_bar.setRange(0, 1)
            self.progress_bar.setValue(1)
            if error:
                self.log_signal.emit(f'Error: {error}')
            else:
                self.log_signal.emit(result.stdout)
                if result.stderr.strip():
                    self.log_signal.emit(result.stderr.strip())

        self.thread = WorkerThread(work)
        self.thread.finished.connect(on_done)
        self.thread.start()


# ── Server Tab ──────────────────────────────────────────────────────

class ServerTab(QWidget):
    log_signal = Signal(str)
    status_signal = Signal(str)

    def __init__(self):
        super().__init__()
        self._process: Optional[subprocess.Popen] = None
        self._init_ui()

    def _init_ui(self):
        layout = QVBoxLayout(self)

        port_row = QHBoxLayout()
        port_row.addWidget(QLabel('Port:'))
        self.port_spin = QSpinBox()
        self.port_spin.setRange(1024, 65535)
        self.port_spin.setValue(3000)
        port_row.addWidget(self.port_spin)
        self.skip_update_cb = QCheckBox('Skip update check')
        self.skip_update_cb.setChecked(True)
        port_row.addWidget(self.skip_update_cb)
        port_row.addStretch()
        layout.addLayout(port_row)

        btn_layout = QHBoxLayout()
        self.start_btn = QPushButton('Start Server')
        self.start_btn.clicked.connect(self._start)
        self.stop_btn = QPushButton('Stop Server')
        self.stop_btn.setEnabled(False)
        self.stop_btn.clicked.connect(self._stop)
        self.open_btn = QPushButton('Open Browser')
        self.open_btn.setEnabled(False)
        self.open_btn.clicked.connect(self._open_browser)
        btn_layout.addWidget(self.start_btn)
        btn_layout.addWidget(self.stop_btn)
        btn_layout.addWidget(self.open_btn)
        layout.addLayout(btn_layout)

        self.status_label = QLabel('Status: Stopped')
        layout.addWidget(self.status_label)

        self.output_area = QTextEdit()
        self.output_area.setReadOnly(True)
        layout.addWidget(self.output_area, 1)

        self.log_signal.connect(self.output_area.append)
        self.status_signal.connect(self.status_label.setText)

    def _start(self):
        port = self.port_spin.value()
        args = ['serve', '--port', str(port)]
        if self.skip_update_cb.isChecked():
            args.append('--skip-update-check')
        try:
            self._process = _run_toolchain_streaming(args)
        except Exception as e:
            QMessageBox.critical(self, 'Error', f'Failed to start server: {e}')
            return

        self.start_btn.setEnabled(False)
        self.stop_btn.setEnabled(True)
        self.open_btn.setEnabled(True)
        self.status_signal.emit(f'Status: Running on port {port}')

        def read_output():
            for raw_line in self._process.stdout:
                line = _decode(raw_line).rstrip()
                self.log_signal.emit(line)
            self._process.wait()
            if self._process is not None:
                self.status_signal.emit('Status: Stopped')
                self.start_btn.setEnabled(True)
                self.stop_btn.setEnabled(False)
                self.open_btn.setEnabled(False)

        t = threading.Thread(target=read_output, daemon=True)
        t.start()

    def _stop(self):
        if self._process:
            self._process.terminate()
            self._process = None
        self.status_signal.emit('Status: Stopped')
        self.start_btn.setEnabled(True)
        self.stop_btn.setEnabled(False)
        self.open_btn.setEnabled(False)

    def _open_browser(self):
        import webbrowser
        port = self.port_spin.value()
        webbrowser.open(f'http://localhost:{port}')


# ── Main Window ─────────────────────────────────────────────────────

class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self._input_path: str = ''
        self._init_ui()
        self.setWindowTitle('ffmpeg-toolchain GUI')

    def _init_ui(self):
        central = QWidget()
        self.setCentralWidget(central)
        layout = QVBoxLayout(central)

        # Top: file selection + probe
        file_group = QGroupBox('Media File')
        file_layout = QGridLayout(file_group)

        file_layout.addWidget(QLabel('Input:'), 0, 0)
        self.input_edit = QLineEdit()
        self.input_edit.setPlaceholderText('Select a media file...')
        self.input_edit.textChanged.connect(self._on_input_changed)
        file_layout.addWidget(self.input_edit, 0, 1)

        self.browse_btn = QPushButton('Browse')
        self.browse_btn.clicked.connect(self._browse_input)
        file_layout.addWidget(self.browse_btn, 0, 2)

        self.probe_btn = QPushButton('Probe')
        self.probe_btn.clicked.connect(self._probe)
        file_layout.addWidget(self.probe_btn, 0, 3)

        self.probe_info = QLabel('')
        self.probe_info.setWordWrap(True)
        file_layout.addWidget(self.probe_info, 1, 0, 1, 4)

        layout.addWidget(file_group)

        # Tabs
        self.tabs = QTabWidget()
        self.backend = self  # shared backend methods
        self.presets_tab = PresetsTab(self)
        self.process_tab = ProcessTab(self)
        self.batch_tab = BatchTab(self)
        self.server_tab = ServerTab()
        self.tabs.addTab(self.presets_tab, 'Presets')
        self.tabs.addTab(self.process_tab, 'Process')
        self.tabs.addTab(self.batch_tab, 'Batch')
        self.tabs.addTab(self.server_tab, 'Server')
        layout.addWidget(self.tabs, 1)

        # Status bar
        self.status_bar = self.statusBar()
        self.status_bar.showMessage('Ready')

    def get_input_path(self) -> str:
        return self._input_path

    def _on_input_changed(self, text: str):
        self._input_path = text

    def _browse_input(self):
        path, _ = QFileDialog.getOpenFileName(self, 'Select media file')
        if path:
            self.input_edit.setText(path)

    def _probe(self):
        if not self._input_path:
            QMessageBox.warning(self, 'No file', 'Please select a media file first.')
            return
        self.status_bar.showMessage('Probing...')
        self.probe_info.setText('')

        def work():
            return probe_media(self._input_path)

        def on_done(result, error):
            self.status_bar.showMessage('Ready')
            if error:
                self.probe_info.setText(f'Error: {error}')
            else:
                video_strs = [f'{v.get("codec","?")} {v.get("w","?")}x{v.get("h","?")} @ {v.get("fps","?")}fps' for v in result.get("videoStreams", [])]
                audio_strs = [f'{a.get("codec","?")} {a.get("rate","?")}Hz {a.get("ch","?")}ch' for a in result.get("audio", [])]
                lines = [
                    f'Format: {result.get("format", "?")}',
                    f'Duration: {result.get("durationSec", "?"):.2f}s',
                    f'Size: {result.get("sizeBytes", 0) / 1024:.1f} KB',
                    f'Video: {", ".join(video_strs) or "none"}',
                    f'Audio: {", ".join(audio_strs) or "none"}',
                ]
                self.probe_info.setText('\n'.join(lines))

        self.probe_thread = WorkerThread(work)
        self.probe_thread.finished.connect(on_done)
        self.probe_thread.start()


# ── Entry point ─────────────────────────────────────────────────────

def main():
    try:
        find_toolchain_cli()
    except RuntimeError as e:
        print(f'Error: {e}', file=sys.stderr)
        sys.exit(1)

    app = QApplication(sys.argv)
    app.setApplicationName('ffmpeg-toolchain GUI')

    font = QFont('Segoe UI', 10)
    app.setFont(font)

    win = MainWindow()
    win.resize(900, 700)
    win.show()
    sys.exit(app.exec())


if __name__ == '__main__':
    main()
