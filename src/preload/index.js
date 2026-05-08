console.log('[preload] loaded!');   // ← 이 줄 추가

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shuffle', {
  // 모드
  setMode: (mode) => ipcRenderer.invoke('set-mode', mode),
  getMode: () => ipcRenderer.invoke('get-mode'),
  onModeChanged: (cb) => {
    const listener = (_evt, mode) => cb(mode);
    ipcRenderer.on('mode-changed', listener);
    return () => ipcRenderer.removeListener('mode-changed', listener);
  },

  // 좌측 넷플릭스 뷰 컨트롤
  netflixGo: (where) => ipcRenderer.invoke('netflix-go', where),
  netflixReload: () => ipcRenderer.invoke('netflix-reload'),

  // 추출
  extractNetflix: () => ipcRenderer.invoke('netflix-extract'),

  // 외부 링크 (4단계용 — 미리 노출만 해둠)
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
});

