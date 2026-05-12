import { EventEmitter } from 'events';
import * as path from 'path';

export class CameraService extends EventEmitter {
    private isRunning: boolean = false;
    private dummyInterval: NodeJS.Timeout | null = null;

    constructor() {
        super();
    }

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        console.log('[CameraService] Starting camera...');

        // TODO: Implement real Linux camera logic here using 'child_process' with ffmpeg or v4l2
        // For now, we simulate frames for dev/dummy mode
        this.startDummyStream();
    }

    stop() {
        if (!this.isRunning) return;
        this.isRunning = false;
        console.log('[CameraService] Stopping camera...');
        if (this.dummyInterval) {
            clearInterval(this.dummyInterval);
            this.dummyInterval = null;
        }
    }

    async capture(): Promise<string> {
        console.log('[CameraService] Capturing photo...');
        // Generate a random colored square to differentiate shots
        const r = Math.floor(Math.random() * 255);
        const g = Math.floor(Math.random() * 255);
        const b = Math.floor(Math.random() * 255);
        
        const buffer = await (require('sharp'))({
            create: {
                width: 4000,
                height: 3000,
                channels: 3,
                background: { r, g, b }
            }
        }).png().toBuffer();

        return `data:image/png;base64,${buffer.toString('base64')}`;
    }

    private startDummyStream() {
        this.dummyInterval = setInterval(() => {
            // Emit a 'frame' event (not used yet, but good practice for stream)
            this.emit('frame', 'dummy-frame-data');
        }, 100);
    }
}

export const cameraService = new CameraService();
