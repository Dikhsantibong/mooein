/**
 * Persistent Upload Queue for Mooeinsnap Photobooth
 * 
 * Stores upload jobs in a JSON file on disk so they survive app crashes/restarts.
 * Provides auto-retry with exponential backoff for failed uploads.
 * Cleans up temp files after successful uploads.
 */

import * as fs from 'fs';
import * as path from 'path';
import { app, BrowserWindow } from 'electron';
import axios from 'axios';
import FormData from 'form-data';

// --------------- Types ---------------

export type QueueItemStatus = 'pending' | 'uploading' | 'completed' | 'failed';

export interface QueueItem {
    id: string;                     // Unique queue item ID
    sessionId: string;              // Photo session ID (can be LOCAL-xxx)
    status: QueueItemStatus;
    createdAt: string;              // ISO timestamp
    updatedAt: string;              // ISO timestamp
    retryCount: number;
    maxRetries: number;
    lastError: string | null;
    // File paths (persistent on disk)
    sessionDir: string;             // Directory containing all session files
    frameFiles: { id: number; filePath: string; shape: string }[];
    finalImagePath: string | null;
    livePhotoPath: string | null;
    gifPhotoPath: string | null;
    // Upload result (set after success)
    downloadToken: string | null;
    remoteFinalImage: string | null;
}

export interface QueueStatus {
    total: number;
    pending: number;
    uploading: number;
    completed: number;
    failed: number;
    items: QueueItem[];
}

// --------------- Queue Manager ---------------

class UploadQueue {
    private queueFilePath: string;
    private queue: QueueItem[] = [];
    private workerInterval: ReturnType<typeof setInterval> | null = null;
    private isProcessing = false;
    private readonly WORKER_INTERVAL_MS = 15_000;  // Process queue every 15s
    private readonly MAX_RETRIES = 50;              // High retry count — survives prolonged outages
    private readonly SESSIONS_DIR: string;

    constructor() {
        this.queueFilePath = path.join(app.getPath('userData'), 'upload-queue.json');
        this.SESSIONS_DIR = path.join(app.getPath('userData'), 'mooeinsnap-sessions');
        this.loadQueue();
    }

    // --------------- Persistence ---------------

    private loadQueue(): void {
        try {
            if (fs.existsSync(this.queueFilePath)) {
                const raw = fs.readFileSync(this.queueFilePath, 'utf-8');
                this.queue = JSON.parse(raw);
                let resetCount = 0;
                // On app restart: reset ALL incomplete items (uploading + failed) back to pending.
                // This ensures yesterday's failed uploads automatically retry when the app starts today.
                this.queue.forEach(item => {
                    if (item.status === 'uploading' || item.status === 'failed') {
                        item.status = 'pending';
                        item.retryCount = 0;  // Fresh retry budget on restart
                        item.lastError = null;
                        item.updatedAt = new Date().toISOString();
                        resetCount++;
                    }
                });
                this.saveQueue();
                console.log(`[UploadQueue] Loaded ${this.queue.length} items from disk, reset ${resetCount} incomplete items to pending`);
            } else {
                console.log('[UploadQueue] No existing queue file, starting fresh');
            }
        } catch (err) {
            console.error('[UploadQueue] Failed to load queue file:', err);
            this.queue = [];
        }
    }

    private saveQueue(): void {
        try {
            fs.writeFileSync(this.queueFilePath, JSON.stringify(this.queue, null, 2), 'utf-8');
        } catch (err) {
            console.error('[UploadQueue] Failed to save queue file:', err);
        }
    }

    // --------------- Queue Operations ---------------

    /**
     * Add a new upload job to the queue.
     * Files should already be saved to disk before calling this.
     */
    enqueue(item: Omit<QueueItem, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'retryCount' | 'maxRetries' | 'lastError' | 'downloadToken' | 'remoteFinalImage'>): QueueItem {
        const now = new Date().toISOString();
        const queueItem: QueueItem = {
            ...item,
            id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
            status: 'pending',
            createdAt: now,
            updatedAt: now,
            retryCount: 0,
            maxRetries: this.MAX_RETRIES,
            lastError: null,
            downloadToken: null,
            remoteFinalImage: null,
        };

        this.queue.push(queueItem);
        this.saveQueue();
        console.log(`[UploadQueue] ✅ Enqueued session ${item.sessionId} (Queue ID: ${queueItem.id})`);
        return queueItem;
    }

