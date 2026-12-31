/* =========================================================
   Motion Wall Dodge - 體感牆壁閃避與姿勢挑戰核心引擎
   Copyright © Liyuchiutiger Gongminshen
   ========================================================= */

// 姿勢定義表（全部使用 Font Awesome 圖示類別）
const POSES = {
  LEFT: {
    id: 'LEFT',
    label: '向左閃避',
    shortLabel: '左閃',
    icon: 'fa-solid fa-arrow-left',
    color: '#00f5d4',
  },
  RIGHT: {
    id: 'RIGHT',
    label: '向右閃避',
    shortLabel: '右閃',
    icon: 'fa-solid fa-arrow-right',
    color: '#3a86ff',
  },
  DUCK: {
    id: 'DUCK',
    label: '蹲下閃避',
    shortLabel: '蹲下',
    icon: 'fa-solid fa-arrow-down',
    color: '#ffbe0b',
  },
  HANDS_UP: {
    id: 'HANDS_UP',
    label: '雙手高舉',
    shortLabel: '舉雙手',
    icon: 'fa-solid fa-hands-clapping',
    color: '#ff006e',
  },
  T_POSE: {
    id: 'T_POSE',
    label: 'T 字展臂',
    shortLabel: 'T 字展臂',
    icon: 'fa-solid fa-child-reaching',
    color: '#b57dff',
  },
  LEFT_UP: {
    id: 'LEFT_UP',
    label: '高舉左手',
    shortLabel: '舉左手',
    icon: 'fa-solid fa-hand-point-up',
    color: '#2ee59d',
  },
  RIGHT_UP: {
    id: 'RIGHT_UP',
    label: '高舉右手',
    shortLabel: '舉右手',
    icon: 'fa-solid fa-hand-point-up fa-flip-horizontal',
    color: '#2ee59d',
  },
};

const DIFFICULTY_CONFIG = {
  easy: {
    label: '輕鬆',
    baseSpeed: 0.24,
    speedGain: 0.018,
    spawnInterval: 2.55,
    minInterval: 1.55,
    posePool: ['LEFT', 'RIGHT', 'DUCK', 'HANDS_UP', 'T_POSE'],
    lives: 3,
  },
  normal: {
    label: '標準',
    baseSpeed: 0.31,
    speedGain: 0.026,
    spawnInterval: 2.15,
    minInterval: 1.2,
    posePool: ['LEFT', 'RIGHT', 'DUCK', 'HANDS_UP', 'T_POSE', 'LEFT_UP', 'RIGHT_UP'],
    lives: 3,
  },
  hard: {
    label: '極限',
    baseSpeed: 0.4,
    speedGain: 0.036,
    spawnInterval: 1.75,
    minInterval: 0.92,
    posePool: ['LEFT', 'RIGHT', 'DUCK', 'HANDS_UP', 'T_POSE', 'LEFT_UP', 'RIGHT_UP'],
    lives: 3,
  },
};

// MediaPipe Pose 骨架連線索引（上半身與軀幹）
const POSE_CONNECTIONS = [
  [11, 12], // 雙肩
  [11, 13], [13, 15], // 左臂
  [12, 14], [14, 16], // 右臂
  [11, 23], [12, 24], // 軀幹兩側
  [23, 24], // 骨盆
  [23, 25], [25, 27], // 左腿
  [24, 26], [26, 28], // 右腿
];

const STORAGE_BEST_KEY = 'motion_wall_dodge_best_v1';
const STORAGE_BEST_MAP_KEY = 'motion_wall_dodge_best_map_v2';
const STORAGE_SETTINGS_KEY = 'motion_wall_dodge_settings_v1';

const DEFAULT_SETTINGS = {
  showPhotoBtn: true,
  showRecordBtn: true,
  muted: false,
  difficulty: 'normal',
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      showPhotoBtn: parsed?.showPhotoBtn !== false,
      showRecordBtn: parsed?.showRecordBtn !== false,
      muted: Boolean(parsed?.muted),
      difficulty: ['easy', 'normal', 'hard'].includes(parsed?.difficulty) ? parsed.difficulty : 'normal',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settingsObj) {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settingsObj));
  } catch {
    // 忽略隱私模式儲存限制
  }
}

function loadBestScores() {
  const legacyBest = Number(localStorage.getItem(STORAGE_BEST_KEY) || 0);
  const defaults = { easy: 0, normal: legacyBest, hard: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_BEST_MAP_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      easy: Number(parsed?.easy || 0),
      normal: Math.max(Number(parsed?.normal || 0), legacyBest),
      hard: Number(parsed?.hard || 0),
    };
  } catch {
    return defaults;
  }
}

function saveBestScores(map) {
  try {
    localStorage.setItem(STORAGE_BEST_MAP_KEY, JSON.stringify(map));
    localStorage.setItem(STORAGE_BEST_KEY, String(Math.max(map.easy, map.normal, map.hard)));
  } catch {
    // 忽略隱私模式儲存限制
  }
}

// DOM 元素快取
const dom = {
  stageFrame: document.getElementById('stageFrame'),
  video: document.getElementById('webcamVideo'),
  canvas: document.getElementById('gameCanvas'),
  hudScore: document.getElementById('hudScore'),
  hudBest: document.getElementById('hudBest'),
  hudCombo: document.getElementById('hudCombo'),
  hudLevel: document.getElementById('hudLevel'),
  hudLives: document.getElementById('hudLives'),
  targetBanner: document.getElementById('targetBanner'),
  targetIcon: document.getElementById('targetIcon'),
  targetTitle: document.getElementById('targetTitle'),
  poseStatusBadge: document.getElementById('poseStatusBadge'),
  poseStatusText: document.getElementById('poseStatusText'),
  nextWallChip: document.getElementById('nextWallChip'),
  nextWallIcon: document.getElementById('nextWallIcon'),
  nextWallLabel: document.getElementById('nextWallLabel'),
  feverBadge: document.getElementById('feverBadge'),
  feedbackOverlay: document.getElementById('feedbackOverlay'),
  camStatusIcon: document.getElementById('camStatusIcon'),
  camStatusText: document.getElementById('camStatusText'),
  inGameControls: document.getElementById('inGameControls'),
  btnCalibrate: document.getElementById('btnCalibrate'),
  btnPause: document.getElementById('btnPause'),
  pauseIcon: document.getElementById('pauseIcon'),
  pauseText: document.getElementById('pauseText'),
  btnQuit: document.getElementById('btnQuit'),
  startOverlay: document.getElementById('startOverlay'),
  pauseOverlay: document.getElementById('pauseOverlay'),
  gameOverOverlay: document.getElementById('gameOverOverlay'),
  cameraNotice: document.getElementById('cameraNotice'),
  cameraNoticeText: document.getElementById('cameraNoticeText'),
  btnStartCamera: document.getElementById('btnStartCamera'),
  btnStartKeyboard: document.getElementById('btnStartKeyboard'),
  btnResume: document.getElementById('btnResume'),
  btnRestartFromPause: document.getElementById('btnRestartFromPause'),
  btnQuitFromPause: document.getElementById('btnQuitFromPause'),
  btnPlayAgain: document.getElementById('btnPlayAgain'),
  btnBackMenu: document.getElementById('btnBackMenu'),
  rankBadge: document.getElementById('rankBadge'),
  finalRankLetter: document.getElementById('finalRankLetter'),
  finalRankTitle: document.getElementById('finalRankTitle'),
  finalDiffLabel: document.getElementById('finalDiffLabel'),
  finalScore: document.getElementById('finalScore'),
  finalMaxCombo: document.getElementById('finalMaxCombo'),
  finalCleared: document.getElementById('finalCleared'),
  finalAccuracy: document.getElementById('finalAccuracy'),
  newRecordBadge: document.getElementById('newRecordBadge'),
  btnModeToggle: document.getElementById('btnModeToggle'),
  modeLabel: document.getElementById('modeLabel'),
  btnAlbumJump: document.getElementById('btnAlbumJump'),
  albumHeaderBadge: document.getElementById('albumHeaderBadge'),
  btnSettingsToggle: document.getElementById('btnSettingsToggle'),
  btnFullscreen: document.getElementById('btnFullscreen'),
  fullscreenIcon: document.getElementById('fullscreenIcon'),
  btnSoundToggle: document.getElementById('btnSoundToggle'),
  soundIcon: document.getElementById('soundIcon'),
  btnHelpToggle: document.getElementById('btnHelpToggle'),
  btnCloseHelp: document.getElementById('btnCloseHelp'),
  helpModal: document.getElementById('helpModal'),
  mediaCaptureBar: document.getElementById('mediaCaptureBar'),
  btnCapturePhoto: document.getElementById('btnCapturePhoto'),
  btnToggleRecord: document.getElementById('btnToggleRecord'),
  recordDot: document.getElementById('recordDot'),
  recordIcon: document.getElementById('recordIcon'),
  recordText: document.getElementById('recordText'),
  shutterFlash: document.getElementById('shutterFlash'),
  albumModal: document.getElementById('albumModal'),
  btnCloseAlbum: document.getElementById('btnCloseAlbum'),
  albumCountChip: document.getElementById('albumCountChip'),
  albumToolbar: document.getElementById('albumToolbar'),
  albumFilterBtns: Array.from(document.querySelectorAll('.album-filter-btn')),
  btnSelectAllAlbum: document.getElementById('btnSelectAllAlbum'),
  selectAllText: document.getElementById('selectAllText'),
  btnBatchDownload: document.getElementById('btnBatchDownload'),
  batchDownloadText: document.getElementById('batchDownloadText'),
  btnBatchDelete: document.getElementById('btnBatchDelete'),
  batchDeleteText: document.getElementById('batchDeleteText'),
  btnClearAlbum: document.getElementById('btnClearAlbum'),
  btnBatchShowCopy: document.getElementById('btnBatchShowCopy'),
  btnBatchHideCopy: document.getElementById('btnBatchHideCopy'),
  btnBatchShowFb: document.getElementById('btnBatchShowFb'),
  btnBatchHideFb: document.getElementById('btnBatchHideFb'),
  albumEmpty: document.getElementById('albumEmpty'),
  albumEmptyText: document.getElementById('albumEmptyText'),
  albumGrid: document.getElementById('albumGrid'),
  settingsModal: document.getElementById('settingsModal'),
  btnCloseSettings: document.getElementById('btnCloseSettings'),
  optShowPhotoBtn: document.getElementById('optShowPhotoBtn'),
  optShowRecordBtn: document.getElementById('optShowRecordBtn'),
  btnResetAllSettings: document.getElementById('btnResetAllSettings'),
  mediaPreviewModal: document.getElementById('mediaPreviewModal'),
  btnClosePreview: document.getElementById('btnClosePreview'),
  previewTitleText: document.getElementById('previewTitleText'),
  previewStage: document.getElementById('previewStage'),
  previewWmBar: document.getElementById('previewWmBar'),
  btnPreviewToggleFb: document.getElementById('btnPreviewToggleFb'),
  btnPreviewToggleCopy: document.getElementById('btnPreviewToggleCopy'),
  btnDownloadPreview: document.getElementById('btnDownloadPreview'),
  btnDeletePreview: document.getElementById('btnDeletePreview'),
  toastBanner: document.getElementById('toastBanner'),
  touchControls: document.getElementById('touchControls'),
  btnTogglePad: document.getElementById('btnTogglePad'),
  togglePadText: document.getElementById('togglePadText'),
  togglePadChevron: document.getElementById('togglePadChevron'),
  posePad: document.getElementById('posePad'),
  diffBtns: Array.from(document.querySelectorAll('.diff-btn')),
  padBtns: Array.from(document.querySelectorAll('.pad-btn')),
  mascot: document.getElementById('mascotWidget'),
};

const ctx = dom.canvas.getContext('2d');

