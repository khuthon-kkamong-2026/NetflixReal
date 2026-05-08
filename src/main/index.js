const {
  app,
  BrowserWindow,
  BrowserView,
  ipcMain,
  session,
  shell,
} = require('electron');
const path = require('path');
const {
  SCROLL_SCRIPT,
  EXTRACT_SCRIPT,
  CURRENT_URL_SCRIPT,
} = require('../engine/netflixExtractor');

// ──────────────────────────────────────────────────────────────
// 상수
// ──────────────────────────────────────────────────────────────
const NETFLIX_PARTITION = 'persist:netflix';
const NETFLIX_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const CONTROL_BAR_HEIGHT = 56;

// ──────────────────────────────────────────────────────────────
// 전역 상태
// ──────────────────────────────────────────────────────────────
let mainWindow = null;
let netflixView = null;     // 사용자가 보는 원본 넷플릭스 뷰 (무수정)
let extractorView = null;   // 백그라운드 추출 전용 (화면 밖)
let currentMode = 'netflix'; // 'netflix' | 'shuffle'

// ──────────────────────────────────────────────────────────────
// 윈도우 + 좌측 넷플릭스 뷰 생성
// ──────────────────────────────────────────────────────────────
function createMainWindow() {
  const preloadPath = path.join(__dirname, '..', 'preload', 'index.js');
  console.log('[main] __dirname:', __dirname);
  console.log('[main] preload path:', preloadPath);
  console.log('[main] preload exists:', require('fs').existsSync(preloadPath));

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    title: 'Netflix Shuffle',
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  netflixView = createNetflixView();
  // 처음에는 셔플 모드로 시작 (사용자가 컨트롤 바에서 토글)
  // 넷플릭스 뷰는 미리 로드해서 토글 시 즉시 표시되게
  netflixView.webContents.loadURL('https://www.netflix.com/login');

  // 기본은 셔플 모드 (BrowserView 미부착, renderer가 풀화면 차지)
  setMode('shuffle');

  mainWindow.on('resize', () => {
    if (currentMode === 'netflix') layoutNetflixView();
  });
  mainWindow.on('closed', () => {
    netflixView = null;
    extractorView = null;
    mainWindow = null;
  });
}

function createNetflixView() {
  const v = new BrowserView({
    webPreferences: {
      session: session.fromPartition(NETFLIX_PARTITION),
      contextIsolation: true,
      nodeIntegration: false,
      // 좌측 사용자 뷰에는 어떤 preload도 주입하지 않는다 (인젝션 금지 원칙)
    },
  });
  v.webContents.setUserAgent(NETFLIX_UA);

  // 새 창 요청은 시스템 브라우저로 (앱 안에 새 창 안 만듦)
  v.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const u = new URL(url);
      if (u.hostname.endsWith('netflix.com')) {
        shell.openExternal(url);
      }
    } catch {}
    return { action: 'deny' };
  });

  return v;
}