    /**
     * Get current queue status and all items.
     */
    getStatus(): QueueStatus {
        return {
            total: this.queue.length,
            pending: this.queue.filter(i => i.status === 'pending').length,
            uploading: this.queue.filter(i => i.status === 'uploading').length,
            completed: this.queue.filter(i => i.status === 'completed').length,
            failed: this.queue.filter(i => i.status === 'failed').length,
            items: [...this.queue],
        };
    }

    /**
     * Find a queue item by session ID.
     */
    findBySessionId(sessionId: string): QueueItem | undefined {
        return this.queue.find(i => i.sessionId === sessionId);
    }

    /**
     * Manually retry a specific failed item.
     */
    retryItem(queueId: string): boolean {
        const item = this.queue.find(i => i.id === queueId);
        if (!item) return false;
        if (item.status !== 'failed') return false;

        item.status = 'pending';
        item.retryCount = 0;
        item.lastError = null;
        item.updatedAt = new Date().toISOString();
        this.saveQueue();
        console.log(`[UploadQueue] 🔄 Retry queued for ${queueId}`);
        return true;
    }

    /**
     * Retry ALL failed items.
     */
    retryAllFailed(): number {
        let count = 0;
        this.queue.forEach(item => {
            if (item.status === 'failed') {
                item.status = 'pending';
                item.retryCount = 0;
                item.lastError = null;
                item.updatedAt = new Date().toISOString();
                count++;
            }
        });
        this.saveQueue();
        console.log(`[UploadQueue] 🔄 Retried ${count} failed items`);
        return count;
    }

    /**
     * Clear completed items and delete their temp files.
     */
    clearCompleted(): number {
        const completed = this.queue.filter(i => i.status === 'completed');
        let cleaned = 0;

        completed.forEach(item => {
            this.cleanupTempFiles(item);
            cleaned++;
        });

        this.queue = this.queue.filter(i => i.status !== 'completed');
        this.saveQueue();
        console.log(`[UploadQueue] 🧹 Cleared ${cleaned} completed items`);
        return cleaned;
    }

    /**
     * Remove a specific item from the queue and clean its files.
     */
    removeItem(queueId: string): boolean {
        const item = this.queue.find(i => i.id === queueId);
        if (!item) return false;

        this.cleanupTempFiles(item);
        this.queue = this.queue.filter(i => i.id !== queueId);
        this.saveQueue();
        console.log(`[UploadQueue] 🗑️ Removed item ${queueId}`);
        return true;
    }

    // --------------- Temp File Cleanup ---------------

    private cleanupTempFiles(item: QueueItem): void {
        try {
            if (item.sessionDir && fs.existsSync(item.sessionDir)) {
                fs.rmSync(item.sessionDir, { recursive: true, force: true });
                console.log(`[UploadQueue] 🧹 Cleaned temp dir: ${item.sessionDir}`);
            }
        } catch (err) {
            console.error(`[UploadQueue] Failed to clean temp dir ${item.sessionDir}:`, err);
        }
    }

    // --------------- Orphan Recovery ---------------

    /**
     * Scan the sessions directory for folders that exist on disk but aren't tracked
     * in the queue. This handles the case where the app crashed between saving files
     * and calling enqueue().
     */
    recoverOrphanedSessions(): void {
        try {
            if (!fs.existsSync(this.SESSIONS_DIR)) return;

            const dirs = fs.readdirSync(this.SESSIONS_DIR, { withFileTypes: true })
                .filter(d => d.isDirectory())
                .map(d => d.name);

            let recovered = 0;
            for (const sessionId of dirs) {
                // Skip if already tracked in queue
                const existing = this.queue.find(i => i.sessionId === sessionId);
                if (existing) continue;

                const sessionDir = path.join(this.SESSIONS_DIR, sessionId);
                const finalImagePath = path.join(sessionDir, 'final_image.png');

                // Only recover if final_image.png exists (incomplete saves are skipped)
                if (!fs.existsSync(finalImagePath)) {
                    console.log(`[UploadQueue] Skipping orphan ${sessionId} — no final_image.png`);
                    continue;
                }

                // Discover frame files
                const frameFiles: { id: number; filePath: string; shape: string }[] = [];
                const files = fs.readdirSync(sessionDir);
                files.forEach(f => {
                    const match = f.match(/^frame_(\d+)\.png$/);
                    if (match) {
                        frameFiles.push({
                            id: parseInt(match[1]),
                            filePath: path.join(sessionDir, f),
                            shape: 'rect'
                        });
                    }
                });

                // Check for optional media
                const livePhotoPath = path.join(sessionDir, 'live_photo.mp4');
                const gifPhotoPath = path.join(sessionDir, 'gift.mp4');

                this.enqueue({
                    sessionId,
                    sessionDir,
                    frameFiles,
                    finalImagePath,
                    livePhotoPath: fs.existsSync(livePhotoPath) ? livePhotoPath : null,
                    gifPhotoPath: fs.existsSync(gifPhotoPath) ? gifPhotoPath : null,
                });

                recovered++;
                console.log(`[UploadQueue] 🔄 Recovered orphaned session: ${sessionId} (${frameFiles.length} frames)`);
            }

            if (recovered > 0) {
                console.log(`[UploadQueue] ✅ Recovered ${recovered} orphaned sessions from disk`);
            }
        } catch (err) {
            console.error('[UploadQueue] Failed to scan for orphaned sessions:', err);
        }
    }

