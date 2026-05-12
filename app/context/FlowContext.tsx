'use client';

import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect, useRef } from 'react';

import { Template, TemplateFrame } from '../../services/types';
export type { Template, TemplateFrame };

export interface PlacedSticker {
    id: string;
    stickerId: number;
    url: string;
    x: number;
    y: number;
    scale: number;
    rotation: number;
}

export interface PhotoFilter {
    brightness: number;
    contrast: number;
    grayscale: boolean;
}

type PaymentStatus = 'IDLE' | 'PENDING' | 'SUCCESS' | 'FAILED';
type SessionStatus = 'WAITING_PAYMENT' | 'PAYMENT_PENDING' | 'ACTIVE' | 'FINISHED' | 'CANCELLED';

interface FlowState {
    selectedTemplate: Template | null;
    paymentStatus: PaymentStatus;
    sessionStatus: SessionStatus;
    transactionId: string | null;
    orderId: string | null;
    sessionId: string | null;
    capturedPhotos: Record<number, string>; // Support retakes: frameIndex -> base64
    capturedBursts: Record<number, string[]>; // New: frameIndex -> array of base64 bursts
    capturedVideos: Record<number, string>; // New: frameIndex -> base64 (GIF)
    processedPhoto: string | null;
    cleanProcessedPhoto: string | null; // New: Keeps the original image without stickers
    recordedVideo: string | null; // Keep for legacy or stirred preview if needed
    recordedGif: string | null; // New: MP4 Slideshow
    remoteFinalImage: string | null;
    downloadToken: string | null; // New: Token for QR Code
    timeLeft: number; // in seconds
    machineDetail: {
        price: number;
        additional_print_cost?: number;
        payment_required?: boolean;
        is_free?: boolean;
        name: string;
        paper_size?: {
            name: string;
            width_mm: number;
            height_mm: number;
        }
    } | null;
    isUploadComplete: boolean;
    placedStickers: PlacedSticker[];
    photoFilters: Record<number, PhotoFilter>;
}

interface FlowContextType extends FlowState {
    setTemplate: (template: Template | null) => void;
    setPaymentStatus: (status: PaymentStatus) => void;
    setSessionStatus: (status: SessionStatus) => void;
    setTransactionId: (id: string | null) => void;
    setOrderId: (id: string | null) => void;
    addPhoto: (index: number, base64: string) => void;
    addBurst: (index: number, bursts: string[]) => void;
    addVideo: (index: number, base64: string) => void;
    setProcessedPhoto: (base64: string | null) => void;
    setCleanProcessedPhoto: (base64: string | null) => void;
    setRecordedVideo: (base64: string | null) => void;
    setRecordedGif: (base64: string | null) => void;
    setVideoPromises: (live: Promise<string | null> | null, gif: Promise<string | null> | null) => void;
    setTimeLeft: (time: number) => void;
    startSession: (orderId?: string | null) => Promise<boolean>;
    completeSession: (finalImage: string, livePhoto: string | null, gifPhoto: string | null) => Promise<boolean>;
    resetFlow: () => void;
    refreshMachineDetail: () => Promise<void>;
    setPlacedStickers: (stickers: PlacedSticker[]) => void;
    setPhotoFilters: (filters: Record<number, PhotoFilter>) => void;
    config: { machineId: string, token: string, apiUrl: string } | null;
}

const FlowContext = createContext<FlowContextType | undefined>(undefined);