// ---------- 音效引擎（Web Audio API 合成，零外部檔案相依） ----------
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.streamDest = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        if (typeof this.ctx.createMediaStreamDestination === 'function') {
          this.streamDest = this.ctx.createMediaStreamDestination();
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopBgm();
    } else if (state.phase === 'playing') {
      this.startBgm();
    }
    return this.muted;
  }

  playTone(freq, duration = 0.14, type = 'sine', volume = 0.14, endFreq = null) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    if (this.streamDest) {
      gain.connect(this.streamDest);
    }
    osc.start(now);
    osc.stop(now + duration);
  }

  playShutter() {
    this.playTone(1320, 0.05, 'triangle', 0.14, 580);
    setTimeout(() => this.playTone(1760, 0.06, 'sine', 0.1, 880), 42);
  }

  playLockOn() {
    this.playTone(740, 0.08, 'sine', 0.09, 988);
  }

  playPass(combo) {
    const pitchBoost = Math.min(combo * 28, 280);
    this.playTone(460 + pitchBoost, 0.14, 'triangle', 0.16, 660 + pitchBoost);
    setTimeout(() => {
      this.playTone(690 + pitchBoost, 0.16, 'sine', 0.14, 920 + pitchBoost);
    }, 65);
  }

  playFever() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      setTimeout(() => this.playTone(freq, 0.16, 'triangle', 0.14), i * 55);
    });
  }

  playHeal() {
    this.playTone(587, 0.14, 'sine', 0.14, 880);
    setTimeout(() => this.playTone(880, 0.22, 'sine', 0.14, 1175), 90);
  }

  playMiss() {
    this.playTone(170, 0.28, 'sawtooth', 0.2, 65);
    setTimeout(() => this.playTone(120, 0.24, 'square', 0.12, 50), 80);
  }

  playCountdown(go = false) {
    if (go) {
      this.playTone(880, 0.24, 'triangle', 0.18, 1175);
    } else {
      this.playTone(520, 0.1, 'sine', 0.12);
    }
  }

  playGameOver() {
    this.stopBgm();
    [392, 330, 262, 196].forEach((freq, i) => {
      setTimeout(() => this.playTone(freq, 0.24, 'sawtooth', 0.1), i * 140);
    });
  }

  // 輕快日本綜藝風格合成節拍（低音量不干擾主音效）
  startBgm() {
    if (this.muted || this.bgmTimer) return;
    this.ensure();
    const bassLine = [110, 110, 130.8, 146.8, 110, 110, 164.8, 146.8];
    const leadLine = [440, 0, 523.25, 0, 587.33, 523.25, 659.25, 0];

    const tick = () => {
      if (this.muted || state.phase !== 'playing') {
        this.stopBgm();
        return;
      }
      const step = this.bgmStep % 8;
      // 柔和底鼓與貝斯
      if (step % 2 === 0) {
        this.playTone(125, 0.08, 'sine', 0.055, 48);
      }
      this.playTone(bassLine[step], 0.11, 'triangle', 0.035);
      // FEVER 狀態加入清亮合成旋律點綴
      if (state.fever && leadLine[step] > 0) {
        this.playTone(leadLine[step], 0.09, 'sine', 0.038);
      }
      this.bgmStep += 1;
      const bpm = Math.min(148, 116 + (state.level - 1) * 4 + (state.fever ? 10 : 0));
      const intervalMs = Math.round((60 / bpm / 2) * 1000);
      this.bgmTimer = setTimeout(tick, intervalMs);
    };
    tick();
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

const sound = new SoundEngine();

// ---------- 遊戲狀態 ----------
const bestScoresMap = loadBestScores();
const userSettings = loadSettings();
sound.muted = userSettings.muted;

const state = {
  phase: 'menu', // 'menu' | 'countdown' | 'playing' | 'paused' | 'gameover'
  mode: 'keyboard', // 'camera' | 'keyboard'
  difficulty: userSettings.difficulty,
  score: 0,
  bestByDiff: bestScoresMap,
  best: bestScoresMap[userSettings.difficulty] || 0,
  combo: 0,
  maxCombo: 0,
  cleared: 0,
  missed: 0,
  fever: false,
  level: 1,
  lives: 3,
  walls: [],
  particles: [],
  confetti: [],
  impactLinesAlpha: 0,
  studioTime: 0,
  gridOffset: 0,
  spawnTimer: 0,
  countdownTimer: 0,
  lastCountdownNum: 0,
  flashAlpha: 0,
  flashColor: '#00f5d4',
  // 玩家即時姿勢
  manualPose: 'NEUTRAL',
  manualPoseHoldUntil: 0,
  cameraPose: 'NEUTRAL',
  poseHistory: [],
  activePose: 'NEUTRAL',
  distanceHint: '',
  // 骨架與校準資料
  latestLandmarks: null,
  baseline: null,
  poseLandmarker: null,
  poseDelegate: null,
  cameraStream: null,
  cameraInitializing: false,
  lastVideoTime: -1,
  lastDetectTime: -1,
  poseErrorCount: 0,
  lastFrameTime: 0,
  canvasWidth: 960,
  canvasHeight: 540,
};

// 初始化最高分顯示
dom.hudBest.textContent = String(state.best);

// ---------- Canvas 尺寸同步 ----------
function resizeCanvas() {
  const rect = dom.stageFrame.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.canvasWidth = Math.max(320, Math.round(rect.width));
  state.canvasHeight = Math.max(240, Math.round(rect.height));
  dom.canvas.width = Math.round(state.canvasWidth * dpr);
  dom.canvas.height = Math.round(state.canvasHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ---------- 狀態列更新 ----------
function updateHud() {
  dom.hudScore.textContent = String(state.score);
  dom.hudBest.textContent = String(state.best);
  dom.hudCombo.textContent = `x${state.combo}`;
  dom.hudLevel.textContent = `LV.${state.level}`;

  const lifeIcons = dom.hudLives.querySelectorAll('.life-icon');
  lifeIcons.forEach((icon, idx) => {
    icon.classList.toggle('active', idx < state.lives);
  });
}

function setCamStatus(iconClass, text) {
  dom.camStatusIcon.className = iconClass;
  dom.camStatusText.textContent = text;
}

function showCameraNotice(message) {
  if (!message) {
    dom.cameraNotice.classList.add('hidden');
    dom.cameraNoticeText.textContent = '';
    return;
  }
  dom.cameraNoticeText.textContent = message;
  dom.cameraNotice.classList.remove('hidden');
}

function showFeedback(text, kind = 'good') {
  dom.feedbackOverlay.textContent = text;
  dom.feedbackOverlay.className = `feedback-overlay ${kind}`;
  // 重新觸發 CSS 動畫
  void dom.feedbackOverlay.offsetWidth;
  clearTimeout(showFeedback._timer);
  showFeedback._timer = setTimeout(() => {
    dom.feedbackOverlay.classList.add('hidden');
  }, 680);
}

function setPadCollapsed(collapsed) {
  const isCamera = state.mode === 'camera';
  dom.btnTogglePad.classList.toggle('hidden', !isCamera);
  dom.posePad.classList.toggle('hidden', collapsed);
  dom.touchControls.classList.toggle('is-collapsed', collapsed);
  dom.btnTogglePad.setAttribute('aria-expanded', String(!collapsed));
  dom.togglePadText.textContent = collapsed ? '展開鍵盤／觸控備用按鈕' : '收合鍵盤／觸控備用按鈕';
  dom.togglePadChevron.className = collapsed ? 'fa-solid fa-chevron-down' : 'fa-solid fa-chevron-up';
}

function updateFeverUi() {
  dom.feverBadge.classList.toggle('hidden', !state.fever || state.phase !== 'playing');
  dom.stageFrame.classList.toggle('fever-active', state.fever && state.phase === 'playing');
}

function getRankInfo(score, accuracy, cleared) {
  if (cleared >= 15 && accuracy >= 90) {
    return { letter: 'S', title: '傳奇閃避王', cls: 'rank-s' };
  }
  if (cleared >= 10 && accuracy >= 78) {
    return { letter: 'A', title: '體感特攝達人', cls: 'rank-a' };
  }
  if (cleared >= 5 && accuracy >= 55) {
    return { letter: 'B', title: '敏捷挑戰者', cls: 'rank-b' };
  }
  return { letter: 'C', title: '潛力新秀', cls: 'rank-c' };
}

function saveCurrentBestIfNeeded() {
  const prev = state.bestByDiff[state.difficulty] || 0;
  if (state.score > prev) {
    state.bestByDiff[state.difficulty] = state.score;
    state.best = state.score;
    saveBestScores(state.bestByDiff);
    return true;
  }
  state.best = prev;
  return false;
}
function getFriendlyCameraError(err) {
  if (!window.isSecureContext) {
    return '瀏覽器限制：請透過 https:// 或 http://localhost 開啟頁面（不可直接雙擊本機 HTML 檔），才能使用攝影機體感辨識。';
  }
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return '攝影機權限被拒絕：請點選網址列左側的圖示，允許此網站使用攝影機後再試一次。';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return '找不到可用的攝影機裝置：請確認鏡頭已插上或啟用，或改用鍵盤／觸控模式。';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return '攝影機無法讀取：可能正被其他應用程式（如 Meet、Zoom、Teams）占用，請先關閉後重試。';
  }
  if (name === 'OverconstrainedError') {
    return '攝影機不支援預設解析度，請重新整理或改用鍵盤／觸控模式。';
  }
  const msg = err?.message ? `（${err.message}）` : '';
  return `無法啟動體感攝影機${msg}，請檢查網路連線與瀏覽器權限，或改用鍵盤／觸控模式。`;
}

function setCameraButtonsBusy(busy) {
  dom.btnStartCamera.disabled = busy;
  dom.btnModeToggle.disabled = busy;
  if (busy) {
    dom.btnStartCamera.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>啟動鏡頭中...</span>';
  } else {
    dom.btnStartCamera.innerHTML = '<i class="fa-solid fa-camera"></i><span>體感攝影機開始</span>';
  }
}

async function waitForVideoReady(video) {
  if (video.readyState >= 2 && video.videoWidth > 0) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('攝影機畫面初始化逾時'));
    }, 8000);
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('攝影機視訊串流發生錯誤'));
    };
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onLoaded, { once: true });
    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

async function createPoseLandmarkerWithFallback(fileset, PoseLandmarker) {
  const modelAssetPath =
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

  const makeOptions = (delegate) => ({
    baseOptions: {
      modelAssetPath,
      delegate,
    },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  });

  // 優先使用 GPU 加速，若瀏覽器或驅動不支援則自動降級至 CPU
  try {
    const landmarker = await PoseLandmarker.createFromOptions(fileset, makeOptions('GPU'));
    state.poseDelegate = 'GPU';
    return landmarker;
  } catch (gpuErr) {
    console.warn('MediaPipe GPU delegate 初始化失敗，自動改用 CPU 模式：', gpuErr);
    setCamStatus('fa-solid fa-spinner fa-spin', '改用 CPU 模式載入模型...');
    const landmarker = await PoseLandmarker.createFromOptions(fileset, makeOptions('CPU'));
    state.poseDelegate = 'CPU';
    return landmarker;
  }
}

async function initCameraAndPose() {
  if (state.cameraInitializing) return false;
  state.cameraInitializing = true;
  setCameraButtonsBusy(true);
  showCameraNotice('正在啟動攝影機與載入體感偵測模型（首次載入約需數秒）...');
  setCamStatus('fa-solid fa-spinner fa-spin', '啟動攝影機中...');

  try {
    if (!window.isSecureContext) {
      throw new Error('需要安全連線環境（https:// 或 http://localhost）');
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('此瀏覽器不支援攝影機存取');
    }

    // 若尚未取得攝影機串流，先要求授權並開始播放
    if (!state.cameraStream) {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 960 },
            height: { ideal: 540 },
            facingMode: 'user',
          },
          audio: false,
        });
      } catch (constraintErr) {
        // 部分電腦/外接鏡頭不支援指定解析度或 facingMode，改用最寬鬆條件重試
        if (constraintErr?.name === 'OverconstrainedError' || constraintErr?.name === 'NotFoundError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw constraintErr;
        }
      }
      state.cameraStream = stream;
      dom.video.srcObject = stream;
    }

    dom.video.style.display = 'block';
    await dom.video.play();
    await waitForVideoReady(dom.video);

    // 動態載入 MediaPipe Tasks Vision（ES Module CDN）
    if (!state.poseLandmarker) {
      setCamStatus('fa-solid fa-spinner fa-spin', '載入體感辨識模型中...');
      const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs');
      const { FilesetResolver, PoseLandmarker } = vision;
      const fileset = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
      );
      state.poseLandmarker = await createPoseLandmarkerWithFallback(fileset, PoseLandmarker);
    }

    state.mode = 'camera';
    state.baseline = null;
    state.poseHistory = [];
    state.distanceHint = '';
    state.lastVideoTime = -1;
    state.lastDetectTime = -1;
    state.poseErrorCount = 0;
    dom.modeLabel.textContent = '體感已開啟';
    dom.btnModeToggle.classList.add('active');
    dom.btnCalibrate.classList.remove('hidden');
    setPadCollapsed(true);
    if (state.phase === 'menu') {
      dom.startOverlay.classList.add('camera-preview');
      showCameraNotice('攝影機與骨架模型已就緒！站進畫面可看到霓虹骨架，點擊「體感攝影機開始」立即挑戰。');
    } else {
      showCameraNotice('');
    }
    setCamStatus('fa-solid fa-video', `體感已啟動（${state.poseDelegate || 'AI'}），等待偵測人物...`);
    return true;
  } catch (err) {
    console.warn('體感模式啟動失敗：', err);
    stopCamera();
    showCameraNotice(getFriendlyCameraError(err));
    setCamStatus('fa-solid fa-circle-exclamation', '體感啟動失敗（可改用鍵盤／觸控）');
    return false;
  } finally {
    state.cameraInitializing = false;
    setCameraButtonsBusy(false);
  }
}

function stopCamera() {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach((track) => track.stop());
    state.cameraStream = null;
  }
  dom.video.srcObject = null;
  dom.video.style.display = 'none';
  dom.startOverlay.classList.remove('camera-preview');
  dom.btnModeToggle.classList.remove('active');
  state.latestLandmarks = null;
  state.baseline = null;
  state.cameraPose = 'NEUTRAL';
  state.poseHistory = [];
  state.distanceHint = '';
  state.activePose = state.manualPose;
  state.lastVideoTime = -1;
  state.lastDetectTime = -1;
  state.poseErrorCount = 0;
  dom.btnCalibrate.classList.add('hidden');
  setPadCollapsed(false);
}

function calibrateBaseline(landmarks) {
  if (!landmarks) return;
  const ls = landmarks[11];
  const rs = landmarks[12];
  const nose = landmarks[0];
  if (!ls || !rs || !nose) return;

  // 鏡像後 x 座標為 1 - x
  const cx = 1 - (ls.x + rs.x) * 0.5;
  const shoulderY = (ls.y + rs.y) * 0.5;
  const shoulderWidth = Math.max(0.1, Math.abs(ls.x - rs.x));

  state.baseline = {
    centerX: cx,
    shoulderY,
    noseY: nose.y,
    shoulderWidth,
  };
  showFeedback('校準完成', 'good');
  sound.playCountdown(false);
}

// 倒數階段平滑更新站姿基準（讓玩家按開始後有時間退後站定）
function updateBaselineSmooth(landmarks) {
  if (!landmarks) return;
  const ls = landmarks[11];
  const rs = landmarks[12];
  const nose = landmarks[0];
  if (!ls || !rs || !nose) return;

  const cx = 1 - (ls.x + rs.x) * 0.5;
  const shoulderY = (ls.y + rs.y) * 0.5;
  const shoulderWidth = Math.max(0.1, Math.abs(ls.x - rs.x));

  if (!state.baseline) {
    state.baseline = { centerX: cx, shoulderY, noseY: nose.y, shoulderWidth };
    return;
  }
  const alpha = 0.25;
  state.baseline.centerX += (cx - state.baseline.centerX) * alpha;
  state.baseline.shoulderY += (shoulderY - state.baseline.shoulderY) * alpha;
  state.baseline.noseY += (nose.y - state.baseline.noseY) * alpha;
  state.baseline.shoulderWidth += (shoulderWidth - state.baseline.shoulderWidth) * alpha;
}

// 依據骨架推論玩家目前姿勢（結合手肘與手腕，並更新距離提醒）
function classifyCameraPose(landmarks) {
  if (!landmarks) {
    state.distanceHint = '';
    return 'NEUTRAL';
  }
  const nose = landmarks[0];
  const ls = landmarks[11];
  const rs = landmarks[12];
  const le = landmarks[13];
  const re = landmarks[14];
  const lw = landmarks[15];
  const rw = landmarks[16];

  if (!nose || !ls || !rs) {
    state.distanceHint = '';
    return 'NEUTRAL';
  }

  // 鏡像後 X 座標
  const centerX = 1 - (ls.x + rs.x) * 0.5;
  const shoulderY = (ls.y + rs.y) * 0.5;
  const shoulderWidth = Math.max(0.08, Math.abs(ls.x - rs.x));

  // 偵測玩家與鏡頭的距離是否合適
  if (shoulderWidth > 0.44) {
    state.distanceHint = '離鏡頭太近，請稍微退後一步';
  } else if (shoulderWidth < 0.095) {
    state.distanceHint = '距離較遠，可稍微走近一點';
  } else {
    state.distanceHint = '';
  }

  // 自動建立初始站姿基準
  if (!state.baseline) {
    state.baseline = {
      centerX,
      shoulderY,
      noseY: nose.y,
      shoulderWidth,
    };
  }

  const base = state.baseline;
  const shiftX = centerX - base.centerX;
  const dropY = shoulderY - base.shoulderY;

  // 優先檢查雙手動作（舉高 / T 字 / 單手），僅採信可見度足夠的手腕與手肘點位
  const lwValid = lw && (lw.visibility ?? 1) >= 0.35;
  const rwValid = rw && (rw.visibility ?? 1) >= 0.35;
  const leValid = le && (le.visibility ?? 1) >= 0.35;
  const reValid = re && (re.visibility ?? 1) >= 0.35;

  const leftHighThreshold = Math.min(ls.y, nose.y) - shoulderWidth * 0.06;
  const rightHighThreshold = Math.min(rs.y, nose.y) - shoulderWidth * 0.06;
  const leftUp = lwValid && lw.y < leftHighThreshold;
  const rightUp = rwValid && rw.y < rightHighThreshold;

  if (leftUp && rightUp) return 'HANDS_UP';

  // T 字展臂：雙腕與雙肘大致在肩膀高度附近，且展開寬度足夠
  if (lwValid && rwValid) {
    const armSpan = Math.abs(lw.x - rw.x);
    const wristsNearShoulder =
      Math.abs(lw.y - ls.y) < shoulderWidth * 0.65 &&
      Math.abs(rw.y - rs.y) < shoulderWidth * 0.65;
    const elbowsSpread = !leValid || !reValid || Math.abs(le.x - re.x) > shoulderWidth * 1.25;
    if (wristsNearShoulder && elbowsSpread && armSpan > shoulderWidth * 1.88) {
      return 'T_POSE';
    }
  }

  // 單手高舉（確認另一手沒有同時接近舉高，避免誤判）
  const leftClearlyDown = !lwValid || lw.y > ls.y - shoulderWidth * 0.05;
  const rightClearlyDown = !rwValid || rw.y > rs.y - shoulderWidth * 0.05;
  if (leftUp && rightClearlyDown) return 'LEFT_UP';
  if (rightUp && leftClearlyDown) return 'RIGHT_UP';

  // 檢查蹲下閃避
  if (dropY > shoulderWidth * 0.38 || nose.y - base.noseY > shoulderWidth * 0.42) {
    return 'DUCK';
  }

  // 檢查左右閃避
  if (shiftX < -shoulderWidth * 0.48 || centerX < 0.34) return 'LEFT';
  if (shiftX > shoulderWidth * 0.48 || centerX > 0.66) return 'RIGHT';

  return 'NEUTRAL';
}

