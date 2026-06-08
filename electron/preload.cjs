const { contextBridge, ipcRenderer } = require('electron')

function subscribe(channel, callback) {
  const listener = (_event, payload) => {
    callback(payload)
  }

  ipcRenderer.on(channel, listener)

  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

contextBridge.exposeInMainWorld('videoTransform', {
  versions: {
    app: 'Electron',
    chrome: process.versions.chrome,
    electron: process.versions.electron,
    node: process.versions.node,
  },
  getSystemStatus: () => ipcRenderer.invoke('video-transform:get-system-status'),
  getLicenseStatus: (payload) => ipcRenderer.invoke('video-transform:get-license-status', payload),
  activateLicense: (payload) => ipcRenderer.invoke('video-transform:activate-license', payload),
  clearLicense: () => ipcRenderer.invoke('video-transform:clear-license'),
  pickMediaFiles: (payload) => ipcRenderer.invoke('video-transform:pick-media-files', payload),
  chooseOutputPath: (payload) => ipcRenderer.invoke('video-transform:choose-output-path', payload),
  getMediaInfo: (payload) => ipcRenderer.invoke('video-transform:get-media-info', payload),
  startJob: (payload) => ipcRenderer.invoke('video-transform:start-job', payload),
  cancelJob: () => ipcRenderer.invoke('video-transform:cancel-job'),
  onTaskProgress: (callback) => subscribe('video-transform:task-progress', callback),
  onTaskLog: (callback) => subscribe('video-transform:task-log', callback),
  onTaskStatus: (callback) => subscribe('video-transform:task-status', callback),
})