export function FlowProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<FlowState>({
        selectedTemplate: null,
        paymentStatus: 'IDLE',
        sessionStatus: 'CANCELLED',
        transactionId: null,
        orderId: null,
        sessionId: null,
        capturedPhotos: {},
        capturedVideos: {},
        capturedBursts: {},
        processedPhoto: null,
        cleanProcessedPhoto: null,
        recordedVideo: null,
        recordedGif: null,
        remoteFinalImage: null,
        downloadToken: null,
        timeLeft: 300, // 5 minutes
        machineDetail: null,
        isUploadComplete: false,
        placedStickers: [],
        photoFilters: {},
    });

    const [liveConfig, setLiveConfig] = useState<{ machineId: string, token: string, apiUrl: string } | null>(null);

    const backgroundVideoPromises = useRef<{
        livePhoto: Promise<string | null> | null;
        gifPhoto: Promise<string | null> | null;
    }>({ livePhoto: null, gifPhoto: null });

    // Initial fetch of runtime config
    useEffect(() => {
        const fetchConfig = async () => {
            try {
                // Try to get from Electron (runtime)
                if (window.electronAPI?.getEnv) {
                    const env = await window.electronAPI.getEnv();
                    console.log('[FlowContext] Loaded Runtime Config:', env);
                    setLiveConfig({
                        machineId: env.machineId,
                        token: env.token,
                        apiUrl: env.apiUrl || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'
                    });
                } else {
                    // Fallback to build-time env (dev mode)
                    console.log('[FlowContext] Electron API missing, using process.env');
                    setLiveConfig({
                        machineId: process.env.NEXT_PUBLIC_MACHINE_ID || '1',
                        token: process.env.NEXT_PUBLIC_TOKEN || '',
                        apiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'
                    });
                }
            } catch (err) {
                console.error('[FlowContext] Failed to load runtime config:', err);
                // Fallback
                setLiveConfig({
                    machineId: process.env.NEXT_PUBLIC_MACHINE_ID || '1',
                    token: process.env.NEXT_PUBLIC_TOKEN || '',
                    apiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'
                });
            }
        };
        fetchConfig();
    }, []);

    const refreshMachineDetail = useCallback(async () => {
        if (!liveConfig) return; // Wait for config

        try {
            const { machineId, token } = liveConfig;

            console.log(`[FlowContext] Fetching detail for Machine ID: ${machineId}`);
            console.log(`[FlowContext] Token Present: ${!!token}`);

            const res = await fetch(`${liveConfig.apiUrl}/api/machines/${machineId}/detail`, {
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'X-Machine-Token': token
                }
            });

            // Check if response is HTML (starts with <)
            const text = await res.text();
            if (text.trim().startsWith('<')) {
                console.error('[FlowContext] Received HTML instead of JSON from Machine API. Server might be returning 404 or Error Page.');
                return;
            }

            const json = JSON.parse(text);

            if (json.status === 'SUCCESS' && json.data) {
                setState(prev => ({ ...prev, machineDetail: json.data }));
                console.log('✅ [FlowContext] Machine detail loaded successfully:', json.data);
                console.log(`[FlowContext] Current Price: Rp ${json.data.price}`);
                console.log(`[FlowContext] Payment Required: ${json.data.payment_required}, Is Free: ${json.data.is_free}`);
            } else {
                console.warn('⚠️ [FlowContext] Machine API returned success but invalid data:', json);
            }
        } catch (err) {
            console.error('[FlowContext] Failed to fetch machine detail:', err);
        }
    }, [liveConfig]);

    // Initial fetch of machine detail when config is ready
    useEffect(() => {
        if (liveConfig) {
            refreshMachineDetail();
        }
    }, [liveConfig, refreshMachineDetail]);

    const setTemplate = useCallback((template: Template | null) => setState(prev => ({
        ...prev,
        selectedTemplate: template,
        capturedPhotos: {}
    })), []);

    const setPaymentStatus = useCallback((status: PaymentStatus) => setState(prev => ({ ...prev, paymentStatus: status })), []);
    const setSessionStatus = useCallback((status: SessionStatus) => setState(prev => ({ ...prev, sessionStatus: status })), []);
    const setTransactionId = useCallback((id: string | null) => setState(prev => ({ ...prev, transactionId: id })), []);
    const setOrderId = useCallback((id: string | null) => setState(prev => ({ ...prev, orderId: id })), []);

    const addPhoto = useCallback((index: number, base64: string) => setState(prev => ({
        ...prev,
        capturedPhotos: { ...prev.capturedPhotos, [index]: base64 }
    })), []);

    const addBurst = useCallback((index: number, bursts: string[]) => setState(prev => ({
        ...prev,
        capturedBursts: { ...prev.capturedBursts, [index]: bursts }
    })), []);

    const addVideo = useCallback((index: number, base64: string) => setState(prev => ({
        ...prev,
        capturedVideos: { ...prev.capturedVideos, [index]: base64 }
    })), []);

    const setProcessedPhoto = useCallback((base64: string | null) => setState(prev => ({ ...prev, processedPhoto: base64 })), []);
    const setCleanProcessedPhoto = useCallback((base64: string | null) => setState(prev => ({ ...prev, cleanProcessedPhoto: base64 })), []);
    const setRecordedVideo = useCallback((base64: string | null) => setState(prev => ({ ...prev, recordedVideo: base64 })), []);
    const setRecordedGif = useCallback((base64: string | null) => setState(prev => ({ ...prev, recordedGif: base64 })), []);
    
    const setVideoPromises = useCallback((live: Promise<string | null> | null, gif: Promise<string | null> | null) => {
        backgroundVideoPromises.current = { livePhoto: live, gifPhoto: gif };
    }, []);

    const setTimeLeft = useCallback((time: number) => setState(prev => ({ ...prev, timeLeft: time })), []);

    const setPlacedStickers = useCallback((stickers: PlacedSticker[]) => setState(prev => ({ ...prev, placedStickers: stickers })), []);
    const setPhotoFilters = useCallback((filters: Record<number, PhotoFilter>) => setState(prev => ({ ...prev, photoFilters: filters })), []);

    const startSession = useCallback(async (overrideOrderId?: string | null) => {
        if (!liveConfig) {
            console.error('[FlowContext] Cannot start session: Config not loaded');
            return false;
        }

        const isFree = state.machineDetail?.is_free === true && state.machineDetail?.payment_required === false;

        try {
            console.log('[FlowContext] Starting remote session...');

            const finalOrderId = overrideOrderId || state.orderId || state.transactionId;
            console.log('[FlowContext] Using Order ID:', finalOrderId);

            const payload = {
                machine_id: liveConfig.machineId,
                order_id: finalOrderId
            };

            // Call remote API to start session
            const response = await fetch(`${liveConfig.apiUrl}/api/photo-sessions/start`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${liveConfig.token}`,
                    'X-Machine-Token': liveConfig.token
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Failed to start session: ${errText}`);
            }

            const data = await response.json();
            const sessionId = data.session_id || data.data?.session_id || data.id || data.data?.id;

            setState(prev => ({
                ...prev,
                sessionStatus: 'ACTIVE',
                sessionId: sessionId,
                timeLeft: 300
            }));

            return true;
        } catch (error) {
            console.error('[FlowContext] Error starting session:', error);

            const localSessionId = `LOCAL-${Date.now()}`;
            setState(prev => ({
                ...prev,
                sessionStatus: 'ACTIVE',
                sessionId: localSessionId,
                timeLeft: 300
            }));

            // If it's free mode, always proceed even if the server is unhappy
            if (isFree) {
                console.log('[FlowContext] Proceeding with local session because machine is in FREE MODE');
                return true;
            }

            return false;
        }
    }, [state.orderId, state.transactionId, state.machineDetail, liveConfig]);

    const completeSession = useCallback(async (finalImage: string, incomingLivePhoto: string | null = null, incomingGifPhoto: string | null = null) => {
        console.log('='.repeat(60));
        console.log('[FlowContext] completeSession CALLED');
        console.log(`[FlowContext] Session ID: ${state.sessionId}`);
        console.log(`[FlowContext] Final Image exists: ${!!finalImage}`);
        console.log(`[FlowContext] Upload Complete Flag: ${state.isUploadComplete}`);
        console.log('='.repeat(60));

        if (!state.sessionId || !finalImage) {
            console.log('[FlowContext] ❌ Missing sessionId or finalImage, aborting upload');
            return false;
        }

        // Prevent duplicate uploads
        if (state.isUploadComplete) {
            console.log('⚠️  [FlowContext] Upload already completed for this session, SKIPPING upload!');
            console.log('='.repeat(60));
            return true;
        }

        try {
            console.log('[FlowContext] ✅ Proceeding with upload...');
            const frames = Object.keys(state.capturedPhotos)
                .map(key => {
                    const index = Number(key);
                    const frameMetadata = state.selectedTemplate?.frames?.[index];
                    return {
                        id: frameMetadata?.id || index,
                        base64: state.capturedPhotos[index],
                        shape: frameMetadata?.shape || 'rect',
                        video: null // We do NOT upload per-frame GIFs, only the composite
                    };
                });

            console.log(`[FlowContext] Prepared ${frames.length} frames for upload`);
            console.log(`[FlowContext] Calling window.electronAPI.completeSession...`);

            let finalLivePhoto = incomingLivePhoto || state.recordedVideo || null;
            let finalGifPhoto = incomingGifPhoto || state.recordedGif || null;

            if (!finalLivePhoto && backgroundVideoPromises.current.livePhoto) {
                console.log('[FlowContext] Waiting for background Live Photo promise to finish...');
                finalLivePhoto = await backgroundVideoPromises.current.livePhoto;
            }

            if (!finalGifPhoto && backgroundVideoPromises.current.gifPhoto) {
                console.log('[FlowContext] Waiting for background GIF Photo promise to finish...');
                finalGifPhoto = await backgroundVideoPromises.current.gifPhoto;
            }

            console.log(`[FlowContext] Final Live Photo resolved: ${!!finalLivePhoto}`);
            console.log(`[FlowContext] Final GIF Photo resolved: ${!!finalGifPhoto}`);

            const currentSessionId = state.sessionId;

            const result = await window.electronAPI.completeSession(
                state.sessionId,
                frames,
                finalImage,
                finalLivePhoto, // Pass the composite Live Photo
                finalGifPhoto   // Pass the Slideshow GIF
            );

            console.log(`[FlowContext] Upload result:`, result);

            // Handle QUEUED response (new queue-based system)
            if (result.status === 'QUEUED') {
                console.log(`[FlowContext] 📦 Upload QUEUED (ID: ${result.queueId}). Setting up per-session listener...`);

                // Listen for upload completion from the queue worker
                const completeHandler = (_: any, data: { downloadToken: string | null, remoteFinalImage: string | null }) => {
                    console.log(`[FlowContext] ✅ Queue upload completed for session ${currentSessionId}!`);
                    setState(prev => {
                        if (prev.sessionId === currentSessionId) {
                            return {
                                ...prev,
                                remoteFinalImage: data.remoteFinalImage,
                                downloadToken: data.downloadToken,
                                isUploadComplete: true
                            };
                        }
                        console.log('[FlowContext] Session was reset, skipping state update for completed upload.');
                        return prev;
                    });
                    // Clean up listener
                    window.electronAPI.off(`session:upload-complete:${currentSessionId}`, completeHandler);
                };

                window.electronAPI.on(`session:upload-complete:${currentSessionId}`, completeHandler);
                return true; // Enqueued successfully
            }

            // Handle legacy direct SUCCESS response (backward compatibility)
            if (result.status === 'SUCCESS' || !result.error) {
                const remotePath = result.final_image || result.data?.final_image;
                const token = result.download_token || result.data?.download_token || result.token || result.data?.token;
                console.log(`[FlowContext] ✅ Background Upload SUCCESS! Token: ${token}`);
                setState(prev => {
                    if (prev.sessionId === state.sessionId) {
                        return {
                            ...prev,
                            remoteFinalImage: remotePath,
                            downloadToken: token,
                            isUploadComplete: true
                        };
                    }
                    console.log('[FlowContext] Session was reset, skipping state update for completed upload.');
                    return prev;
                });
                return true;
            }

            console.error(`[FlowContext] ❌ Background Upload Failed: ${result.message || 'Server error'}`);
            return false;
        } catch (error) {
            console.error('[FlowContext] ❌ Error finalizing session in background:', error);
            return false;
        }
    }, [state.sessionId, state.capturedPhotos, state.selectedTemplate, state.isUploadComplete]);

    const resetFlow = useCallback(() => {
        setState(prev => ({
            selectedTemplate: null,
            paymentStatus: 'IDLE',
            sessionStatus: 'CANCELLED',
            transactionId: null,
            orderId: null,
            sessionId: null,
            capturedPhotos: {},
            capturedVideos: {},
            capturedBursts: {},
            processedPhoto: null,
            cleanProcessedPhoto: null,
            recordedVideo: null,
            recordedGif: null,
            remoteFinalImage: null,
            downloadToken: null,
            timeLeft: 300,
            machineDetail: prev.machineDetail,
            isUploadComplete: false,
            placedStickers: [],
            photoFilters: {},
        }));
    }, []);

    return (
        <FlowContext.Provider value={{
            ...state,
            setTemplate,
            setPaymentStatus,
            setSessionStatus,
            setTransactionId,
            setOrderId,
            addPhoto,
            addBurst,
            addVideo,
            setProcessedPhoto,
            setCleanProcessedPhoto,
            setRecordedVideo,
            setRecordedGif,
            setVideoPromises,
            setTimeLeft,
            startSession,
            completeSession,
            resetFlow,
            refreshMachineDetail,
            setPlacedStickers,
            setPhotoFilters,
            config: liveConfig
        }}>
            {children}
        </FlowContext.Provider>
    );
}

export function useFlow() {
    const context = useContext(FlowContext);
    if (!context) throw new Error('useFlow must be used within a FlowProvider');
    return context;
}