// 多幀平滑濾波：避免單幀 MediaPipe 雜訊抖動造成瞬間誤判
function smoothCameraPose(rawPose) {
  state.poseHistory.push(rawPose);
  if (state.poseHistory.length > 4) {
    state.poseHistory.shift();
  }
  const counts = {};
  let bestPose = rawPose;
  let bestCount = 0;
  for (const p of state.poseHistory) {
    counts[p] = (counts[p] || 0) + 1;
    if (counts[p] > bestCount) {
      bestCount = counts[p];
      bestPose = p;
    }
  }
  return bestCount >= 2 ? bestPose : rawPose;
}

// ---------- 遊戲流程控制 ----------
function resetGameData() {
  const diff = DIFFICULTY_CONFIG[state.difficulty];
  state.score = 0;
  state.best = state.bestByDiff[state.difficulty] || 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.cleared = 0;
  state.missed = 0;
  state.fever = false;
  state.level = 1;
  state.lives = diff.lives;
  state.walls = [];
  state.particles = [];
  state.confetti = [];
  state.impactLinesAlpha = 0;
  state.spawnTimer = 0.6;
  state.countdownTimer = state.mode === 'camera' ? 3.2 : 2.6;
  state.lastCountdownNum = 5;
  state.flashAlpha = 0;
  if (state.mode === 'camera') {
    // 倒數時重新校準，讓玩家按完「開始」有時間退後站好
    state.baseline = null;
  }
  updateFeverUi();
  updateHud();
}

async function startGame(preferredMode) {
  sound.ensure();
  sound.stopBgm();
  showCameraNotice('');

  if (preferredMode === 'camera') {
    if (state.mode !== 'camera' || !state.cameraStream || !state.poseLandmarker) {
      const ok = await initCameraAndPose();
      if (!ok) return;
    }
    dom.startOverlay.classList.remove('camera-preview');
  } else {
    stopCamera();
    state.mode = 'keyboard';
    dom.modeLabel.textContent = '鍵盤／觸控';
    setCamStatus('fa-solid fa-keyboard', '鍵盤／觸控模式');
  }

  resetGameData();
  state.phase = 'countdown';
  dom.startOverlay.classList.add('hidden');
  dom.pauseOverlay.classList.add('hidden');
  dom.gameOverOverlay.classList.add('hidden');
  dom.inGameControls.classList.remove('hidden');
  dom.targetBanner.classList.add('hidden');
}

function togglePause() {
  if (state.phase === 'playing') {
    state.phase = 'paused';
    sound.stopBgm();
    updateFeverUi();
    dom.pauseOverlay.classList.remove('hidden');
    dom.pauseIcon.className = 'fa-solid fa-play';
    dom.pauseText.textContent = '繼續';
  } else if (state.phase === 'paused') {
    state.phase = 'playing';
    dom.pauseOverlay.classList.add('hidden');
    dom.pauseIcon.className = 'fa-solid fa-pause';
    dom.pauseText.textContent = '暫停';
    state.lastFrameTime = performance.now();
    updateFeverUi();
    sound.startBgm();
  }
}

function returnToMenu() {
  sound.stopBgm();
  saveCurrentBestIfNeeded();
  state.phase = 'menu';
  stopCamera();
  // 重設本局暫存數據與 HUD 顯示，保留最新最高紀錄
  const diff = DIFFICULTY_CONFIG[state.difficulty];
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.cleared = 0;
  state.missed = 0;
  state.fever = false;
  state.level = 1;
  state.lives = diff.lives;
  state.walls = [];
  state.particles = [];
  state.flashAlpha = 0;
  updateFeverUi();
  updateHud();
  dom.pauseIcon.className = 'fa-solid fa-pause';
  dom.pauseText.textContent = '暫停';
  dom.startOverlay.classList.remove('hidden');
  dom.pauseOverlay.classList.add('hidden');
  dom.gameOverOverlay.classList.add('hidden');
  dom.inGameControls.classList.add('hidden');
  dom.targetBanner.classList.add('hidden');
  dom.modeLabel.textContent = '體感模式';
  setCamStatus('fa-solid fa-keyboard', '待命（支援鍵盤／體感）');
}

function triggerGameOver() {
  state.phase = 'gameover';
  state.fever = false;
  updateFeverUi();
  dom.inGameControls.classList.add('hidden');
  dom.targetBanner.classList.add('hidden');

  const isNewRecord = saveCurrentBestIfNeeded();
  updateHud();

  const totalWalls = state.cleared + state.missed;
  const accuracy = totalWalls > 0 ? Math.round((state.cleared / totalWalls) * 100) : 0;
  const rank = getRankInfo(state.score, accuracy, state.cleared);

  dom.rankBadge.className = `rank-badge ${rank.cls}`;
  dom.finalRankLetter.textContent = rank.letter;
  dom.finalRankTitle.textContent = rank.title;
  dom.finalDiffLabel.textContent = `${DIFFICULTY_CONFIG[state.difficulty].label}模式`;

  dom.finalScore.textContent = String(state.score);
  dom.finalMaxCombo.textContent = String(state.maxCombo);
  dom.finalCleared.textContent = String(state.cleared);
  dom.finalAccuracy.textContent = `${accuracy}%`;
  dom.newRecordBadge.classList.toggle('hidden', !isNewRecord);
  dom.gameOverOverlay.classList.remove('hidden');
  sound.playGameOver();
}

// 產生一面新的飛來牆壁
function spawnWall() {
  const diff = DIFFICULTY_CONFIG[state.difficulty];
  const pool = diff.posePool;
  let poseId = pool[Math.floor(Math.random() * pool.length)];

  // 避免連續兩面牆完全重複（增加遊戲樂趣）
  if (state.walls.length > 0 && pool.length > 1) {
    const prev = state.walls[state.walls.length - 1].poseId;
    if (poseId === prev) {
      poseId = pool[(pool.indexOf(prev) + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length];
    }
  }

  state.walls.push({
    poseId,
    z: 1.0, // 1.0 最遠處 -> 0.0 撞擊線
    speed: diff.baseSpeed + (state.level - 1) * diff.speedGain,
    resolved: false,
    lockedSoundPlayed: false,
    lastMatchedAt: 0,
  });
}

function spawnBurst(color, count = 24) {
  const cx = state.canvasWidth * 0.5;
  const cy = state.canvasHeight * 0.52;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 110 + Math.random() * 260;
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      size: 3 + Math.random() * 5,
      color,
    });
  }
}