    // --------------- Background Worker ---------------

    /**
     * Start the background worker that processes the queue.
     */
    startWorker(): void {
        if (this.workerInterval) return;

        console.log('[UploadQueue] 🚀 Starting background worker');

        // Recover orphaned sessions from disk (files saved but never enqueued due to crash)
        this.recoverOrphanedSessions();

        // Process immediately on start
        this.processQueue();

        // Then on interval
        this.workerInterval = setInterval(() => {
            this.processQueue();
        }, this.WORKER_INTERVAL_MS);
    }

    /**
     * Stop the background worker.
     */
    stopWorker(): void {
        if (this.workerInterval) {
            clearInterval(this.workerInterval);
            this.workerInterval = null;
            console.log('[UploadQueue] ⏹️ Worker stopped');
        }
    }

    /**
     * Calculate exponential backoff delay based on retry count.
     * Retry 1: 10s, Retry 2: 20s, Retry 3: 40s, ... capped at 5 minutes.
     */
    private getBackoffDelay(retryCount: number): number {
        const baseDelay = 10_000; // 10 seconds
        const maxDelay = 300_000; // 5 minutes
        return Math.min(baseDelay * Math.pow(2, retryCount), maxDelay);
    }

    /**
     * Process the next pending item in the queue.
     */
    private async processQueue(): Promise<void> {
        if (this.isProcessing) return;

        const pendingItem = this.queue.find(i => i.status === 'pending');
        if (!pendingItem) return;

        // Exponential backoff: skip if not enough time has passed since last failure
        if (pendingItem.retryCount > 0) {
            const lastUpdate = new Date(pendingItem.updatedAt).getTime();
            const backoffDelay = this.getBackoffDelay(pendingItem.retryCount - 1);
            const elapsed = Date.now() - lastUpdate;
            if (elapsed < backoffDelay) {
                // Not ready yet, skip this cycle
                return;
            }
        }

        this.isProcessing = true;
        console.log(`[UploadQueue] 📤 Processing item ${pendingItem.id} (Session: ${pendingItem.sessionId}, Retry: ${pendingItem.retryCount}/${pendingItem.maxRetries})`);

        try {
            await this.uploadItem(pendingItem);
        } catch (err: any) {
            console.error(`[UploadQueue] ❌ Upload failed for ${pendingItem.id}:`, err.message);
        }

        this.isProcessing = false;

        // Check if there are more pending items
        const morePending = this.queue.some(i => i.status === 'pending');
        if (morePending) {
            // Process next item after a short delay
            setTimeout(() => this.processQueue(), 2000);
        }
    }

