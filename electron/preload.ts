import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
    startCamera: () => ipcRenderer.invoke('camera:start'),
    stopCamera: () => ipcRenderer.invoke('camera:stop'),
    capturePhoto: () => ipcRenderer.invoke('camera:capture'),
    getSystemInfo: () => ipcRenderer.invoke('system:info'),

    // Payment API
    createTransaction: (amount: number, method: string) => ipcRenderer.invoke('payment:create', { amount, method }),
    checkPaymentStatus: (id: string) => ipcRenderer.invoke('payment:check', id),

    // Session API
    completeSession: (sessionId: string, frames: { id: number, base64: string, video?: string | null }[], finalImage: string, livePhoto?: string | null, gifPhoto?: string | null) =>
        ipcRenderer.invoke('session:complete', { sessionId, frames, finalImage, livePhoto, gifPhoto }),
    setPrintQuantity: (sessionId: string, quantity: number, orderId?: string | null) => ipcRenderer.invoke('session:set-print-quantity', { sessionId, quantity, orderId }),

    // Image & Print
    processImage: (photos: string[], options: any) => ipcRenderer.invoke('image:process', { photos, options }),
    processLivePhoto: (photos: string[], options: any) => ipcRenderer.invoke('image:process-live', { photos, options }),
    processCompositeGif: (bursts: Record<number, string[]>, template: any, stickers: any, options?: any) => ipcRenderer.invoke('image:process-composite-gif', { bursts, template, stickers, options }),
    processSlideshow: (photos: string[]) => ipcRenderer.invoke('image:process-slideshow', { photos }),
    processEditedPhotos: (editedPhotos: string[], options: any) => ipcRenderer.invoke('image:process-edited', { editedPhotos, options }),
    fetchSticker: (url: string) => ipcRenderer.invoke('sticker:fetch', url),
    printImage: (base64: string) => ipcRenderer.invoke('printer:print', base64),

    // App Control
    restartApp: () => ipcRenderer.invoke('app:restart'),
    quitApp: () => ipcRenderer.invoke('app:quit'),
    getEnv: () => ipcRenderer.invoke('env:get'),
    setEnv: (machineId: string, token: string, apiUrl?: string) => ipcRenderer.invoke('env:set', { machineId, token, apiUrl }),

    // Upload Queue Management
    getUploadQueueStatus: () => ipcRenderer.invoke('queue:status'),
    retryUpload: (queueId: string) => ipcRenderer.invoke('queue:retry', queueId),
    retryAllFailed: () => ipcRenderer.invoke('queue:retry-all'),
    clearCompletedUploads: () => ipcRenderer.invoke('queue:clear'),
    removeUpload: (queueId: string) => ipcRenderer.invoke('queue:remove', queueId),

    on: (channel: string, callback: (event: any, ...args: any[]) => void) =>
        ipcRenderer.on(channel, callback),
    off: (channel: string, callback: (...args: any[]) => void) =>
        ipcRenderer.removeListener(channel, callback)
});