// 噴發日本綜藝節目過關彩帶（Confetti）
function spawnConfetti(count = 36) {
  const colors = ['#ffd60a', '#ff2e88', '#00e5ff', '#00e676', '#ffffff', '#ff8c00'];
  const cx = state.canvasWidth * 0.5;
  const cy = state.canvasHeight * 0.32;
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
    const speed = 180 + Math.random() * 340;
    state.confetti.push({
      x: cx + (Math.random() - 0.5) * state.canvasWidth * 0.35,
      y: cy + (Math.random() - 0.5) * 30,
      vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 140,
      vy: Math.sin(angle) * speed - 60,
      w: 8 + Math.random() * 9,
      h: 4 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 14,
      life: 1.0 + Math.random() * 0.7,
      maxLife: 1.7,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}

// ---------- Canvas 繪圖：日本綜藝攝影棚、立體發泡大牆、銀色緊身衣角色 ----------
function drawBackgroundTunnel(dt) {
  const w = state.canvasWidth;
  const h = state.canvasHeight;
  const vx = w * 0.5;
  const vy = h * 0.35;
  state.studioTime += dt;

  // 若非體感模式，繪製豪華電視攝影棚深藍金漸層背景
  if (state.mode !== 'camera') {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#0a1130');
    bgGrad.addColorStop(0.32, '#142458');
    bgGrad.addColorStop(0.55, '#0c1538');
    bgGrad.addColorStop(1, '#060a18');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  } else {
    // 體感模式保持畫面完全通透，僅清畫布並加上極淡邊緣暗角以凸顯 UI 與牆壁
    ctx.clearRect(0, 0, w, h);
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(4, 8, 22, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  // 遠方左右緩慢掃動的綜藝聚光燈光束（Studio Spotlights）
  ctx.save();
  const beamConfigs = [
    { ox: w * 0.12, oy: 0, angleBase: 0.42, swing: 0.16, speed: 1.1, color: 'rgba(255, 214, 10, 0.11)' },
    { ox: w * 0.88, oy: 0, angleBase: -0.42, swing: 0.16, speed: 0.95, color: 'rgba(0, 229, 255, 0.11)' },
    { ox: w * 0.3, oy: 0, angleBase: 0.2, swing: 0.12, speed: 1.4, color: 'rgba(255, 46, 136, 0.08)' },
    { ox: w * 0.7, oy: 0, angleBase: -0.2, swing: 0.12, speed: 1.25, color: 'rgba(41, 121, 255, 0.09)' },
  ];
  beamConfigs.forEach((b) => {
    const ang = b.angleBase + Math.sin(state.studioTime * b.speed) * b.swing;
    const len = h * 1.15;
    const spread = w * 0.12;
    const ex = b.ox + Math.sin(ang) * len;
    const ey = b.oy + Math.cos(ang) * len;
    const grad = ctx.createLinearGradient(b.ox, b.oy, ex, ey);
    grad.addColorStop(0, b.color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.ox - 12, b.oy);
    ctx.lineTo(b.ox + 12, b.oy);
    ctx.lineTo(ex + spread, ey);
    ctx.lineTo(ex - spread, ey);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();

  // 遠方舞臺節目拱門 + 跑馬燈泡（Marquee Chase Lights）
  ctx.save();
  const archW = w * 0.34;
  const archH = h * 0.22;
  ctx.strokeStyle = 'rgba(255, 214, 10, 0.55)';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#ffd60a';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.roundRect(vx - archW * 0.5, vy - archH * 0.65, archW, archH * 0.85, 16);
  ctx.stroke();

  // 跑馬燈燈泡
  const bulbCount = 12;
  for (let i = 0; i < bulbCount; i++) {
    const t = i / (bulbCount - 1);
    const bx = vx - archW * 0.46 + t * archW * 0.92;
    const by = vy - archH * 0.65;
    const active = Math.floor(state.studioTime * 6 + i) % 3 === 0;
    ctx.fillStyle = active ? '#ffe45e' : 'rgba(255, 214, 10, 0.28)';
    ctx.shadowBlur = active ? 10 : 0;
    ctx.beginPath();
    ctx.arc(bx, by, active ? 3.8 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 反光鏡面綜藝舞臺跑道
  const gridSpeed = state.phase === 'playing' ? 0.62 + state.level * 0.08 : 0.22;
  state.gridOffset = (state.gridOffset + dt * gridSpeed) % 1;

  ctx.save();
  // 跑道底面（體感模式下完全不遮擋真實攝影機畫面，只保留透視線條）
  if (state.mode !== 'camera') {
    const runwayGrad = ctx.createLinearGradient(0, vy, 0, h);
    runwayGrad.addColorStop(0, 'rgba(18, 42, 104, 0.65)');
    runwayGrad.addColorStop(0.5, 'rgba(14, 28, 72, 0.8)');
    runwayGrad.addColorStop(1, 'rgba(8, 16, 40, 0.92)');
    ctx.fillStyle = runwayGrad;
    ctx.beginPath();
    ctx.moveTo(vx - w * 0.16, vy);
    ctx.lineTo(vx + w * 0.16, vy);
    ctx.lineTo(w * 1.02, h);
    ctx.lineTo(-w * 0.02, h);
    ctx.closePath();
    ctx.fill();
  }

  // 跑道兩側黃黑警戒邊條
  ctx.strokeStyle = state.mode === 'camera' ? 'rgba(255, 214, 10, 0.45)' : 'rgba(255, 214, 10, 0.72)';
  ctx.lineWidth = state.mode === 'camera' ? 2.5 : 4;
  ctx.beginPath();
  ctx.moveTo(vx - w * 0.16, vy);
  ctx.lineTo(-w * 0.02, h);
  ctx.moveTo(vx + w * 0.16, vy);
  ctx.lineTo(w * 1.02, h);
  ctx.stroke();

  // 放射狀輔助線
  const rays = 8;
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = state.mode === 'camera' ? 'rgba(0, 229, 255, 0.12)' : 'rgba(0, 229, 255, 0.22)';
  for (let i = -rays; i <= rays; i++) {
    const topX = vx + (i / rays) * w * 0.16;
    const bottomX = vx + (i / rays) * w * 0.52;
    ctx.beginPath();
    ctx.moveTo(topX, vy);
    ctx.lineTo(bottomX, h);
    ctx.stroke();
  }

  // 橫向距離線（指數透視，搭配金黃/亮青跑燈感）
  for (let i = 0; i < 8; i++) {
    const t = ((i + state.gridOffset) / 8) ** 2.1;
    const y = vy + (h - vy) * t;
    const halfSpan = w * 0.16 + t * (w * 0.36);
    const alphaScale = state.mode === 'camera' ? 0.5 : 1;
    ctx.strokeStyle = i % 2 === 0
      ? `rgba(0, 229, 255, ${(0.14 + t * 0.34) * alphaScale})`
      : `rgba(255, 214, 10, ${(0.1 + t * 0.22) * alphaScale})`;
    ctx.lineWidth = 1.5 + t * 2;
    ctx.beginPath();
    ctx.moveTo(vx - halfSpan, y);
    ctx.lineTo(vx + halfSpan, y);
    ctx.stroke();
  }

  // 體感模式站位導引虛線（幫助玩家一眼確認自己是否置中）
  if (state.mode === 'camera') {
    const guideX = state.baseline ? state.baseline.centerX * w : w * 0.5;
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = state.latestLandmarks ? 'rgba(0, 230, 118, 0.45)' : 'rgba(255, 214, 10, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(guideX, h * 0.12);
    ctx.lineTo(guideX, h * 0.94);
    ctx.stroke();
    ctx.restore();
  }

  // 舞臺地平線亮光
  const horizonGrad = ctx.createRadialGradient(vx, vy, 8, vx, vy, w * 0.42);
  const hAlpha = state.mode === 'camera' ? 0.35 : 1;
  horizonGrad.addColorStop(0, `rgba(255, 214, 10, ${0.28 * hAlpha})`);
  horizonGrad.addColorStop(0.45, `rgba(0, 229, 255, ${0.18 * hAlpha})`);
  horizonGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
  ctx.fillStyle = horizonGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// 離屏畫布：用來製作真實挖穿人型剪影洞的厚重立體牆壁
const wallBuffer = document.createElement('canvas');
const wallCtx = wallBuffer.getContext('2d');

// 取得各種姿勢的動感標準化人型關節座標（原點為牆壁中心，單位為人物基準尺寸 s）
function getHumanoidPose(poseId) {
  const poses = {
    NEUTRAL: {
      offsetX: 0,
      headTilt: 0,
      head: [0, -0.35],
      neck: [0, -0.22],
      lShoulder: [-0.145, -0.18],
      rShoulder: [0.145, -0.18],
      lElbow: [-0.21, -0.02],
      rElbow: [0.21, -0.02],
      lHand: [-0.19, 0.12],
      rHand: [0.19, 0.12],
      waistL: [-0.095, -0.03],
      waistR: [0.095, -0.03],
      lHip: [-0.09, 0.08],
      rHip: [0.09, 0.08],
      lKnee: [-0.12, 0.24],
      rKnee: [0.12, 0.24],
      lFoot: [-0.15, 0.41],
      rFoot: [0.15, 0.41],
      lToe: [-0.2, 0.425],
      rToe: [0.2, 0.425],
    },
    LEFT: {
      offsetX: -0.24,
      headTilt: -0.22,
      head: [-0.09, -0.3],
      neck: [-0.05, -0.18],
      lShoulder: [-0.19, -0.13],
      rShoulder: [0.09, -0.16],
      lElbow: [-0.29, -0.01],
      rElbow: [0.23, -0.07],
      lHand: [-0.23, 0.11],
      rHand: [0.32, 0.04],
      waistL: [-0.11, -0.01],
      waistR: [0.07, -0.02],
      lHip: [-0.08, 0.1],
      rHip: [0.08, 0.09],
      lKnee: [-0.22, 0.24],
      rKnee: [0.16, 0.25],
      lFoot: [-0.25, 0.41],
      rFoot: [0.24, 0.41],
      lToe: [-0.31, 0.425],
      rToe: [0.29, 0.425],
    },
    RIGHT: {
      offsetX: 0.24,
      headTilt: 0.22,
      head: [0.09, -0.3],
      neck: [0.05, -0.18],
      lShoulder: [-0.09, -0.16],
      rShoulder: [0.19, -0.13],
      lElbow: [-0.23, -0.07],
      rElbow: [0.29, -0.01],
      lHand: [-0.32, 0.04],
      rHand: [0.23, 0.11],
      waistL: [-0.07, -0.02],
      waistR: [0.11, -0.01],
      lHip: [-0.08, 0.09],
      rHip: [0.08, 0.1],
      lKnee: [-0.16, 0.25],
      rKnee: [0.22, 0.24],
      lFoot: [-0.24, 0.41],
      rFoot: [0.25, 0.41],
      lToe: [-0.29, 0.425],
      rToe: [0.31, 0.425],
    },
    DUCK: {
      offsetX: 0,
      headTilt: 0.08,
      head: [0, 0.03],
      neck: [0, 0.12],
      lShoulder: [-0.15, 0.15],
      rShoulder: [0.15, 0.15],
      lElbow: [-0.24, 0.12],
      rElbow: [0.24, 0.12],
      lHand: [-0.13, 0.0],
      rHand: [0.13, 0.0],
      waistL: [-0.12, 0.22],
      waistR: [0.12, 0.22],
      lHip: [-0.11, 0.29],
      rHip: [0.11, 0.29],
      lKnee: [-0.28, 0.25],
      rKnee: [0.28, 0.25],
      lFoot: [-0.21, 0.42],
      rFoot: [0.21, 0.42],
      lToe: [-0.27, 0.435],
      rToe: [0.27, 0.435],
    },
    HANDS_UP: {
      offsetX: 0,
      headTilt: 0,
      head: [0, -0.24],
      neck: [0, -0.12],
      lShoulder: [-0.145, -0.08],
      rShoulder: [0.145, -0.08],
      lElbow: [-0.25, -0.23],
      rElbow: [0.25, -0.23],
      lHand: [-0.2, -0.43],
      rHand: [0.2, -0.43],
      waistL: [-0.09, 0.05],
      waistR: [0.09, 0.05],
      lHip: [-0.09, 0.15],
      rHip: [0.09, 0.15],
      lKnee: [-0.15, 0.29],
      rKnee: [0.15, 0.29],
      lFoot: [-0.18, 0.43],
      rFoot: [0.18, 0.43],
      lToe: [-0.23, 0.445],
      rToe: [0.23, 0.445],
    },
    T_POSE: {
      offsetX: 0,
      headTilt: 0,
      head: [0, -0.33],
      neck: [0, -0.2],
      lShoulder: [-0.145, -0.15],
      rShoulder: [0.145, -0.15],
      lElbow: [-0.31, -0.14],
      rElbow: [0.31, -0.14],
      lHand: [-0.46, -0.18],
      rHand: [0.46, -0.18],
      waistL: [-0.09, -0.02],
      waistR: [0.09, -0.02],
      lHip: [-0.09, 0.09],
      rHip: [0.09, 0.09],
      lKnee: [-0.16, 0.25],
      rKnee: [0.16, 0.25],
      lFoot: [-0.21, 0.41],
      rFoot: [0.21, 0.41],
      lToe: [-0.26, 0.425],
      rToe: [0.26, 0.425],
    },
    LEFT_UP: {
      offsetX: -0.02,
      headTilt: -0.12,
      head: [-0.02, -0.25],
      neck: [-0.01, -0.13],
      lShoulder: [-0.15, -0.1],
      rShoulder: [0.14, -0.07],
      lElbow: [-0.26, -0.25],
      rElbow: [0.26, 0.02],
      lHand: [-0.21, -0.44],
      rHand: [0.15, 0.09],
      waistL: [-0.095, 0.04],
      waistR: [0.085, 0.05],
      lHip: [-0.09, 0.14],
      rHip: [0.09, 0.15],
      lKnee: [-0.15, 0.29],
      rKnee: [0.13, 0.29],
      lFoot: [-0.19, 0.43],
      rFoot: [0.15, 0.43],
      lToe: [-0.24, 0.445],
      rToe: [0.2, 0.445],
    },
    RIGHT_UP: {
      offsetX: 0.02,
      headTilt: 0.12,
      head: [0.02, -0.25],
      neck: [0.01, -0.13],
      lShoulder: [-0.14, -0.07],
      rShoulder: [0.15, -0.1],
      lElbow: [-0.26, 0.02],
      rElbow: [0.26, -0.25],
      lHand: [-0.15, 0.09],
      rHand: [0.21, -0.44],
      waistL: [-0.085, 0.05],
      waistR: [0.095, 0.04],
      lHip: [-0.09, 0.15],
      rHip: [0.09, 0.14],
      lKnee: [-0.13, 0.29],
      rKnee: [0.15, 0.29],
      lFoot: [-0.15, 0.43],
      rFoot: [0.19, 0.43],
      lToe: [-0.2, 0.445],
      rToe: [0.24, 0.445],
    },
  };
  return poses[poseId] || poses.NEUTRAL;
}

// 繪製上粗下細的平滑有機膠囊肢體（取代僵硬等粗直線）
function drawTaperedSegment(targetCtx, x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) {
    targetCtx.beginPath();
    targetCtx.arc(x1, y1, Math.max(r1, r2), 0, Math.PI * 2);
    targetCtx.fill();
    return;
  }
  const nx = -dy / dist;
  const ny = dx / dist;

  targetCtx.beginPath();
  targetCtx.moveTo(x1 + nx * r1, y1 + ny * r1);
  targetCtx.lineTo(x2 + nx * r2, y2 + ny * r2);
  targetCtx.lineTo(x2 - nx * r2, y2 - ny * r2);
  targetCtx.lineTo(x1 - nx * r1, y1 - ny * r1);
  targetCtx.closePath();
  targetCtx.fill();

  targetCtx.beginPath();
  targetCtx.arc(x1, y1, r1, 0, Math.PI * 2);
  targetCtx.arc(x2, y2, r2, 0, Math.PI * 2);
  targetCtx.fill();
}

// 繪製圓潤平滑且具人體曲線的剪影（供牆壁挖洞、霓虹描邊與參賽者共用）
function paintHumanoidShape(targetCtx, poseOrId, rw, rh, offsetX = 0, offsetY = 0, inflate = 1.0, fillColor = '#000') {
  const p = typeof poseOrId === 'string' ? getHumanoidPose(poseOrId) : poseOrId;
  const s = Math.min(rw, rh) * 0.92;
  const ox = p.offsetX * rw + offsetX;
  const oy = offsetY;

  const pt = (coord) => [ox + coord[0] * s, oy + coord[1] * s];

  targetCtx.save();
  targetCtx.fillStyle = fillColor;
  targetCtx.strokeStyle = fillColor;
  targetCtx.lineCap = 'round';
  targetCtx.lineJoin = 'round';

  // 1) 修長圓潤的橢圓頭部（帶自然傾斜）
  const [hx, hy] = pt(p.head);
  const headRx = s * 0.086 * inflate;
  const headRy = s * 0.104 * inflate;
  targetCtx.save();
  targetCtx.translate(hx, hy);
  targetCtx.rotate(p.headTilt || 0);
  targetCtx.beginPath();
  targetCtx.ellipse(0, 0, headRx, headRy, 0, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.restore();

  // 2) 頸部與斜方肌平滑銜接
  const [nx, ny] = pt(p.neck);
  drawTaperedSegment(targetCtx, hx, hy + headRy * 0.55, s * 0.04 * inflate, nx, ny + s * 0.035, s * 0.056 * inflate);

  // 3) 帶自然腰身與圓潤胸胯弧度的軀幹（二次貝茲曲線）
  const [lsx, lsy] = pt(p.lShoulder);
  const [rsx, rsy] = pt(p.rShoulder);
  const [wlx, wly] = pt(p.waistL);
  const [wrx, wry] = pt(p.waistR);
  const [lhix, lhiy] = pt(p.lHip);
  const [rhix, rhiy] = pt(p.rHip);
  const padBody = s * 0.022 * (inflate - 1);

  targetCtx.beginPath();
  targetCtx.moveTo(lsx - padBody, lsy - s * 0.02 * inflate);
  targetCtx.quadraticCurveTo(nx, ny - s * 0.025 * inflate, rsx + padBody, rsy - s * 0.02 * inflate);
  targetCtx.quadraticCurveTo(wrx + s * 0.025 * inflate, wry, rhix + s * 0.042 * inflate, rhiy + s * 0.015 * inflate);
  targetCtx.quadraticCurveTo(
    (lhix + rhix) * 0.5,
    (lhiy + rhiy) * 0.5 + s * 0.075 * inflate,
    lhix - s * 0.042 * inflate,
    lhiy + s * 0.015 * inflate
  );
  targetCtx.quadraticCurveTo(wlx - s * 0.025 * inflate, wly, lsx - padBody, lsy - s * 0.02 * inflate);
  targetCtx.closePath();
  targetCtx.fill();

  // 圓潤肩頭補滿
  const shoulderR = s * 0.062 * inflate;
  targetCtx.beginPath();
  targetCtx.arc(lsx, lsy, shoulderR, 0, Math.PI * 2);
  targetCtx.arc(rsx, rsy, shoulderR, 0, Math.PI * 2);
  targetCtx.fill();

  // 4) 漸細雙臂（上臂飽滿 -> 手肘圓潤 -> 手腕纖細 -> 橢圓手掌）
  const [lex, ley] = pt(p.lElbow);
  const [lhx, lhy] = pt(p.lHand);
  const [rex, rey] = pt(p.rElbow);
  const [rhx, rhy] = pt(p.rHand);

  const upperArmR = s * 0.052 * inflate;
  const elbowR = s * 0.044 * inflate;
  const wristR = s * 0.036 * inflate;

  drawTaperedSegment(targetCtx, lsx, lsy, upperArmR, lex, ley, elbowR);
  drawTaperedSegment(targetCtx, lex, ley, elbowR, lhx, lhy, wristR);

  drawTaperedSegment(targetCtx, rsx, rsy, upperArmR, rex, rey, elbowR);
  drawTaperedSegment(targetCtx, rex, rey, elbowR, rhx, rhy, wristR);

  // 自然微展手掌
  const handR = s * 0.048 * inflate;
  targetCtx.beginPath();
  targetCtx.arc(lhx, lhy, handR, 0, Math.PI * 2);
  targetCtx.arc(rhx, rhy, handR, 0, Math.PI * 2);
  targetCtx.fill();

  // 5) 漸細雙腿（大腿飽滿 -> 膝蓋圓潤 -> 腳踝俐落 -> 自然腳掌）
  const [lkx, lky] = pt(p.lKnee);
  const [rkx, rky] = pt(p.rKnee);
  const [lfx, lfy] = pt(p.lFoot);
  const [rfx, rfy] = pt(p.rFoot);
  const [ltx, lty] = pt(p.lToe);
  const [rtx, rty] = pt(p.rToe);

  const thighR = s * 0.068 * inflate;
  const kneeR = s * 0.055 * inflate;
  const ankleR = s * 0.042 * inflate;

  drawTaperedSegment(targetCtx, lhix, lhiy, thighR, lkx, lky, kneeR);
  drawTaperedSegment(targetCtx, lkx, lky, kneeR, lfx, lfy, ankleR);
  drawTaperedSegment(targetCtx, lfx, lfy, ankleR * 0.96, ltx, lty, ankleR * 0.78);

  drawTaperedSegment(targetCtx, rhix, rhiy, thighR, rkx, rky, kneeR);
  drawTaperedSegment(targetCtx, rkx, rky, kneeR, rfx, rfy, ankleR);
  drawTaperedSegment(targetCtx, rfx, rfy, ankleR * 0.96, rtx, rty, ankleR * 0.78);

  targetCtx.restore();
}

function drawWall(wall, isNearest) {
  const w = state.canvasWidth;
  const h = state.canvasHeight;
  const vx = w * 0.5;
  const vy = h * 0.35;

  // 透視縮放（z=1 遠處小，z=0 近處大）
  const p = 1 - Math.max(0, Math.min(1, wall.z));
  const scale = 0.16 + Math.pow(p, 1.85) * 0.92;
  const rw = w * 0.84 * scale;
  const rh = h * 0.74 * scale;
  const cx = vx;
  const cy = vy + (h * 0.55 - vy) * Math.pow(p, 1.5);

  const pose = POSES[wall.poseId];
  const matched = isNearest && state.activePose === wall.poseId;
  const borderColor = matched ? '#00e676' : pose.color;
  const depth = Math.max(4, 24 * scale);
  const pad = Math.ceil(depth + 26 * scale + 10);
  const bw = Math.max(8, Math.ceil(rw + pad * 2));
  const bh = Math.max(8, Math.ceil(rh + pad * 2));

  // 調整離屏畫布尺寸（僅在超出容量時擴充，避免每幀重新配置記憶體）
  if (wallBuffer.width < bw || wallBuffer.height < bh) {
    wallBuffer.width = Math.max(wallBuffer.width, bw + 64);
    wallBuffer.height = Math.max(wallBuffer.height, bh + 64);
  }
  wallCtx.clearRect(0, 0, bw, bh);

  const bcx = bw * 0.5;
  const bcy = bh * 0.5;
  const x0 = bcx - rw * 0.5;
  const y0 = bcy - rh * 0.5;
  const radius = Math.max(4, 14 * scale);

  // 0) 繪製 3D 牆壁立體頂面厚度（發泡保麗龍/金屬牆質感）
  ctx.save();
  ctx.fillStyle = matched ? '#0e523a' : '#252d52';
  ctx.beginPath();
  ctx.moveTo(cx - rw * 0.5 + radius * 0.5, cy - rh * 0.5);
  ctx.lineTo(cx + rw * 0.5 - radius * 0.5, cy - rh * 0.5);
  ctx.lineTo(cx + rw * 0.48, cy - rh * 0.5 - depth * 0.55);
  ctx.lineTo(cx - rw * 0.48, cy - rh * 0.5 - depth * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = Math.max(1, 2 * scale);
  ctx.stroke();
  ctx.restore();

  // 1) 繪製厚實日本綜藝「銀灰金屬＋黃黑警戒」大牆主體
  wallCtx.save();
  wallCtx.beginPath();
  wallCtx.roundRect(x0, y0, rw, rh, radius);
  wallCtx.clip();

  const wallGrad = wallCtx.createLinearGradient(x0, y0, x0 + rw, y0 + rh);
  if (matched) {
    wallGrad.addColorStop(0, '#117a57');
    wallGrad.addColorStop(0.45, '#19a374');
    wallGrad.addColorStop(1, '#0d5940');
  } else {
    wallGrad.addColorStop(0, '#3a456e');
    wallGrad.addColorStop(0.28, '#283157');
    wallGrad.addColorStop(0.7, '#1d2444');
    wallGrad.addColorStop(1, '#151a36');
  }
  wallCtx.fillStyle = wallGrad;
  wallCtx.fillRect(x0, y0, rw, rh);

  // 金屬髮絲/斜紋質感
  wallCtx.strokeStyle = matched ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.055)';
  wallCtx.lineWidth = Math.max(1, 3 * scale);
  const stripeGap = Math.max(12, 24 * scale);
  for (let sx = -rh; sx < rw + rh; sx += stripeGap) {
    wallCtx.beginPath();
    wallCtx.moveTo(x0 + sx, y0);
    wallCtx.lineTo(x0 + sx - rh * 0.35, y0 + rh);
    wallCtx.stroke();
  }

  // 上下邊緣：經典日本綜藝「黃黑斜線警示條紋」
  const barH = Math.max(5, 16 * scale);
  const drawHazardBar = (by) => {
    wallCtx.save();
    wallCtx.beginPath();
    wallCtx.rect(x0, by, rw, barH);
    wallCtx.clip();
    wallCtx.fillStyle = matched ? '#00e676' : '#ffd60a';
    wallCtx.fillRect(x0, by, rw, barH);
    wallCtx.fillStyle = matched ? 'rgba(0, 48, 30, 0.82)' : 'rgba(18, 22, 36, 0.86)';
    const hw = Math.max(6, 18 * scale);
    for (let hx = x0 - barH; hx < x0 + rw + barH; hx += hw * 2) {
      wallCtx.beginPath();
      wallCtx.moveTo(hx, by + barH);
      wallCtx.lineTo(hx + hw, by + barH);
      wallCtx.lineTo(hx + hw + barH * 0.7, by);
      wallCtx.lineTo(hx + barH * 0.7, by);
      wallCtx.closePath();
      wallCtx.fill();
    }
    wallCtx.restore();
  };
  drawHazardBar(y0);
  drawHazardBar(y0 + rh - barH);

  // 工業金屬鉚釘裝飾（增加厚實感）
  if (scale > 0.32) {
    const rivetR = Math.max(1.5, 4 * scale);
    const rxOff = Math.max(6, 18 * scale);
    const ryOff = barH + Math.max(6, 14 * scale);
    const rivets = [
      [x0 + rxOff, y0 + ryOff],
      [x0 + rw - rxOff, y0 + ryOff],
      [x0 + rxOff, y0 + rh - ryOff],
      [x0 + rw - rxOff, y0 + rh - ryOff],
    ];
    rivets.forEach(([rx, ry]) => {
      wallCtx.fillStyle = 'rgba(255, 255, 255, 0.48)';
      wallCtx.beginPath();
      wallCtx.arc(rx, ry, rivetR, 0, Math.PI * 2);
      wallCtx.fill();
    });
  }
  wallCtx.restore();

  // 2) 人型剪影洞切面厚度與外發光邊框（畫在挖空前，產生立體內凹感）
  wallCtx.save();
  wallCtx.translate(bcx, bcy);
  // 厚實切面暗色層
  paintHumanoidShape(wallCtx, wall.poseId, rw, rh, 0, Math.max(3, 8 * scale), 1.14, 'rgba(0,0,0,0.45)');
  // 外圈發光霓虹層
  wallCtx.shadowColor = borderColor;
  wallCtx.shadowBlur = matched ? 28 : 16;
  paintHumanoidShape(wallCtx, wall.poseId, rw, rh, 0, 0, 1.075, borderColor);
  wallCtx.restore();

  // 3) 真實挖穿人型剪影洞
  wallCtx.save();
  wallCtx.globalCompositeOperation = 'destination-out';
  wallCtx.translate(bcx, bcy);
  paintHumanoidShape(wallCtx, wall.poseId, rw, rh, 0, 0, 1.0, '#000000');
  wallCtx.restore();

  // 4) 牆壁外框亮邊與四角支架
  wallCtx.save();
  wallCtx.beginPath();
  wallCtx.roundRect(x0, y0, rw, rh, radius);
  wallCtx.lineWidth = Math.max(2, 4.5 * scale);
  wallCtx.strokeStyle = borderColor;
  wallCtx.shadowColor = borderColor;
  wallCtx.shadowBlur = matched ? 22 : 12;
  wallCtx.stroke();

  const brk = Math.max(8, 28 * scale);
  wallCtx.lineWidth = Math.max(2.5, 6 * scale);
  wallCtx.strokeStyle = '#ffffff';
  wallCtx.shadowBlur = 8;
  wallCtx.beginPath();
  wallCtx.moveTo(x0, y0 + brk); wallCtx.lineTo(x0, y0); wallCtx.lineTo(x0 + brk, y0);
  wallCtx.moveTo(x0 + rw - brk, y0); wallCtx.lineTo(x0 + rw, y0); wallCtx.lineTo(x0 + rw, y0 + brk);
  wallCtx.moveTo(x0, y0 + rh - brk); wallCtx.lineTo(x0, y0 + rh); wallCtx.lineTo(x0 + brk, y0 + rh);
  wallCtx.moveTo(x0 + rw - brk, y0 + rh); wallCtx.lineTo(x0 + rw, y0 + rh); wallCtx.lineTo(x0 + rw, y0 + rh - brk);
  wallCtx.stroke();
  wallCtx.restore();

  // 5) 繪製到主畫布（體感模式下牆面略為半透明，方便看清自己的位置與姿勢）
  ctx.save();
  if (state.mode === 'camera') {
    ctx.globalAlpha = 0.84;
  }
  ctx.drawImage(wallBuffer, 0, 0, bw, bh, cx - bcx, cy - bcy, bw, bh);
  ctx.restore();

  // 6) 牆面頂部綜藝立體貼紙銘牌
  if (scale > 0.3) {
    ctx.save();
    ctx.font = `900 ${Math.round(Math.max(12, 23 * scale))}px "Noto Sans TC", sans-serif`;
    const labelText = pose.shortLabel;
    const labelW = ctx.measureText(labelText).width + 26 * scale;
    const labelH = Math.max(20, 34 * scale);
    const lx = cx - labelW * 0.5;
    const ly = cy - rh * 0.5 - labelH * 0.45;

    ctx.fillStyle = matched ? '#00e676' : '#ffd60a';
    ctx.strokeStyle = '#0b1026';
    ctx.lineWidth = Math.max(2, 3.5 * scale);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(lx, ly, labelW, labelH, 8 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0b1026';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, cx, ly + labelH * 0.52);
    ctx.restore();
  }
}

// 銀色緊身衣角色的平滑補間姿勢狀態（消除切換動作時的生硬跳動）
let smoothedAvatarPose = null;

function lerpAvatarPose(targetPoseId, dt) {
  const target = getHumanoidPose(targetPoseId);
  if (!smoothedAvatarPose) {
    smoothedAvatarPose = structuredClone(target);
    return smoothedAvatarPose;
  }
  const factor = 1 - Math.exp(-dt * 16);
  smoothedAvatarPose.offsetX += (target.offsetX - smoothedAvatarPose.offsetX) * factor;
  smoothedAvatarPose.headTilt += ((target.headTilt || 0) - (smoothedAvatarPose.headTilt || 0)) * factor;
  for (const key of Object.keys(target)) {
    if (Array.isArray(target[key])) {
      smoothedAvatarPose[key][0] += (target[key][0] - smoothedAvatarPose[key][0]) * factor;
      smoothedAvatarPose[key][1] += (target[key][1] - smoothedAvatarPose[key][1]) * factor;
    }
  }
  return smoothedAvatarPose;
}

// 繪製日本節目「銀色緊身衣參賽者」造型角色（與牆壁剪影洞 100% 匹配，帶平滑過渡與呼吸感）
function drawAvatar(poseId, dt = 0.016) {
  const w = state.canvasWidth;
  const h = state.canvasHeight;
  const cx = w * 0.5;
  const breatheY = Math.sin(state.studioTime * 4.2) * 2.5;
  const cy = h * 0.56 + breatheY;
  const rw = w * 0.8;
  const rh = h * 0.72;

  const nearest = state.walls.find((wall) => !wall.resolved);
  const matched = nearest && poseId === nearest.poseId;
  const glowColor = matched ? '#00e676' : '#00e5ff';
  const poseData = lerpAvatarPose(poseId, dt);
  const s = Math.min(rw, rh) * 0.92;
  const ox = poseData.offsetX * rw;

  // 腳底舞臺聚光燈投影圓影
  ctx.save();
  const footY = h * 0.56 + 0.44 * s;
  const shadowGrad = ctx.createRadialGradient(cx + ox, footY, 6, cx + ox, footY, s * 0.3);
  shadowGrad.addColorStop(0, matched ? 'rgba(0, 230, 118, 0.45)' : 'rgba(0, 229, 255, 0.38)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(cx + ox, footY, s * 0.28, s * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);

  // 外發光輪廓（鎖定時亮綠脈衝）
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = matched ? 30 : 18;
  paintHumanoidShape(ctx, poseData, rw, rh, 0, 0, 0.96, glowColor);

  // 銀色緊身衣主體（金屬反光漸層）
  ctx.shadowBlur = 0;
  const suitGrad = ctx.createLinearGradient(ox - s * 0.22, -s * 0.42, ox + s * 0.22, s * 0.42);
  if (matched) {
    suitGrad.addColorStop(0, '#eafff5');
    suitGrad.addColorStop(0.5, '#6df5b6');
    suitGrad.addColorStop(1, '#129b60');
  } else {
    suitGrad.addColorStop(0, '#ffffff');
    suitGrad.addColorStop(0.45, '#b8d7f5');
    suitGrad.addColorStop(1, '#4c6f9c');
  }
  paintHumanoidShape(ctx, poseData, rw, rh, 0, 0, 0.86, suitGrad);

  // 護目鏡光條（隨頭部微傾，超有綜藝特攝參賽者感）
  const hx = ox + poseData.head[0] * s;
  const hy = poseData.head[1] * s;
  const visorW = s * 0.13;
  const visorH = Math.max(3, s * 0.042);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(poseData.headTilt || 0);
  ctx.fillStyle = matched ? '#00e676' : '#ffd60a';
  ctx.shadowColor = matched ? '#00e676' : '#ffd60a';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.roundRect(-visorW * 0.5, -visorH * 0.6, visorW, visorH, visorH * 0.5);
  ctx.fill();
  ctx.restore();

  // 胸口發光能量徽章
  const coreX = ox + poseData.neck[0] * s;
  const coreY = ((poseData.lShoulder[1] + poseData.waistL[1]) * 0.55) * s;
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(coreX, coreY, Math.max(3, s * 0.028), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// 繪製飄落彩色紙花彩帶（Confetti）
function drawConfetti(dt) {
  for (let i = state.confetti.length - 1; i >= 0; i--) {
    const c = state.confetti[i];
    c.life -= dt;
    if (c.life <= 0) {
      state.confetti.splice(i, 1);
      continue;
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 420 * dt;
    c.vx *= 0.99;
    c.rot += c.vrot * dt;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life / 0.45));
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
    ctx.restore();
  }
}

// 繪製撞牆時的漫畫感衝擊放射狀線條
function drawImpactLines(dt) {
  if (state.impactLinesAlpha <= 0.01) return;
  const w = state.canvasWidth;
  const h = state.canvasHeight;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(cx, cy);

  ctx.save();
  ctx.globalAlpha = state.impactLinesAlpha;
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 4;
  const count = 24;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const inner = maxR * (0.48 + (i % 2) * 0.08);
    ctx.strokeStyle = i % 2 === 0 ? '#ff3b5c' : '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
    ctx.stroke();
  }
  ctx.restore();
  state.impactLinesAlpha = Math.max(0, state.impactLinesAlpha - dt * 1.6);
}

// 繪製舞臺下方距離警戒進度條
function drawDistanceBar() {
  if (state.phase !== 'playing') return;
  const nearest = state.walls.find((wall) => !wall.resolved);
  if (!nearest) return;

  const progress = 1 - Math.max(0, Math.min(1, nearest.z));
  const w = state.canvasWidth;
  const h = state.canvasHeight;
  const barW = Math.min(340, w * 0.44);
  const barH = 10;
  const x = (w - barW) * 0.5;
  const y = h - 22;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 10, 26, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, barW, barH, 6);
  ctx.fill();
  ctx.stroke();

  const barColor = progress > 0.78 ? '#ff3b5c' : progress > 0.48 ? '#ffd60a' : '#00e5ff';
  ctx.fillStyle = barColor;
  ctx.shadowColor = barColor;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, Math.max(6, (barW - 2) * progress), barH - 2, 5);
  ctx.fill();
  ctx.restore();
}

// 繪製體感即時霓虹骨架（姿勢鎖定時亮綠發光，FEVER 時呈現狂熱金光）
function drawSkeleton(landmarks, matched = false) {
  if (!landmarks) return;
  const w = state.canvasWidth;
  const h = state.canvasHeight;

  const boneColor = matched ? '#00e676' : state.fever ? '#ffd60a' : '#00f5d4';
  const jointColor = matched ? '#ffe45e' : state.fever ? '#ff2e88' : '#ff006e';

  ctx.save();
  ctx.lineWidth = matched ? 6 : 4.2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = boneColor;
  ctx.shadowColor = boneColor;
  ctx.shadowBlur = matched ? 22 : 12;

  POSE_CONNECTIONS.forEach(([a, b]) => {
    const p1 = landmarks[a];
    const p2 = landmarks[b];
    if (!p1 || !p2) return;
    if ((p1.visibility ?? 1) < 0.35 || (p2.visibility ?? 1) < 0.35) return;
    ctx.beginPath();
    ctx.moveTo((1 - p1.x) * w, p1.y * h);
    ctx.lineTo((1 - p2.x) * w, p2.y * h);
    ctx.stroke();
  });

  // 關節圓點
  ctx.fillStyle = jointColor;
  ctx.shadowColor = jointColor;
  ctx.shadowBlur = matched ? 16 : 10;
  const jointRadius = matched ? 7 : 5.5;
  [0, 11, 12, 13, 14, 15, 16, 23, 24].forEach((idx) => {
    const pt = landmarks[idx];
    if (!pt || (pt.visibility ?? 1) < 0.35) return;
    ctx.beginPath();
    ctx.arc((1 - pt.x) * w, pt.y * h, jointRadius, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 180 * dt;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.shadowColor = pt.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function updateTargetBanner() {
  if (state.phase !== 'playing' || state.walls.length === 0) {
    dom.targetBanner.classList.add('hidden');
    return;
  }
  const upcoming = state.walls.filter((wall) => !wall.resolved);
  const nearest = upcoming[0];
  if (!nearest) {
    dom.targetBanner.classList.add('hidden');
    return;
  }
  const pose = POSES[nearest.poseId];
  const matched = state.activePose === nearest.poseId;

  dom.targetBanner.classList.remove('hidden');
  dom.targetIcon.className = pose.icon;
  dom.targetTitle.textContent = pose.label;
  dom.poseStatusBadge.className = `pose-status-badge ${matched ? 'matched' : 'pending'}`;
  dom.poseStatusText.textContent = matched ? '已鎖定' : '調整中';

  // 顯示下一面牆預告（NEXT）
  const nextWall = upcoming[1];
  if (nextWall) {
    const nextPose = POSES[nextWall.poseId];
    dom.nextWallIcon.className = nextPose.icon;
    dom.nextWallLabel.textContent = nextPose.shortLabel;
    dom.nextWallChip.classList.remove('hidden');
  } else {
    dom.nextWallChip.classList.add('hidden');
  }
}

// ---------- 主遊戲迴圈 ----------
function gameLoop(now) {
  if (!state.lastFrameTime) state.lastFrameTime = now;
  const dt = Math.min(0.05, (now - state.lastFrameTime) / 1000);
  state.lastFrameTime = now;

  // 若體感模式啟用，從 video 取得即時骨架
  if (
    state.mode === 'camera' &&
    state.poseLandmarker &&
    dom.video.readyState >= 2 &&
    dom.video.videoWidth > 0 &&
    dom.video.currentTime !== state.lastVideoTime
  ) {
    state.lastVideoTime = dom.video.currentTime;
    try {
      // MediaPipe VIDEO 模式要求 timestamp 必須嚴格遞增（整數毫秒）
      const ts = Math.max(Math.round(now), state.lastDetectTime + 1);
      state.lastDetectTime = ts;
      const result = state.poseLandmarker.detectForVideo(dom.video, ts);
      const landmarks = result.landmarks?.[0] || null;
      state.latestLandmarks = landmarks;
      if (state.phase === 'countdown' && landmarks) {
        // 倒數時持續微調基準站姿，讓玩家有時間退後站好
        updateBaselineSmooth(landmarks);
      }
      const rawPose = classifyCameraPose(landmarks);
      state.cameraPose = smoothCameraPose(rawPose);
      state.poseErrorCount = 0;

      if (landmarks) {
        if (state.distanceHint) {
          setCamStatus('fa-solid fa-arrows-up-down-left-right', state.distanceHint);
        } else {
          const poseInfo = POSES[state.cameraPose];
          const poseText = poseInfo ? poseInfo.shortLabel : '站立待命';
          setCamStatus('fa-solid fa-person-rays', `體感追蹤中｜${poseText}`);
        }
      } else {
        setCamStatus('fa-solid fa-video', '未偵測到人物，請退後並確認光線');
      }
    } catch (err) {
      state.poseErrorCount += 1;
      if (state.poseErrorCount === 1 || state.poseErrorCount % 30 === 0) {
        console.warn('體感骨架辨識異常：', err);
        setCamStatus('fa-solid fa-triangle-exclamation', '體感辨識異常，嘗試重新追蹤...');
      }
    }
  }

  // 更新當前有效姿勢
  if (state.mode === 'camera') {
    state.activePose = state.cameraPose;
  } else {
    state.activePose = state.manualPose;
  }

  // 倒數階段
  if (state.phase === 'countdown') {
    state.countdownTimer -= dt;
    const countNum = Math.ceil(state.countdownTimer);
    if (countNum !== state.lastCountdownNum && countNum >= 0) {
      state.lastCountdownNum = countNum;
      if (countNum > 0) {
        const label = state.mode === 'camera' && countNum === 3 ? '3 請退後站好' : String(countNum);
        showFeedback(label, 'countdown');
        sound.playCountdown(false);
      } else {
        showFeedback('GO!', 'good');
        sound.playCountdown(true);
      }
    }
    if (state.countdownTimer <= 0) {
      state.phase = 'playing';
      updateFeverUi();
      sound.startBgm();
      spawnWall();
    }
  }

  // 遊戲進行階段
  if (state.phase === 'playing') {
    const diff = DIFFICULTY_CONFIG[state.difficulty];
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnWall();
      const dynamicInterval = Math.max(
        diff.minInterval,
        diff.spawnInterval - (state.level - 1) * 0.14
      );
      state.spawnTimer = dynamicInterval;
    }

    const nearestActive = state.walls.find((w) => !w.resolved);

    for (let i = state.walls.length - 1; i >= 0; i--) {
      const wall = state.walls[i];
      wall.z -= wall.speed * dt;

      // 牆壁進入近距離區時紀錄達成時間（寬限判定）與播放一次鎖定音效
      if (!wall.resolved && wall === nearestActive && state.activePose === wall.poseId) {
        if (wall.z <= 0.34) {
          wall.lastMatchedAt = now;
        }
        if (!wall.lockedSoundPlayed && wall.z <= 0.72) {
          wall.lockedSoundPlayed = true;
          sound.playLockOn();
        }
      }

      if (!wall.resolved && wall.z <= 0.04) {
        wall.resolved = true;
        // 寬限判定：撞擊瞬間符合，或 260ms 內剛達成正確姿勢皆算過關
        const withinGrace = wall.lastMatchedAt > 0 && now - wall.lastMatchedAt <= 260;
        if (state.activePose === wall.poseId || withinGrace) {
          // 通過成功
          state.combo += 1;
          state.maxCombo = Math.max(state.maxCombo, state.combo);
          state.cleared += 1;
          const enteredFever = !state.fever && state.combo >= 5;
          if (state.combo >= 5) {
            state.fever = true;
          }
          const mult = 1 + Math.min(4, Math.floor((state.combo - 1) / 3));
          const feverBonus = state.fever ? 2 : 1;
          state.score += 100 * mult * feverBonus;
          state.level = 1 + Math.floor(state.cleared / 6);
          state.flashColor = state.fever ? '#ffd60a' : '#00e676';
          state.flashAlpha = 0.24;
          spawnBurst(POSES[wall.poseId].color, state.fever ? 36 : 26);
          spawnConfetti(state.fever ? 46 : 34);

          // 連擊達 10 的倍數且未滿血時自動恢復 1 顆心
          let healed = false;
          if (state.combo % 10 === 0 && state.lives < diff.lives) {
            state.lives += 1;
            healed = true;
          }

          updateFeverUi();
          if (healed) {
            showFeedback('連擊回血 +1 ♥', 'fever');
            sound.playHeal();
          } else if (enteredFever) {
            showFeedback('FEVER! 分數 x2', 'fever');
            sound.playFever();
          } else {
            showFeedback(state.combo >= 3 ? `完美連擊 x${state.combo}` : '漂亮通過!', 'good');
            sound.playPass(state.combo);
          }
        } else {
          // 撞牆失敗
          state.combo = 0;
          state.missed += 1;
          state.fever = false;
          state.lives -= 1;
          state.flashColor = '#ff3b5c';
          state.flashAlpha = 0.44;
          state.impactLinesAlpha = 0.88;
          updateFeverUi();
          dom.stageFrame.classList.remove('shake');
          void dom.stageFrame.offsetWidth;
          dom.stageFrame.classList.add('shake');
          showFeedback('糟糕！撞牆！', 'bad');
          sound.playMiss();
          if (state.lives <= 0) {
            updateHud();
            triggerGameOver();
            break;
          }
        }
        updateHud();
      }

      if (wall.z <= -0.15) {
        state.walls.splice(i, 1);
      }
    }
  }

  // ---------- 繪製畫面 ----------
  drawBackgroundTunnel(dt);

  // 由遠到近繪製牆壁
  const sortedWalls = [...state.walls].sort((a, b) => b.z - a.z);
  const nearestWall = state.walls.find((w) => !w.resolved);
  sortedWalls.forEach((wall) => drawWall(wall, wall === nearestWall));

  // 繪製骨架或虛擬角色
  const nearestMatched = Boolean(nearestWall && state.activePose === nearestWall.poseId);
  if (state.mode === 'camera') {
    drawSkeleton(state.latestLandmarks, nearestMatched);
  } else {
    drawAvatar(state.activePose, dt);
  }

  drawParticles(dt);
  drawConfetti(dt);
  drawImpactLines(dt);
  drawDistanceBar();

  // 閃光回饋
  if (state.flashAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = state.flashColor;
    ctx.globalAlpha = state.flashAlpha;
    ctx.fillRect(0, 0, state.canvasWidth, state.canvasHeight);
    ctx.restore();
    state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
  }

  updateTargetBanner();
  // 若正在錄影中，同步更新合成錄影畫布
  if (mediaState.isRecording) {
    renderCompositeFrame();
  }
  requestAnimationFrame(gameLoop);
}

// ---------- 顯示設定、輕提示與一鍵清除設定 ----------
let toastTimer = null;
function showToast(message, kind = 'info') {
  if (!dom.toastBanner) return;
  const iconClass =
    kind === 'success'
      ? 'fa-solid fa-circle-check'
      : kind === 'warn'
        ? 'fa-solid fa-triangle-exclamation'
        : 'fa-solid fa-circle-info';
  dom.toastBanner.innerHTML = `<i class="${iconClass}"></i><span>${message}</span>`;
  dom.toastBanner.className = `toast-banner ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toastBanner.classList.add('hidden');
  }, 2600);
}

function applySettingsToUi() {
  // 同步設定視窗內的 checkbox 狀態
  dom.optShowPhotoBtn.checked = userSettings.showPhotoBtn;
  dom.optShowRecordBtn.checked = userSettings.showRecordBtn;

  // 若正在錄影但使用者把錄影按鈕隱藏，先自動停止並保存錄影
  if (!userSettings.showRecordBtn && mediaState.isRecording) {
    stopRecording();
  }

  // 舞臺拍照／錄影按鈕顯示控制（各自獨立）
  dom.btnCapturePhoto.classList.toggle('hidden', !userSettings.showPhotoBtn);
  dom.btnToggleRecord.classList.toggle('hidden', !userSettings.showRecordBtn);
  const showCaptureBar = userSettings.showPhotoBtn || userSettings.showRecordBtn;
  dom.mediaCaptureBar.classList.toggle('hidden', !showCaptureBar);

  // 音效與難度同步
  sound.muted = userSettings.muted;
  dom.soundIcon.className = sound.muted ? 'fa-solid fa-volume-xmark' : 'fa-solid fa-volume-high';
  dom.diffBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.diff === userSettings.difficulty);
  });
}

function updateSetting(key, value) {
  userSettings[key] = value;
  saveSettings(userSettings);
  applySettingsToUi();
}

function resetAllSettings() {
  try {
    localStorage.removeItem(STORAGE_SETTINGS_KEY);
  } catch {
    // 忽略儲存限制
  }
  Object.assign(userSettings, DEFAULT_SETTINGS);
  sound.muted = false;
  state.difficulty = DEFAULT_SETTINGS.difficulty;
  state.best = state.bestByDiff[state.difficulty] || 0;
  updateHud();
  applySettingsToUi();
  if (typeof window.__resetMascotPos === 'function') {
    window.__resetMascotPos();
  }
  showToast('已一鍵清除並恢復全部預設設定', 'success');
}

// ---------- 拍照、錄影合成與相簿區（IndexedDB 持久化） ----------
const ALBUM_DB_NAME = 'motion_wall_dodge_album_v1';
const ALBUM_STORE_NAME = 'media';

const captureCanvas = document.createElement('canvas');
const captureCtx = captureCanvas.getContext('2d');

const mediaState = {
  items: [], // { id, type, blob, url, mimeType, ext, createdAt, durationSec, mode, score }
  filter: 'all', // 'all' | 'photo' | 'video'
  selectedIds: new Set(),
  isRecording: false,
  recorder: null,
  chunks: [],
  recordStartedAt: 0,
  recordTimerId: null,
  recordMimeType: 'video/webm',
  previewItemId: null,
  db: null,
};

function openAlbumDb() {
  return new Promise((resolve) => {
    if (!window.indexedDB) {
      resolve(null);
      return;
    }
    const req = window.indexedDB.open(ALBUM_DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(ALBUM_STORE_NAME)) {
        db.createObjectStore(ALBUM_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function persistAlbumItem(item) {
  if (!mediaState.db) return;
  try {
    const tx = mediaState.db.transaction(ALBUM_STORE_NAME, 'readwrite');
    const store = tx.objectStore(ALBUM_STORE_NAME);
    store.put({
      id: item.id,
      type: item.type,
      blob: item.blob,
      cleanBlob: item.cleanBlob || null,
      showFb: item.showFb !== false,
      showCopyright: item.showCopyright !== false,
      mimeType: item.mimeType,
      ext: item.ext,
      createdAt: item.createdAt,
      durationSec: item.durationSec,
      mode: item.mode,
      score: item.score,
    });
  } catch (err) {
    console.warn('相簿寫入 IndexedDB 失敗：', err);
  }
}

async function removeAlbumItemFromDb(id) {
  if (!mediaState.db) return;
  try {
    const tx = mediaState.db.transaction(ALBUM_STORE_NAME, 'readwrite');
    tx.objectStore(ALBUM_STORE_NAME).delete(id);
  } catch {
    // 忽略刪除異常
  }
}

async function clearAlbumDb() {
  if (!mediaState.db) return;
  try {
    const tx = mediaState.db.transaction(ALBUM_STORE_NAME, 'readwrite');
    tx.objectStore(ALBUM_STORE_NAME).clear();
  } catch {
    // 忽略清除異常
  }
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimestamp(ms) {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

// 在照片與影片上繪製浮水印（「FB 符號 + 快樂鯉魚秋老虎」與「Copyright © Liyuchiutiger Gongminshen」分開控制）
function drawCaptureWatermark(targetCtx, cw, ch, watermarkOpts = null) {
  const showFb = watermarkOpts ? Boolean(watermarkOpts.showFb) : true;
  const showCopy = watermarkOpts ? Boolean(watermarkOpts.showCopyright) : true;
  if (!showFb && !showCopy) return;

  const scale = Math.max(0.72, Math.min(1.8, cw / 960));
  const padX = Math.round(18 * scale);
  const padY = Math.round(16 * scale);
  let cursorBottom = ch - padY;

  targetCtx.save();

  // 1) 版權宣告（Copyright © Liyuchiutiger Gongminshen）
  if (showCopy) {
    const copyFontSize = Math.round(13 * scale);
    targetCtx.font = `700 ${copyFontSize}px "Noto Sans TC", system-ui, sans-serif`;
    targetCtx.textAlign = 'right';
    targetCtx.textBaseline = 'bottom';
    targetCtx.shadowColor = 'rgba(0, 0, 0, 0.88)';
    targetCtx.shadowBlur = Math.round(6 * scale);
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    targetCtx.fillText('Copyright © Liyuchiutiger Gongminshen', cw - padX, cursorBottom);
    cursorBottom -= copyFontSize + Math.round(8 * scale);
  }

  // 2) FB 粉絲專頁 ICON + 快樂鯉魚秋老虎（合為同一個浮水印膠囊）
  if (showFb) {
    const text = '快樂鯉魚秋老虎';
    const fontSize = Math.round(15 * scale);
    targetCtx.font = `700 ${fontSize}px "Noto Sans TC", system-ui, sans-serif`;
    const textW = targetCtx.measureText(text).width;
    const iconR = Math.round(10 * scale);
    const gap = Math.round(8 * scale);
    const innerPadX = Math.round(11 * scale);
    const pillH = Math.round(30 * scale);
    const pillW = innerPadX * 2 + iconR * 2 + gap + textW;
    const pillX = cw - padX - pillW;
    const pillY = cursorBottom - pillH;

    // 膠囊底板
    targetCtx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    targetCtx.shadowBlur = Math.round(10 * scale);
    targetCtx.fillStyle = 'rgba(8, 16, 40, 0.78)';
    targetCtx.strokeStyle = 'rgba(24, 119, 242, 0.78)';
    targetCtx.lineWidth = Math.max(1.2, 1.5 * scale);
    targetCtx.beginPath();
    targetCtx.roundRect(pillX, pillY, pillW, pillH, pillH * 0.5);
    targetCtx.fill();
    targetCtx.stroke();

    // 向量繪製經典藍色圓形 Facebook ICON（確保在任何裝置都不缺字）
    targetCtx.shadowBlur = 0;
    const iconCx = pillX + innerPadX + iconR;
    const iconCy = pillY + pillH * 0.5;
    targetCtx.fillStyle = '#1877f2';
    targetCtx.beginPath();
    targetCtx.arc(iconCx, iconCy, iconR, 0, Math.PI * 2);
    targetCtx.fill();

    // 白色 "f" 字樣
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = `900 ${Math.round(iconR * 1.55)}px Arial, sans-serif`;
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText('f', iconCx + 0.5 * scale, iconCy + 1.2 * scale);

    // 快樂鯉魚秋老虎文字
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = `700 ${fontSize}px "Noto Sans TC", system-ui, sans-serif`;
    targetCtx.textAlign = 'left';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText(text, iconCx + iconR + gap, iconCy + 0.5 * scale);
  }

  targetCtx.restore();
}

// 合成舞臺目前畫面（體感模式包含等比例鏡像攝影機影像 + 主畫布 + 照片/影片浮水印）
function renderCompositeFrame(lockSize = false, watermarkOpts = null) {
  const targetW = dom.canvas.width || state.canvasWidth;
  const targetH = dom.canvas.height || state.canvasHeight;
  if (!lockSize && (captureCanvas.width !== targetW || captureCanvas.height !== targetH)) {
    captureCanvas.width = targetW;
    captureCanvas.height = targetH;
  } else if (captureCanvas.width === 0 || captureCanvas.height === 0) {
    captureCanvas.width = Math.max(640, targetW);
    captureCanvas.height = Math.max(360, targetH);
  }

  const cw = captureCanvas.width;
  const ch = captureCanvas.height;
  captureCtx.clearRect(0, 0, cw, ch);

  // 若體感模式啟用中，先把鏡像攝影機畫面以 cover 等比畫入底層
  if (state.mode === 'camera' && dom.video.readyState >= 2 && dom.video.videoWidth > 0) {
    const vw = dom.video.videoWidth;
    const vh = dom.video.videoHeight;
    const videoAspect = vw / vh;
    const canvasAspect = cw / ch;
    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;
    if (videoAspect > canvasAspect) {
      sw = vh * canvasAspect;
      sx = (vw - sw) * 0.5;
    } else {
      sh = vw / canvasAspect;
      sy = (vh - sh) * 0.5;
    }
    captureCtx.save();
    captureCtx.translate(cw, 0);
    captureCtx.scale(-1, 1);
    captureCtx.drawImage(dom.video, sx, sy, sw, sh, 0, 0, cw, ch);
    captureCtx.restore();
  } else {
    captureCtx.fillStyle = '#080d22';
    captureCtx.fillRect(0, 0, cw, ch);
  }

  // 疊加遊戲主畫布（牆壁、骨架／角色、粒子、特效）
  captureCtx.drawImage(dom.canvas, 0, 0, cw, ch);

  // 依設定繪製照片／影片浮水印
  drawCaptureWatermark(captureCtx, cw, ch, watermarkOpts);
  return captureCanvas;
}

// 從純淨照片底圖重新合成指定浮水印版本的 PNG Blob
async function composePhotoWithWatermark(sourceBlob, showFb, showCopyright) {
  if (!showFb && !showCopyright) {
    return sourceBlob;
  }
  const bmp = await createImageBitmap(sourceBlob);
  const offCanvas = document.createElement('canvas');
  offCanvas.width = bmp.width;
  offCanvas.height = bmp.height;
  const offCtx = offCanvas.getContext('2d');
  offCtx.drawImage(bmp, 0, 0);
  bmp.close();
  drawCaptureWatermark(offCtx, offCanvas.width, offCanvas.height, { showFb, showCopyright });
  return new Promise((resolve) => {
    offCanvas.toBlob((resBlob) => resolve(resBlob || sourceBlob), 'image/png', 0.95);
  });
}

function addAlbumItem({ type, blob, cleanBlob = null, showFb = true, showCopyright = true, mimeType, ext, durationSec = 0 }) {
  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const item = {
    id,
    type,
    blob,
    cleanBlob,
    showFb,
    showCopyright,
    url: URL.createObjectURL(blob),
    mimeType,
    ext,
    createdAt: Date.now(),
    durationSec,
    mode: state.mode === 'camera' ? '體感' : '鍵盤',
    score: state.score,
  };
  mediaState.items.unshift(item);
  persistAlbumItem(item);
  renderAlbum();
  return item;
}

function downloadAlbumItem(item) {
  if (!item) return;
  const a = document.createElement('a');
  const stamp = new Date(item.createdAt).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  a.href = item.url;
  a.download = `motion-wall-${item.type}-${stamp}.${item.ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function deleteAlbumItem(id) {
  const idx = mediaState.items.findIndex((x) => x.id === id);
  if (idx === -1) return;
  const [removed] = mediaState.items.splice(idx, 1);
  mediaState.selectedIds.delete(id);
  if (removed?.url) {
    URL.revokeObjectURL(removed.url);
  }
  removeAlbumItemFromDb(id);
  if (mediaState.previewItemId === id) {
    closeMediaPreview();
  }
  renderAlbum();
  showToast('已從相簿移除檔案', 'info');
}

function clearAllAlbumItems() {
  if (mediaState.items.length === 0) return;
  mediaState.items.forEach((item) => {
    if (item.url) URL.revokeObjectURL(item.url);
  });
  mediaState.items = [];
  mediaState.selectedIds.clear();
  clearAlbumDb();
  closeMediaPreview();
  renderAlbum();
  showToast('已清空相簿全部照片與影片', 'success');
}

function getFilteredAlbumItems() {
  if (mediaState.filter === 'all') return mediaState.items;
  return mediaState.items.filter((item) => item.type === mediaState.filter);
}

function updateAlbumBatchBar() {
  const visible = getFilteredAlbumItems();
  const validSelected = [];
  mediaState.selectedIds.forEach((id) => {
    if (mediaState.items.some((x) => x.id === id)) {
      validSelected.push(id);
    } else {
      mediaState.selectedIds.delete(id);
    }
  });

  const selCount = validSelected.length;
  const allVisibleSelected = visible.length > 0 && visible.every((item) => mediaState.selectedIds.has(item.id));

  dom.selectAllText.textContent = allVisibleSelected ? '取消全選' : '全選';
  dom.btnSelectAllAlbum.disabled = visible.length === 0;

  dom.batchDownloadText.textContent = `批次下載 (${selCount})`;
  dom.btnBatchDownload.disabled = selCount === 0;

  dom.batchDeleteText.textContent = `刪除已選 (${selCount})`;
  dom.btnBatchDelete.disabled = selCount === 0;

  const hasSelectedPhoto = mediaState.items.some(
    (item) => mediaState.selectedIds.has(item.id) && item.type === 'photo'
  );
  dom.btnBatchShowCopy.disabled = !hasSelectedPhoto;
  dom.btnBatchHideCopy.disabled = !hasSelectedPhoto;
  dom.btnBatchShowFb.disabled = !hasSelectedPhoto;
  dom.btnBatchHideFb.disabled = !hasSelectedPhoto;
}

async function toggleSinglePhotoWatermark(id, field) {
  const item = mediaState.items.find((x) => x.id === id);
  if (!item || item.type !== 'photo') return;
  if (!item.cleanBlob) {
    showToast('舊版照片未保存純淨底圖，無法調整浮水印', 'warn');
    return;
  }
  const nextVal = !(item[field] !== false);
  item[field] = nextVal;
  const nextBlob = await composePhotoWithWatermark(item.cleanBlob, item.showFb !== false, item.showCopyright !== false);
  const oldUrl = item.url;
  item.blob = nextBlob;
  item.url = URL.createObjectURL(nextBlob);
  if (oldUrl) URL.revokeObjectURL(oldUrl);
  persistAlbumItem(item);
  renderAlbum();
  if (mediaState.previewItemId === item.id) {
    openMediaPreview(item.id);
  }
  const label = field === 'showCopyright' ? 'Copyright © Liyuchiutiger Gongminshen' : '快樂鯉魚秋老虎';
  showToast(`已${nextVal ? '顯示' : '隱藏'}此照片的 ${label}`, 'info');
}

async function batchSetPhotoWatermark(field, value) {
  const selectedPhotos = mediaState.items.filter(
    (item) => mediaState.selectedIds.has(item.id) && item.type === 'photo'
  );
  if (selectedPhotos.length === 0) {
    showToast('請先勾選至少一張照片（影片不支援事後更改浮水印）', 'warn');
    return;
  }

  let updated = 0;
  let missingCleanCount = 0;
  for (const item of selectedPhotos) {
    if (!item.cleanBlob) {
      missingCleanCount += 1;
      continue;
    }
    item[field] = value;
    const nextBlob = await composePhotoWithWatermark(item.cleanBlob, item.showFb, item.showCopyright);
    const oldUrl = item.url;
    item.blob = nextBlob;
    item.url = URL.createObjectURL(nextBlob);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    persistAlbumItem(item);
    updated += 1;
    if (mediaState.previewItemId === item.id) {
      openMediaPreview(item.id);
    }
  }

  renderAlbum();
  const label = field === 'showCopyright' ? 'Copyright © Liyuchiutiger Gongminshen' : '快樂鯉魚秋老虎';
  const action = value ? '顯示' : '隱藏';
  if (updated > 0 && missingCleanCount === 0) {
    showToast(`已批次${action} ${updated} 張照片的 ${label}`, 'success');
  } else if (updated > 0) {
    showToast(`已更新 ${updated} 張照片（另有 ${missingCleanCount} 張舊照片無底圖無法重繪）`, 'info');
  } else {
    showToast('舊版照片未保存純淨底圖，無法重新調整浮水印', 'warn');
  }
}

function toggleAlbumSelection(id) {
  if (mediaState.selectedIds.has(id)) {
    mediaState.selectedIds.delete(id);
  } else {
    mediaState.selectedIds.add(id);
  }
  renderAlbum();
}

function toggleSelectAllVisibleAlbum() {
  const visible = getFilteredAlbumItems();
  if (visible.length === 0) return;
  const allSelected = visible.every((item) => mediaState.selectedIds.has(item.id));
  if (allSelected) {
    visible.forEach((item) => mediaState.selectedIds.delete(item.id));
  } else {
    visible.forEach((item) => mediaState.selectedIds.add(item.id));
  }
  renderAlbum();
}

function batchDownloadSelected() {
  const targets = mediaState.items.filter((item) => mediaState.selectedIds.has(item.id));
  if (targets.length === 0) {
    showToast('請先勾選要下載的照片或影片', 'warn');
    return;
  }
  targets.forEach((item, index) => {
    setTimeout(() => {
      downloadAlbumItem(item);
    }, index * 220);
  });
  showToast(`已開始批次下載 ${targets.length} 個檔案`, 'success');
}

function batchDeleteSelected() {
  const targets = mediaState.items.filter((item) => mediaState.selectedIds.has(item.id));
  if (targets.length === 0) return;
  const targetIdSet = new Set(targets.map((t) => t.id));
  targets.forEach((item) => {
    if (item.url) URL.revokeObjectURL(item.url);
    removeAlbumItemFromDb(item.id);
    if (mediaState.previewItemId === item.id) {
      closeMediaPreview();
    }
  });
  mediaState.items = mediaState.items.filter((item) => !targetIdSet.has(item.id));
  mediaState.selectedIds.clear();
  renderAlbum();
  showToast(`已批次刪除 ${targets.length} 個檔案`, 'info');
}

function openAlbumModal() {
  renderAlbum();
  dom.albumModal.classList.remove('hidden');
}

function closeAlbumModal() {
  dom.albumModal.classList.add('hidden');
}

function openMediaPreview(id) {
  const item = mediaState.items.find((x) => x.id === id);
  if (!item) return;
  mediaState.previewItemId = id;
  dom.previewTitleText.textContent =
    item.type === 'photo'
      ? `照片預覽｜${formatTimestamp(item.createdAt)}`
      : `影片預覽（${formatDuration(item.durationSec)}）｜${formatTimestamp(item.createdAt)}`;

  dom.previewStage.innerHTML = '';
  if (item.type === 'photo') {
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = '相簿照片預覽';
    dom.previewStage.appendChild(img);

    dom.previewWmBar.classList.remove('hidden');
    dom.btnPreviewToggleFb.classList.toggle('active', item.showFb !== false);
    dom.btnPreviewToggleCopy.classList.toggle('active', item.showCopyright !== false);
  } else {
    const video = document.createElement('video');
    video.src = item.url;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    dom.previewStage.appendChild(video);

    dom.previewWmBar.classList.add('hidden');
  }
  dom.mediaPreviewModal.classList.remove('hidden');
}

function closeMediaPreview() {
  const activeVideo = dom.previewStage.querySelector('video');
  if (activeVideo) {
    activeVideo.pause();
    activeVideo.src = '';
  }
  dom.previewStage.innerHTML = '';
  dom.previewWmBar.classList.add('hidden');
  mediaState.previewItemId = null;
  dom.mediaPreviewModal.classList.add('hidden');
}

function renderAlbum() {
  const totalCount = mediaState.items.length;
  const visibleItems = getFilteredAlbumItems();

  dom.albumCountChip.textContent = `${totalCount} 個檔案`;
  dom.albumHeaderBadge.textContent = String(totalCount);
  dom.albumHeaderBadge.classList.toggle('hidden', totalCount === 0);
  dom.albumToolbar.classList.toggle('hidden', totalCount === 0);

  dom.albumFilterBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.albumFilter === mediaState.filter);
  });

  if (totalCount === 0) {
    dom.albumEmptyText.textContent =
      '尚未有拍照或錄影作品。點擊舞臺上的「拍照」或「錄影」後，檔案會先保存在這裡方便預覽與批次下載！';
    dom.albumEmpty.classList.remove('hidden');
    dom.albumGrid.classList.add('hidden');
    dom.albumGrid.innerHTML = '';
    updateAlbumBatchBar();
    return;
  }

  if (visibleItems.length === 0) {
    dom.albumEmptyText.textContent =
      mediaState.filter === 'photo' ? '目前篩選分類內沒有照片。' : '目前篩選分類內沒有影片。';
    dom.albumEmpty.classList.remove('hidden');
    dom.albumGrid.classList.add('hidden');
    dom.albumGrid.innerHTML = '';
    updateAlbumBatchBar();
    return;
  }

  dom.albumEmpty.classList.add('hidden');
  dom.albumGrid.classList.remove('hidden');

  const frag = document.createDocumentFragment();
  visibleItems.forEach((item) => {
    const isSelected = mediaState.selectedIds.has(item.id);
    const card = document.createElement('article');
    card.className = `album-card${isSelected ? ' selected' : ''}`;

    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'album-thumb';
    thumbBtn.title = '點擊放大檢視';
    thumbBtn.addEventListener('click', () => openMediaPreview(item.id));

    if (item.type === 'photo') {
      const img = document.createElement('img');
      img.src = item.url;
      img.alt = '遊戲拍照作品';
      img.loading = 'lazy';
      thumbBtn.appendChild(img);
    } else {
      const vid = document.createElement('video');
      vid.src = item.url;
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'metadata';
      thumbBtn.appendChild(vid);

      const playIcon = document.createElement('span');
      playIcon.className = 'album-play-badge';
      playIcon.innerHTML = '<i class="fa-solid fa-play"></i>';
      thumbBtn.appendChild(playIcon);
    }

    // 左上角批次勾選按鈕（不觸發放大預覽）
    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = `album-select-btn${isSelected ? ' checked' : ''}`;
    selectBtn.setAttribute('aria-pressed', String(isSelected));
    selectBtn.title = isSelected ? '取消勾選' : '勾選此項目';
    selectBtn.innerHTML = isSelected ? '<i class="fa-solid fa-check"></i>' : '';
    selectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAlbumSelection(item.id);
    });
    thumbBtn.appendChild(selectBtn);

    const typeTag = document.createElement('span');
    typeTag.className = `album-type-tag ${item.type}`;
    typeTag.innerHTML =
      item.type === 'photo'
        ? '<i class="fa-solid fa-camera"></i> 照片'
        : `<i class="fa-solid fa-video"></i> ${formatDuration(item.durationSec)}`;
    thumbBtn.appendChild(typeTag);

    const meta = document.createElement('div');
    meta.className = 'album-meta';
    const shortMode = item.mode.includes('體感') ? '體感' : '鍵盤';
    meta.innerHTML = `
      <span class="album-meta-left">
        <span class="album-time">${formatTimestamp(item.createdAt)}</span>
        <span class="album-mode-pill">${shortMode}</span>
      </span>
      <span class="album-size">${formatBytes(item.blob.size)}</span>
    `;

    // 照片卡片提供單張浮水印開關（可單張決定，也可以透過上方批次設定）
    let singleWmRow = null;
    if (item.type === 'photo') {
      singleWmRow = document.createElement('div');
      singleWmRow.className = 'single-wm-row';

      const btnFb = document.createElement('button');
      btnFb.type = 'button';
      btnFb.className = `single-wm-btn${item.showFb !== false ? ' active' : ''}`;
      btnFb.title = '單張切換 快樂鯉魚秋老虎';
      btnFb.innerHTML = '<i class="fa-brands fa-facebook fb-mini-icon"></i><span>快樂鯉魚秋老虎</span>';
      btnFb.addEventListener('click', () => toggleSinglePhotoWatermark(item.id, 'showFb'));

      const btnCopy = document.createElement('button');
      btnCopy.type = 'button';
      btnCopy.className = `single-wm-btn${item.showCopyright !== false ? ' active' : ''}`;
      btnCopy.title = '單張切換 Copyright © Liyuchiutiger Gongminshen';
      btnCopy.innerHTML = '<span>Copyright © Liyuchiutiger Gongminshen</span>';
      btnCopy.addEventListener('click', () => toggleSinglePhotoWatermark(item.id, 'showCopyright'));

      singleWmRow.append(btnFb, btnCopy);
    }

    const actions = document.createElement('div');
    actions.className = 'album-card-actions';

    const btnView = document.createElement('button');
    btnView.type = 'button';
    btnView.className = 'album-mini-btn';
    btnView.title = '檢視';
    btnView.innerHTML = '<i class="fa-solid fa-expand"></i><span>檢視</span>';
    btnView.addEventListener('click', () => openMediaPreview(item.id));

    const btnSave = document.createElement('button');
    btnSave.type = 'button';
    btnSave.className = 'album-mini-btn primary';
    btnSave.title = '下載';
    btnSave.innerHTML = '<i class="fa-solid fa-download"></i><span>下載</span>';
    btnSave.addEventListener('click', () => downloadAlbumItem(item));

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'album-mini-btn danger';
    btnDel.title = '刪除';
    btnDel.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
    btnDel.addEventListener('click', () => deleteAlbumItem(item.id));

    actions.append(btnView, btnSave, btnDel);
    if (singleWmRow) {
      card.append(thumbBtn, meta, singleWmRow, actions);
    } else {
      card.append(thumbBtn, meta, actions);
    }
    frag.appendChild(card);
  });

  dom.albumGrid.innerHTML = '';
  dom.albumGrid.appendChild(frag);
  updateAlbumBatchBar();
}

async function initAlbum() {
  mediaState.db = await openAlbumDb();
  if (!mediaState.db) {
    renderAlbum();
    return;
  }
  try {
    const records = await new Promise((resolve) => {
      const tx = mediaState.db.transaction(ALBUM_STORE_NAME, 'readonly');
      const req = tx.objectStore(ALBUM_STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
    records.sort((a, b) => b.createdAt - a.createdAt);
    mediaState.items = records.map((r) => ({
      ...r,
      url: URL.createObjectURL(r.blob),
    }));
  } catch {
    mediaState.items = [];
  }
  renderAlbum();
}

async function capturePhoto() {
  sound.ensure();
  sound.playShutter();

  // 快門閃光動畫
  dom.shutterFlash.classList.remove('active');
  void dom.shutterFlash.offsetWidth;
  dom.shutterFlash.classList.add('active');

  const showFb = true;
  const showCopyright = true;

  // 先擷取純淨無浮水印底圖，以便日後在相簿單張或批次切換浮水印
  const cleanCanvas = renderCompositeFrame(mediaState.isRecording, {
    showFb: false,
    showCopyright: false,
  });
  const cleanBlob = await new Promise((resolve) => {
    cleanCanvas.toBlob((b) => resolve(b), 'image/png', 0.95);
  });
  if (!cleanBlob) {
    showToast('拍照失敗，請再試一次', 'warn');
    return;
  }

  const finalBlob = await composePhotoWithWatermark(cleanBlob, showFb, showCopyright);
  addAlbumItem({
    type: 'photo',
    blob: finalBlob,
    cleanBlob,
    showFb,
    showCopyright,
    mimeType: 'image/png',
    ext: 'png',
  });
  showToast('已拍照並放入精彩相簿區！', 'success');
}

function pickSupportedVideoMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function updateRecordUi(active) {
  dom.btnToggleRecord.classList.toggle('recording', active);
  dom.recordIcon.className = active ? 'fa-solid fa-stop' : 'fa-solid fa-video';
  if (!active) {
    dom.recordText.textContent = '錄影';
    return;
  }
  const elapsed = (Date.now() - mediaState.recordStartedAt) / 1000;
  dom.recordText.textContent = `停止 ${formatDuration(elapsed)}`;
}

function startRecording() {
  if (mediaState.isRecording) return;
  if (typeof MediaRecorder === 'undefined' || typeof captureCanvas.captureStream !== 'function') {
    showToast('目前瀏覽器不支援畫面錄影功能', 'warn');
    return;
  }

  sound.ensure();
  renderCompositeFrame(false);
  const canvasStream = captureCanvas.captureStream(30);
  const tracks = [...canvasStream.getVideoTracks()];
  const audioTracks = sound.streamDest?.stream?.getAudioTracks?.() || [];
  if (audioTracks.length > 0 && !sound.muted) {
    tracks.push(...audioTracks);
  }
  const combinedStream = new MediaStream(tracks);
  const mime = pickSupportedVideoMime();

  let recorder = null;
  try {
    recorder = mime ? new MediaRecorder(combinedStream, { mimeType: mime }) : new MediaRecorder(combinedStream);
  } catch {
    // 若合併音軌或編碼選項不支援，退回純畫面錄影
    try {
      recorder = new MediaRecorder(canvasStream);
    } catch (err) {
      console.warn('無法啟動錄影：', err);
      showToast('錄影啟動失敗，請更換瀏覽器或重試', 'warn');
      return;
    }
  }

  mediaState.chunks = [];
  mediaState.recorder = recorder;
  mediaState.isRecording = true;
  mediaState.recordStartedAt = Date.now();
  mediaState.recordMimeType = recorder.mimeType || mime || 'video/webm';

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      mediaState.chunks.push(e.data);
    }
  };

  recorder.onstop = () => {
    const durationSec = Math.max(1, (Date.now() - mediaState.recordStartedAt) / 1000);
    const actualMime = mediaState.recordMimeType || 'video/webm';
    const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(mediaState.chunks, { type: actualMime });

    mediaState.isRecording = false;
    mediaState.recorder = null;
    mediaState.chunks = [];
    clearInterval(mediaState.recordTimerId);
    mediaState.recordTimerId = null;
    updateRecordUi(false);

    if (blob.size > 0) {
      addAlbumItem({
        type: 'video',
        blob,
        showFb: true,
        showCopyright: true,
        mimeType: actualMime,
        ext,
        durationSec,
      });
      showToast(`錄影完成（${formatDuration(durationSec)}），已放入精彩相簿區！`, 'success');
    } else {
      showToast('錄影時間過短，未產生檔案', 'warn');
    }
  };

  recorder.start(250);
  updateRecordUi(true);
  mediaState.recordTimerId = setInterval(() => updateRecordUi(true), 400);
  showToast('開始錄影！再次點擊「停止」即可存入相簿區', 'info');
}

function stopRecording() {
  if (!mediaState.isRecording || !mediaState.recorder) return;
  try {
    if (mediaState.recorder.state !== 'inactive') {
      mediaState.recorder.stop();
    }
  } catch {
    mediaState.isRecording = false;
    clearInterval(mediaState.recordTimerId);
    updateRecordUi(false);
  }
}

function toggleRecording() {
  if (mediaState.isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
}

// ---------- 事件綁定 ----------
dom.diffBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    dom.diffBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.difficulty = btn.dataset.diff;
    userSettings.difficulty = state.difficulty;
    saveSettings(userSettings);
    state.best = state.bestByDiff[state.difficulty] || 0;
    updateHud();
  });
});

// 拍照與錄影按鈕
dom.btnCapturePhoto.addEventListener('click', capturePhoto);
dom.btnToggleRecord.addEventListener('click', toggleRecording);

// 相簿懸浮視窗、篩選與批次操作
dom.btnAlbumJump.addEventListener('click', openAlbumModal);
dom.btnCloseAlbum.addEventListener('click', closeAlbumModal);
dom.albumModal.addEventListener('click', (e) => {
  if (e.target === dom.albumModal) closeAlbumModal();
});
dom.albumFilterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    mediaState.filter = btn.dataset.albumFilter || 'all';
    renderAlbum();
  });
});
dom.btnSelectAllAlbum.addEventListener('click', toggleSelectAllVisibleAlbum);
dom.btnBatchDownload.addEventListener('click', batchDownloadSelected);
dom.btnBatchDelete.addEventListener('click', batchDeleteSelected);
dom.btnClearAlbum.addEventListener('click', clearAllAlbumItems);
dom.btnBatchShowCopy.addEventListener('click', () => batchSetPhotoWatermark('showCopyright', true));
dom.btnBatchHideCopy.addEventListener('click', () => batchSetPhotoWatermark('showCopyright', false));
dom.btnBatchShowFb.addEventListener('click', () => batchSetPhotoWatermark('showFb', true));
dom.btnBatchHideFb.addEventListener('click', () => batchSetPhotoWatermark('showFb', false));

// 相簿燈箱控制
dom.btnClosePreview.addEventListener('click', closeMediaPreview);
dom.mediaPreviewModal.addEventListener('click', (e) => {
  if (e.target === dom.mediaPreviewModal) closeMediaPreview();
});
dom.btnDownloadPreview.addEventListener('click', () => {
  const item = mediaState.items.find((x) => x.id === mediaState.previewItemId);
  downloadAlbumItem(item);
});
dom.btnDeletePreview.addEventListener('click', () => {
  if (mediaState.previewItemId) {
    deleteAlbumItem(mediaState.previewItemId);
  }
});
dom.btnPreviewToggleFb.addEventListener('click', () => {
  if (mediaState.previewItemId) {
    toggleSinglePhotoWatermark(mediaState.previewItemId, 'showFb');
  }
});
dom.btnPreviewToggleCopy.addEventListener('click', () => {
  if (mediaState.previewItemId) {
    toggleSinglePhotoWatermark(mediaState.previewItemId, 'showCopyright');
  }
});

// 設定面板開關與分開控制
dom.btnSettingsToggle.addEventListener('click', () => dom.settingsModal.classList.remove('hidden'));
dom.btnCloseSettings.addEventListener('click', () => dom.settingsModal.classList.add('hidden'));
dom.settingsModal.addEventListener('click', (e) => {
  if (e.target === dom.settingsModal) dom.settingsModal.classList.add('hidden');
});

dom.optShowPhotoBtn.addEventListener('change', (e) => updateSetting('showPhotoBtn', e.target.checked));
dom.optShowRecordBtn.addEventListener('change', (e) => updateSetting('showRecordBtn', e.target.checked));
dom.btnResetAllSettings.addEventListener('click', resetAllSettings);

dom.btnTogglePad.addEventListener('click', () => {
  const isCurrentlyCollapsed = dom.posePad.classList.contains('hidden');
  setPadCollapsed(!isCurrentlyCollapsed);
});

dom.btnFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await dom.stageFrame.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (err) {
    console.warn('無法切換全螢幕模式：', err);
  }
});

document.addEventListener('fullscreenchange', () => {
  const isFs = Boolean(document.fullscreenElement);
  dom.fullscreenIcon.className = isFs ? 'fa-solid fa-compress' : 'fa-solid fa-expand';
  setTimeout(resizeCanvas, 60);
});

// 切換分頁或最小化視窗時自動暫停，避免回來直接撞牆扣血
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'playing') {
    togglePause();
  }
});