    /**
     * Upload a single queue item to the server.
     */
    private async uploadItem(item: QueueItem): Promise<void> {
        // Mark as uploading
        item.status = 'uploading';
        item.updatedAt = new Date().toISOString();
        this.saveQueue();

        // Send progress to renderer
        this.sendProgress(item.sessionId, 0);

        try {
            // Validate files exist
            if (!item.finalImagePath || !fs.existsSync(item.finalImagePath)) {
                throw new Error(`Final image file missing: ${item.finalImagePath}`);
            }

            // Build FormData
            const formData = new FormData();

            // Append frames
            for (const frame of item.frameFiles) {
                if (frame.filePath && fs.existsSync(frame.filePath)) {
                    const fileBuffer = fs.readFileSync(frame.filePath);
                    formData.append(`frames[${frame.id}]`, fileBuffer, path.basename(frame.filePath));
                }
            }

            // Append final image
            const finalBuffer = fs.readFileSync(item.finalImagePath);
            formData.append('final_image', finalBuffer, path.basename(item.finalImagePath));

            // Append live photo
            if (item.livePhotoPath && fs.existsSync(item.livePhotoPath)) {
                const lpBuffer = fs.readFileSync(item.livePhotoPath);
                formData.append('live_photo', lpBuffer, path.basename(item.livePhotoPath));
            }

            // Append GIF
            if (item.gifPhotoPath && fs.existsSync(item.gifPhotoPath)) {
                const gifBuffer = fs.readFileSync(item.gifPhotoPath);
                formData.append('gift', gifBuffer, path.basename(item.gifPhotoPath));
            }

            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://mooeinsnap.com';
            const url = `${apiUrl}/api/sessions/${item.sessionId}/complete`;
            const token = process.env.TOKEN || '';

            console.log(`[UploadQueue] 🚀 POST ${url}`);

            const contentLength = formData.getLengthSync();

            const response = await axios.post(url, formData, {
                headers: {
                    ...formData.getHeaders(),
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'X-Machine-Token': token,
                    'Content-Length': contentLength
                },
                maxContentLength: Infinity,
                maxBodyLength: Infinity,
                timeout: 120_000,
                onUploadProgress: (progressEvent: any) => {
                    const total = progressEvent.total || contentLength;
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / total);
                    this.sendProgress(item.sessionId, Math.min(99, percentCompleted));
                }
            });

            // Success!
            const data = response.data;
            item.status = 'completed';
            item.downloadToken = data.download_token || data.data?.download_token || data.token || data.data?.token || null;
            item.remoteFinalImage = data.final_image || data.data?.final_image || null;
            item.updatedAt = new Date().toISOString();
            this.saveQueue();

            this.sendProgress(item.sessionId, 100);
            this.sendUploadComplete(item.sessionId, item.downloadToken, item.remoteFinalImage);

            console.log(`[UploadQueue] ✅ Upload SUCCESS for session ${item.sessionId} (Token: ${item.downloadToken})`);

            // Auto-cleanup temp files after successful upload
            this.cleanupTempFiles(item);

        } catch (err: any) {
            item.retryCount += 1;
            item.lastError = err.message || 'Unknown error';
            item.updatedAt = new Date().toISOString();

            if (item.retryCount >= item.maxRetries) {
                item.status = 'failed';
                console.error(`[UploadQueue] ❌ PERMANENTLY FAILED after ${item.retryCount} retries: ${item.sessionId}`);
            } else {
                item.status = 'pending';
                console.warn(`[UploadQueue] ⚠️ Will retry (${item.retryCount}/${item.maxRetries}): ${item.sessionId}`);
            }

            this.saveQueue();
            this.sendProgress(item.sessionId, -1); // -1 signals error
        }
    }

    // --------------- IPC Communication ---------------

    /**
     * Send upload progress to the renderer process via per-session channel.
     */
    private sendProgress(sessionId: string, progress: number): void {
        try {
            const windows = BrowserWindow.getAllWindows();
            windows.forEach(win => {
                if (!win.isDestroyed()) {
                    // Per-session progress channel
                    win.webContents.send(`session:upload-progress:${sessionId}`, progress);
                    // Legacy global channel (for backward compatibility)
                    win.webContents.send('session:upload-progress', progress);
                }
            });
        } catch (err) {
            // Window may be destroyed, ignore
        }
    }

    /**
     * Notify renderer that upload completed for a session.
     */
    private sendUploadComplete(sessionId: string, downloadToken: string | null, remoteFinalImage: string | null): void {
        try {
            const windows = BrowserWindow.getAllWindows();
            windows.forEach(win => {
                if (!win.isDestroyed()) {
                    win.webContents.send(`session:upload-complete:${sessionId}`, {
                        downloadToken,
                        remoteFinalImage
                    });
                }
            });
        } catch (err) {
            // Window may be destroyed, ignore
        }
    }

    /**
     * Wait for a specific session's upload to complete (used by setPrintQuantity).
     * Returns when the session is no longer in pending/uploading state, or after timeout.
     */
    async waitForSession(sessionId: string, timeoutMs: number = 120_000): Promise<boolean> {
        const startTime = Date.now();
        while (Date.now() - startTime < timeoutMs) {
            const item = this.findBySessionId(sessionId);
            if (!item) return true; // Not in queue (already completed or never queued)
            if (item.status === 'completed') return true;
            if (item.status === 'failed') return false;
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        return false; // Timeout
    }
}

// --------------- Singleton Export ---------------

let instance: UploadQueue | null = null;

export function getUploadQueue(): UploadQueue {
    if (!instance) {
        instance = new UploadQueue();
    }
    return instance;
}
