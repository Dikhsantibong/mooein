import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

export class GestureService {
    private gestureRecognizer: GestureRecognizer | null = null;
    private isInitialized = false;

    async init() {
        if (this.isInitialized) return;
        
        // Suppress TFLite internal "INFO" logs that trigger Next.js error overlays
        const originalError = console.error;
        console.error = (...args: any[]) => {
            if (typeof args[0] === 'string' && args[0].includes('TensorFlow Lite XNNPACK delegate')) {
                console.info(" [GestureService Output Filtered] ", ...args);
                return;
            }
            originalError.apply(console, args);
        };

        try {
            const vision = await FilesetResolver.forVisionTasks(
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
            );
            
            this.gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
                baseOptions: {
                    modelAssetPath: "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
                    delegate: "GPU"
                },
                runningMode: "VIDEO"
            });
            
            this.isInitialized = true;
            console.log("[GestureService] Initialized successfully");
        } catch (error) {
            console.error("[GestureService] Initialization failed:", error);
        }
    }

    async detectGesture(video: HTMLVideoElement, timestamp: number): Promise<string | null> {
        if (!this.gestureRecognizer || !this.isInitialized) return null;

        // Prevent Mediapipe "ROI width and height must be > 0" error
        if (video.videoWidth === 0 || video.videoHeight === 0) {
            return null;
        }

        try {
            const results = this.gestureRecognizer.recognizeForVideo(video, timestamp);
            if (results.gestures && results.gestures.length > 0) {
                // The first gesture of the first hand
                const categoryName = results.gestures[0][0].categoryName;
                const score = results.gestures[0][0].score;
                
                // Return gesture if confidence is high enough
                if (score > 0.7) {
                    return categoryName;
                }
            }
        } catch (error) {
            console.error("[GestureService] Detection error:", error);
        }
        return null;
    }
}

export const gestureService = new GestureService();