dom.btnStartCamera.addEventListener('click', () => startGame('camera'));
dom.btnStartKeyboard.addEventListener('click', () => startGame('keyboard'));
dom.btnPause.addEventListener('click', togglePause);
dom.btnResume.addEventListener('click', togglePause);
dom.btnRestartFromPause.addEventListener('click', () => startGame(state.mode));
dom.btnQuitFromPause.addEventListener('click', returnToMenu);
dom.btnQuit.addEventListener('click', returnToMenu);
dom.btnPlayAgain.addEventListener('click', () => startGame(state.mode));
dom.btnBackMenu.addEventListener('click', returnToMenu);

dom.btnCalibrate.addEventListener('click', () => {
  if (state.latestLandmarks) {
    calibrateBaseline(state.latestLandmarks);
  }
});

dom.btnModeToggle.addEventListener('click', async () => {
  if (state.mode === 'camera') {
    stopCamera();
    state.mode = 'keyboard';
    dom.modeLabel.textContent = '鍵盤／觸控';
    setCamStatus('fa-solid fa-keyboard', '鍵盤／觸控模式');
  } else {
    const ok = await initCameraAndPose();
    if (!ok) {
      state.mode = 'keyboard';
      dom.modeLabel.textContent = '鍵盤／觸控';
    }
  }
});

