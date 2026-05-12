import { app, BrowserWindow, ipcMain, protocol, net } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv'; // Load dotenv
import { getUploadQueue } from './upload-queue';

const isDev = !app.isPackaged;

// Utility for file/terminal logging
function logToFile(message: string, isError: boolean = false) {
    const timestamp = new Date().toLocaleString();
    const prefix = `[${timestamp}] ${isError ? '❌ ERROR' : 'ℹ️ INFO'}: `;
    const logLine = prefix + message + '\n';

    console.log(message); // Still log to terminal

    try {
        const logPath = path.join(app.getPath('userData'), 'photobooth-debug.log');
        fs.appendFileSync(logPath, logLine);
    } catch (e) {
        // Fallback if writing fails
    }
}

function getEnvPath() {
    if (isDev) {
        return path.join(process.cwd(), '.env');
    } else {
        return path.join(app.getPath('userData'), '.env');
    }
}

// Load env vars
const targetEnvPath = getEnvPath();
if (isDev) dotenv.config({ path: path.join(__dirname, '../../.env'), override: true }); // Legacy check for dev
dotenv.config({ path: targetEnvPath, override: true }); // Target env (where we save) takes precedence
logToFile(`[Electron] Loaded .env from: ${targetEnvPath}`);
logToFile(`[Electron] Logic starting. Env Mode: ${isDev ? 'DEV' : 'PROD'}`);
logToFile(`[Electron] Machine ID: ${process.env.MACHINE_ID}`);

import { cameraService } from '../services/camera.service';
import { paymentService } from '../services/payment.service';
import { imageService } from '../services/image.service';
import { printerService } from '../services/printer.service';
import axios from 'axios';
import FormData from 'form-data';

// Upload queue instance (initialized after app ready)
let uploadQueue: ReturnType<typeof getUploadQueue>;

// isDev already declared at top

// Register custom protocol for production
if (!isDev) {
    protocol.registerSchemesAsPrivileged([
        { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }
    ]);
}

let mainWindow: BrowserWindow | null = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 800,
        height: 600,
        kiosk: !isDev, // Kiosk mode in production
        fullscreen: !isDev,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    if (isDev) {
        mainWindow?.loadURL('http://localhost:3000');
        // mainWindow?.webContents.openDevTools();
    } else {
        // In production, we use our custom protocol
        console.log(`[Electron] Production mode detected`);
        mainWindow?.loadURL('app://./index.html');

        // DevTools is disabled in production to provide a clean kiosk experience
        // mainWindow?.webContents.openDevTools();
    }
}

