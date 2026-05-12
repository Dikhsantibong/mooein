export { };

// Queue types
export interface UploadQueueItem {
    id: string;
    sessionId: string;
    status: 'pending' | 'uploading' | 'completed' | 'failed';
    createdAt: string;
    updatedAt: string;
    retryCount: number;
    maxRetries: number;
    lastError: string | null;
    downloadToken: string | null;
    remoteFinalImage: string | null;
}

export interface UploadQueueStatus {
    total: number;
    pending: number;
    uploading: number;
    completed: number;
    failed: number;
    items: UploadQueueItem[];
}

declare global {
    interface Window {
        electronAPI: {
            startCamera: () => Promise<boolean>;
            stopCamera: () => Promise<boolean>;
            capturePhoto: () => Promise<string>;
            getSystemInfo: () => Promise<any>;
            createTransaction: (amount: number, method: string) => Promise<{ transactionId: string; orderId?: string; paymentData: any; error?: boolean; message?: string }>;
            checkPaymentStatus: (id: string) => Promise<'PENDING' | 'SUCCESS' | 'FAILED'>;
            completeSession: (sessionId: string, frames: { id: number, base64: string, video?: string | null }[], finalImage: string, livePhoto?: string | null, gifPhoto?: string | null) => Promise<any>;
            setPrintQuantity: (sessionId: string, quantity: number, orderId?: string | null) => Promise<boolean>; // Updated method
            processImage: (photos: string[], options: any) => Promise<string>;
            processLivePhoto: (photos: string[], options: any) => Promise<string>;
            processCompositeGif: (bursts: Record<number, string[]>, template: any, stickers?: any[], options?: any) => Promise<string>;
            processSlideshow: (photos: string[]) => Promise<string>;
            processEditedPhotos: (editedPhotos: string[], options: any) => Promise<string>;
            fetchSticker: (url: string) => Promise<string | null>;
            printImage: (base64: string) => Promise<boolean>;
            restartApp: () => Promise<void>;
            quitApp: () => Promise<void>;
            getEnv: () => Promise<{ machineId: string, token: string, apiUrl?: string }>;
            setEnv: (machineId: string, token: string, apiUrl?: string) => Promise<{ success: boolean, error?: string }>;
            // Upload Queue Management
            getUploadQueueStatus: () => Promise<UploadQueueStatus>;
            retryUpload: (queueId: string) => Promise<boolean>;
            retryAllFailed: () => Promise<number>;
            clearCompletedUploads: () => Promise<number>;
            removeUpload: (queueId: string) => Promise<boolean>;
            on: (channel: string, callback: (event: any, ...args: any[]) => void) => void;
            off: (channel: string, callback: (...args: any[]) => void) => void;
        };
    }
}