function getExtractorView() {
  if (extractorView && !extractorView.webContents.isDestroyed()) {
    return extractorView;
  }
  // 같은 세션 파티션을 공유 → 사용자 뷰의 로그인 상태가 그대로 적용됨
  extractorView = new BrowserView({
    webPreferences: {
      session: session.fromPartition(NETFLIX_PARTITION),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  extractorView.webContents.setUserAgent(NETFLIX_UA);
  return extractorView;
}

// ──────────────────────────────────────────────────────────────
// 모드 토글: 넷플릭스 뷰 attach/detach
// ──────────────────────────────────────────────────────────────
function setMode(mode) {
  if (!mainWindow || !netflixView) return;
  currentMode = mode;

  if (mode === 'netflix') {
    mainWindow.addBrowserView(netflixView);
    layoutNetflixView();
  } else {
    // shuffle 모드: 넷플릭스 뷰를 떼서 renderer가 풀화면 차지
    mainWindow.removeBrowserView(netflixView);
  }

  // renderer에 모드 변경 알림 (UI 동기화용)
  mainWindow.webContents.send('mode-changed', mode);
}

function layoutNetflixView() {
  if (!mainWindow || !netflixView) return;
  const [w, h] = mainWindow.getContentSize();
  netflixView.setBounds({
    x: 0,
    y: CONTROL_BAR_HEIGHT,
    width: w,
    height: h - CONTROL_BAR_HEIGHT,
  });
  netflixView.setAutoResize({ width: false, height: false });
}

// ──────────────────────────────────────────────────────────────
// IPC: 모드 전환
// ──────────────────────────────────────────────────────────────
ipcMain.handle('set-mode', (_evt, mode) => {
  if (mode !== 'netflix' && mode !== 'shuffle') return { ok: false };
  setMode(mode);
  return { ok: true, mode };
});

ipcMain.handle('get-mode', () => currentMode);

// ──────────────────────────────────────────────────────────────
// IPC: 좌측 뷰 컨트롤 (편의 버튼)
// ──────────────────────────────────────────────────────────────
ipcMain.handle('netflix-go', async (_evt, where) => {
  if (!netflixView) return { ok: false };
  const map = {
    login: 'https://www.netflix.com/login',
    browse: 'https://www.netflix.com/browse',
  };
  const url = map[where];
  if (!url) return { ok: false };
  await netflixView.webContents.loadURL(url);
  return { ok: true };
});

ipcMain.handle('netflix-reload', async () => {
  if (!netflixView) return { ok: false };
  netflixView.webContents.reload();
  return { ok: true };
});

// ──────────────────────────────────────────────────────────────
// IPC: 추출 (백그라운드 BrowserView 사용)
// ──────────────────────────────────────────────────────────────
ipcMain.handle('netflix-extract', async () => {
  if (!mainWindow) throw new Error('no main window');

  const view = getExtractorView();

  // 추출 뷰를 창에 부착하되 화면 밖에 둠 (렌더링 보장용).
  // attach 안 하면 일부 OS에서 lazy-load가 잘 트리거 안 됨.
  mainWindow.addBrowserView(view);
  view.setBounds({ x: -2000, y: 0, width: 1280, height: 800 });
  view.setAutoResize({ width: false, height: false });

  try {
    await view.webContents.loadURL('https://www.netflix.com/browse');

    // 로그인 안 된 상태면 /login으로 리다이렉트되어 있을 수 있음
    const url = await view.webContents.executeJavaScript(CURRENT_URL_SCRIPT);
    if (typeof url === 'string' && url.includes('/login')) {
      return {
        ok: false,
        reason: 'not-logged-in',
        message: '먼저 넷플릭스 모드에서 로그인해주세요.',
        titles: [],
      };
    }

    await view.webContents.executeJavaScript(SCROLL_SCRIPT);
    const titles = await view.webContents.executeJavaScript(EXTRACT_SCRIPT);

    if (!Array.isArray(titles) || titles.length === 0) {
      return {
        ok: false,
        reason: 'no-titles',
        message: '추출 결과가 없습니다. 넷플릭스 페이지 구조가 변경되었을 수 있어요.',
        titles: [],
      };
    }

    return { ok: true, titles };
  } catch (err) {
    return {
      ok: false,
      reason: 'error',
      message: String(err && err.message || err),
      titles: [],
    };
  } finally {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.removeBrowserView(view);
    }
  }
});

// ──────────────────────────────────────────────────────────────
// IPC: 외부 링크 (4단계에서 카드 클릭 시 사용)
// ──────────────────────────────────────────────────────────────
ipcMain.handle('open-external', async (_evt, url) => {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith('netflix.com')) {
      return { ok: false, error: 'non-netflix url blocked' };
    }
    await shell.openExternal(url);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// ──────────────────────────────────────────────────────────────
// 앱 생애주기
// ──────────────────────────────────────────────────────────────
app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});