dom.btnSoundToggle.addEventListener('click', () => {
  const muted = sound.toggleMute();
  userSettings.muted = muted;
  saveSettings(userSettings);
  dom.soundIcon.className = muted ? 'fa-solid fa-volume-xmark' : 'fa-solid fa-volume-high';
});

dom.btnHelpToggle.addEventListener('click', () => dom.helpModal.classList.remove('hidden'));
dom.btnCloseHelp.addEventListener('click', () => dom.helpModal.classList.add('hidden'));
dom.helpModal.addEventListener('click', (e) => {
  if (e.target === dom.helpModal) dom.helpModal.classList.add('hidden');
});

// 觸控／滑鼠姿勢按鈕
function setManualPose(poseId, durationMs = 0) {
  state.manualPose = poseId;
  state.activePose = poseId;
  if (durationMs > 0) {
    state.manualPoseHoldUntil = performance.now() + durationMs;
  }
  dom.padBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.pose === poseId);
  });
}

dom.padBtns.forEach((btn) => {
  const poseId = btn.dataset.pose;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    setManualPose(poseId);
  });
  btn.addEventListener('click', () => {
    setManualPose(poseId);
  });
});

// 鍵盤操作映射
const KEY_MAP = {
  ArrowLeft: 'LEFT',
  KeyA: 'LEFT',
  ArrowRight: 'RIGHT',
  KeyD: 'RIGHT',
  ArrowDown: 'DUCK',
  KeyS: 'DUCK',
  ArrowUp: 'HANDS_UP',
  KeyW: 'HANDS_UP',
  KeyT: 'T_POSE',
  Space: 'T_POSE',
  KeyQ: 'LEFT_UP',
  KeyE: 'RIGHT_UP',
};

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && (state.phase === 'playing' || state.phase === 'paused')) {
    togglePause();
    return;
  }
  if (e.code === 'Escape') {
    if (!dom.mediaPreviewModal.classList.contains('hidden')) {
      closeMediaPreview();
    } else if (!dom.albumModal.classList.contains('hidden')) {
      closeAlbumModal();
    } else if (!dom.settingsModal.classList.contains('hidden')) {
      dom.settingsModal.classList.add('hidden');
    } else if (!dom.helpModal.classList.contains('hidden')) {
      dom.helpModal.classList.add('hidden');
    } else if (state.phase === 'playing' || state.phase === 'paused') {
      togglePause();
    }
    return;
  }
  const poseId = KEY_MAP[e.code];
  if (poseId) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) {
      e.preventDefault();
    }
    setManualPose(poseId);
  }
});