app.whenReady().then(() => {
    // Set up custom protocol handler in production
    if (!isDev) {
        protocol.handle('app', (request) => {
            try {
                const parsedUrl = new URL(request.url);
                // Strip leading slashes to make it relative to the 'out' directory
                let urlPath = parsedUrl.pathname.replace(/^\/+/, '');

                // Handle root or relative current dir requests
                if (!urlPath || urlPath === '.' || urlPath === './') {
                    urlPath = 'index.html';
                }

                // In production, app.getAppPath() points to the root of the packaged app (containing out/)
                // In dev build:electron, it's the project root.
                // main.js is at dist/electron/electron/main.js
                const appRoot = path.join(__dirname, '..', '..', '..');
                const filePath = path.join(appRoot, 'out', urlPath);

                console.log(`[Electron] Loading: ${filePath} (from ${request.url})`);

                // net.fetch requires file:// protocol for local files
                // On Windows, we need to ensure the path is correctly formatted
                const fileUri = 'file://' + filePath.replace(/\\/g, '/');
                return net.fetch(fileUri);
            } catch (err) {
                console.error(`[Electron] Protocol error:`, err);
                return new Response('Not Found', { status: 404 });
            }
        });
    }

    // IPC Handlers
    ipcMain.handle('camera:start', () => {
        cameraService.start();
        return true;
    });

    ipcMain.handle('camera:stop', () => {
        cameraService.stop();
        return true;
    });

    ipcMain.handle('camera:capture', async () => {
        return await cameraService.capture();
    });

    ipcMain.handle('system:info', () => {
        return {
            platform: process.platform,
            arch: process.arch,
            electron: process.versions.electron,
        };
    });

    // Payment IPC
    ipcMain.handle('payment:create', async (_, { amount, method }) => {
        return await paymentService.createTransaction(amount, method);
    });

    ipcMain.handle('payment:check', (_, transactionId) => {
        return paymentService.checkStatus(transactionId);
    });

    // Image IPC
    ipcMain.handle('image:process', async (_, { photos, options }) => {
        return await imageService.processPhoto(photos, options);
    });

    ipcMain.handle('image:process-live', async (_, { photos, options }) => {
        try {
            return await imageService.createLivePhotoVideo(photos, options);
        } catch (err) {
            console.error(err);
            return null;
        }
    });

    ipcMain.handle('image:process-composite-gif', async (event, { bursts, template, stickers, options }) => {
        try {
            return await imageService.createCompositeVideo(bursts, template, stickers, options, (progress) => {
                event.sender.send('image:rendering-progress', progress);
            });
        } catch (err) {
            console.error(err);
            return null;
        }
    });

    ipcMain.handle('image:process-slideshow', async (_, { photos }) => {
        try {
            return await imageService.createSlideshowVideo(photos);
        } catch (err) {
            console.error('[Electron] Failed to process slideshow:', err);
            return null;
        }
    });

    ipcMain.handle('image:process-edited', async (_, { editedPhotos, options }) => {
        try {
            return await imageService.processEditedPhotos(editedPhotos, options);
        } catch (err) {
            console.error('[Electron] Failed to process edited photos:', err);
            return null;
        }
    });

    // Sticker Proxy
    ipcMain.handle('sticker:fetch', async (_, url) => {
        try {
            console.log(`[Electron] Proxying sticker fetch: ${url}`);
            const response = await axios.get(url, {
                responseType: 'arraybuffer',
                timeout: 15000, // 15s timeout
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                }
            });
            const base64 = Buffer.from(response.data, 'binary').toString('base64');
            const mimeType = response.headers['content-type'] || 'image/png';
            return `data:${mimeType};base64,${base64}`;
        } catch (error: any) {
            console.error(`[Electron] Proxy fetch failed for ${url}:`, error.message);
            if (error.response) {
                console.error(`[Electron] Server responded with status ${error.response.status}`);
            }
            return null;
        }
    });

    // Printer IPC
    ipcMain.handle('printer:print', async (_, base64) => {
        return await printerService.printBase64(base64);
    });

    // Session Completion IPC
    ipcMain.handle('session:set-print-quantity', async (event, { sessionId, quantity, orderId }) => {
        try {
            console.log(`[Electron] Setting print quantity: ${quantity} for session: ${sessionId}, OrderID: ${orderId}`);

            // Report 0% start
            event.sender.send('session:upload-progress', 0);

            // Wait for the upload queue to finish processing this session
            if (uploadQueue) {
                const queueItem = uploadQueue.findBySessionId(String(sessionId));
                if (queueItem && (queueItem.status === 'pending' || queueItem.status === 'uploading')) {
                    console.log(`[Electron] ⏳ Waiting for queued upload to finish for session: ${sessionId}...`);
                    await uploadQueue.waitForSession(String(sessionId));
                    console.log(`[Electron] ✅ Queued upload finished. Proceeding with print quantity update.`);
                }
            }

            const apiUrl = `${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'}/api/sessions/${sessionId}/set-print-quantity`;

            console.log(`[Electron] POST to: ${apiUrl}`);
            const response = await axios.post(apiUrl, {
                print_quantity: quantity,
                order_id: orderId
            }, {
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${process.env.TOKEN}`,
                    'X-Machine-Token': process.env.TOKEN || ''
                },
                onUploadProgress: (progressEvent: any) => {
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / (progressEvent.total || 1));
                    event.sender.send('session:upload-progress', Math.min(99, percentCompleted));
                }
            });

            console.log(`[Electron] ✅ Print quantity set. Status: ${response.status}`);
            event.sender.send('session:upload-progress', 100);
            return true;
        } catch (error: any) {
            console.error(`[Electron] ❌ Failed to set print quantity:`, error.message);
            if (error.response) console.error('Response:', error.response.data);
            return false;
        }
    });

    // App Control IPC
    ipcMain.handle('app:restart', () => {
        console.log('[Electron] Restarting application...');
        app.relaunch();
        app.exit(0);
    });

    ipcMain.handle('app:quit', () => {
        console.log('[Electron] Quitting application...');
        app.quit();
    });

    // Env Config IPC
    ipcMain.handle('env:get', () => {
        return {
            machineId: process.env.MACHINE_ID || '',
            token: process.env.TOKEN || '',
            apiUrl: process.env.NEXT_PUBLIC_API_URL || ''
        };
    });

    ipcMain.handle('env:set', async (_, { machineId, token, apiUrl }) => {
        try {
            const envPath = getEnvPath();
            let envContent = '';

            try {
                envContent = await fs.promises.readFile(envPath, 'utf8');
            } catch (err) {
                console.log('[Electron] .env not found, creating new one.');
            }

            // Simple regex replacement or append
            const updateKey = (key: string, val: string) => {
                const regex = new RegExp(`^${key}=.*`, 'm');
                if (regex.test(envContent)) {
                    envContent = envContent.replace(regex, `${key}=${val}`);
                } else {
                    envContent += `\n${key}=${val}`;
                }
            };

            updateKey('MACHINE_ID', machineId);
            updateKey('NEXT_PUBLIC_MACHINE_ID', machineId);
            updateKey('TOKEN', token);
            updateKey('NEXT_PUBLIC_TOKEN', token);
            if (apiUrl) updateKey('NEXT_PUBLIC_API_URL', apiUrl);

            await fs.promises.writeFile(envPath, envContent.trim() + '\n');
            console.log('[Electron] Updated .env file');
            return { success: true };
        } catch (err: any) {
            console.error('[Electron] Failed to update .env:', err);
            return { success: false, error: err.message };
        }
    });

    ipcMain.handle('session:complete', async (event, { sessionId, frames, finalImage, livePhoto, gifPhoto }) => {
        const sId = String(sessionId);

        try {
            console.log(`[Electron] Completing session: ${sessionId} — saving files & enqueueing`);

            // Use persistent directory (userData) instead of temp to survive crashes
            const sessionDir = path.join(app.getPath('userData'), 'mooeinsnap-sessions', sId);
            await fs.promises.mkdir(sessionDir, { recursive: true });
            console.log(`[Electron] Created session directory: ${sessionDir}`);

            // 1. Save Frames (Photos) to disk
            const savedFrameFiles: { id: number; filePath: string; shape: string }[] = [];
            for (let index = 0; index < frames.length; index++) {
                const frame = frames[index] as any;
                const fileName = `frame_${frame.id || index}.png`;
                const filePath = path.join(sessionDir, fileName);

                let base64ToSave = frame.base64;
                if (frame.shape === 'circle') {
                    base64ToSave = await imageService.maskCircle(frame.base64);
                }

                const base64Data = base64ToSave.replace(/^data:image\/\w+;base64,/, "");
                await fs.promises.writeFile(filePath, Buffer.from(base64Data, 'base64'));

                savedFrameFiles.push({
                    id: frame.id || index,
                    filePath,
                    shape: frame.shape || 'rect'
                });
            }

            // 2. Save Final Image
            let finalImagePath: string | null = null;
            if (finalImage) {
                finalImagePath = path.join(sessionDir, 'final_image.png');
                const finalBase64Data = finalImage.replace(/^data:image\/\w+;base64,/, "");
                await fs.promises.writeFile(finalImagePath, Buffer.from(finalBase64Data, 'base64'));
                console.log(`[Electron] Saved final image: ${finalImagePath}`);
            }

            // 3. Save Live Photo
            let livePhotoPath: string | null = null;
            if (livePhoto) {
                livePhotoPath = path.join(sessionDir, 'live_photo.mp4');
                const liveBase64Data = livePhoto.replace(/^data:(image|video)\/\w+;base64,/, "");
                await fs.promises.writeFile(livePhotoPath, Buffer.from(liveBase64Data, 'base64'));
                console.log(`[Electron] Saved composite live photo: ${livePhotoPath}`);
            }

            // 4. Save GIF Photo
            let gifPhotoPath: string | null = null;
            if (gifPhoto) {
                gifPhotoPath = path.join(sessionDir, 'gift.mp4');
                const gifBase64Data = gifPhoto.replace(/^data:(image|video)\/\w+;base64,/, "");
                await fs.promises.writeFile(gifPhotoPath, Buffer.from(gifBase64Data, 'base64'));
                console.log(`[Electron] Saved gif photo: ${gifPhotoPath}`);
            }

            // 5. Enqueue for background upload (returns immediately)
            const queueItem = uploadQueue.enqueue({
                sessionId: sId,
                sessionDir,
                frameFiles: savedFrameFiles,
                finalImagePath,
                livePhotoPath,
                gifPhotoPath
            });

            logToFile(`[Electron] ✅ Session ${sId} enqueued for upload (Queue ID: ${queueItem.id})`);
            logToFile(`[Electron] Payload: Frames=${savedFrameFiles.length}, FinalImage=${!!finalImage}, LivePhoto=${!!livePhoto}, GifPhoto=${!!gifPhoto}`);

            // Return enqueue success immediately — upload happens in background
            return {
                status: 'QUEUED',
                queueId: queueItem.id,
                message: 'Upload queued for background processing'
            };
        } catch (error: any) {
            const errorMsg = error.response?.data || error.message;
            logToFile(`❌ ENQUEUE FAILED! Session: ${sessionId}`, true);
            logToFile(`Error Context: ${JSON.stringify(errorMsg)}`, true);
            return { error: true, message: error.message, data: error.response?.data };
        }
    });

    // ──────────────────────────────────────────────────
    // Upload Queue Management IPC Handlers
    // ──────────────────────────────────────────────────

    ipcMain.handle('queue:status', async () => {
        if (!uploadQueue) return { total: 0, pending: 0, uploading: 0, completed: 0, failed: 0, items: [] };
        return uploadQueue.getStatus();
    });

    ipcMain.handle('queue:retry', async (_, queueId: string) => {
        if (!uploadQueue) return false;
        return uploadQueue.retryItem(queueId);
    });

    ipcMain.handle('queue:retry-all', async () => {
        if (!uploadQueue) return 0;
        return uploadQueue.retryAllFailed();
    });

    ipcMain.handle('queue:clear', async () => {
        if (!uploadQueue) return 0;
        return uploadQueue.clearCompleted();
    });

    ipcMain.handle('queue:remove', async (_, queueId: string) => {
        if (!uploadQueue) return false;
        return uploadQueue.removeItem(queueId);
    });

    // Initialize upload queue and start background worker
    uploadQueue = getUploadQueue();
    uploadQueue.startWorker();
    logToFile('[Electron] Upload queue worker started');

    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