// ---------- 左下角吉祥物自由拖曳功能 ----------
(function initDraggableMascot() {
  const el = dom.mascot;
  if (!el) return;

  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;
  let hasMoved = false;
  let xRatio = 0;
  let yRatio = 1;

  function clampPosition(left, top) {
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - rect.width);
    const maxTop = Math.max(0, window.innerHeight - rect.height);
    return {
      left: Math.min(Math.max(0, left), maxLeft),
      top: Math.min(Math.max(0, top), maxTop),
      maxLeft,
      maxTop,
    };
  }

  el.addEventListener('pointerdown', (e) => {
    dragging = true;
    hasMoved = true;
    const rect = el.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    el.style.left = `${rect.left}px`;
    el.style.top = `${rect.top}px`;
    el.classList.add('dragging');
    el.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const pos = clampPosition(e.clientX - offsetX, e.clientY - offsetY);
    el.style.left = `${pos.left}px`;
    el.style.top = `${pos.top}px`;
    xRatio = pos.maxLeft > 0 ? pos.left / pos.maxLeft : 0;
    yRatio = pos.maxTop > 0 ? pos.top / pos.maxTop : 1;
  });

  function stopDrag() {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('dragging');
  }

  window.addEventListener('pointerup', stopDrag);
  window.addEventListener('pointercancel', stopDrag);

  window.__resetMascotPos = () => {
    hasMoved = false;
    dragging = false;
    el.classList.remove('dragging');
    el.style.left = '';
    el.style.top = '';
    el.style.right = '';
    el.style.bottom = '';
  };

  window.addEventListener('resize', () => {
    if (!hasMoved) return;
    // 手機窄螢幕時回到左下角安全位置，避免遮擋中間內容
    if (window.innerWidth <= 720) {
      hasMoved = false;
      el.style.left = '';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
      return;
    }
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - rect.width);
    const maxTop = Math.max(0, window.innerHeight - rect.height);
    const pos = clampPosition(xRatio * maxLeft, yRatio * maxTop);
    el.style.left = `${pos.left}px`;
    el.style.top = `${pos.top}px`;
  });
})();

// 套用初始設定與載入相簿區，並啟動主繪圖迴圈
applySettingsToUi();
initAlbum();
requestAnimationFrame(gameLoop);
