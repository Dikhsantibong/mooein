'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useFlow, PhotoFilter } from '../context/FlowContext';
import { motion, AnimatePresence } from 'framer-motion';
import { gestureService } from '../../services/gesture.service';
import { RotateCcw, Camera, RefreshCcw, ChevronLeft, ChevronRight, Settings } from 'lucide-react';

export default function CapturePage() {
    const router = useRouter();
    const [countdown, setCountdown] = useState<number | null>(null);
    const [flash, setFlash] = useState(false);
    const [activeFrame, setActiveFrame] = useState<number | null>(0);
    const [templateDimensions, setTemplateDimensions] = useState<{ width: number, height: number } | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isRecording, setIsRecording] = useState(false); // New State
    const [cameraReady, setCameraReady] = useState(false);
    const [detectedGesture, setDetectedGesture] = useState<string | null>(null);
    const [isCoolingDown, setIsCoolingDown] = useState(false);
    const [lastCapturedIndex, setLastCapturedIndex] = useState<number | null>(null);
    const [renderingProgress, setRenderingProgress] = useState<number>(0);

    // Filter Controls State
    const [showFilterPanel, setShowFilterPanel] = useState(false);
    const [selectedPhotoForFilter, setSelectedPhotoForFilter] = useState<number>(0);
    const [photoFilters, setLocalPhotoFilters] = useState<Record<number, PhotoFilter>>({});

    const getFilterStyle = (index: number) => {
        const filter = photoFilters[index];
        if (!filter) return {};
        return {
            filter: `brightness(${filter.brightness}%) contrast(${filter.contrast}%) ${filter.grayscale ? 'grayscale(100%)' : ''}`
        };
    };

    const getFrameStyle = (frame: any) => {
        const style: React.CSSProperties = {};

        const getMaskUrl = (svg: string) => `url('data:image/svg+xml;base64,${btoa(svg)}')`;

        if (frame.shape === 'circle') {
            style.borderRadius = '50%';
        } else if (frame.shape === 'heart') {
            const heartSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="152.7 238.7 488 379.2" preserveAspectRatio="none"><path fill="black" d="M 272.70141,238.71731 C 206.46141,238.71731 152.70141,292.47731 152.70141,358.71731 C 152.70141,493.46212 288.63461,521.28716 396.70141,617.91731 C 504.76821,521.28716 640.70141,493.46212 640.70141,358.71731 C 640.70141,292.47731 586.94141,238.71731 520.70141,238.71731 C 492.39938,238.71731 466.31524,248.61263 445.70141,265.18606 L 396.70141,304.59231 L 347.70141,265.18606 C 327.08758,248.61263 301.00344,238.71731 272.70141,238.71731 z"/></svg>`;
            style.WebkitMaskImage = getMaskUrl(heartSvg);
            style.maskImage = getMaskUrl(heartSvg);
        } else if (frame.shape === 'star') {
            const starSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="202.9 165.7 198.8 190.6" preserveAspectRatio="none"><path fill="black" d="M 302.34863,165.7196 L 329.58983,235.15064 L 401.76993,238.82582 L 345.52989,286.06822 L 364.5779,356.36872 L 302.34863,316.58628 L 240.11936,356.36872 L 259.16736,286.06822 L 202.92733,238.82582 L 275.10743,235.15064 L 302.34863,165.7196 z"/></svg>`;
            style.WebkitMaskImage = getMaskUrl(starSvg);
            style.maskImage = getMaskUrl(starSvg);
        } else if (frame.shape === 'triangle') {
            const triangleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="260 224.5 207 187" preserveAspectRatio="none"><path fill="black" d="M 363.5,224.5 L 467,411.5 L 260,411.5 z"/></svg>`;
            style.WebkitMaskImage = getMaskUrl(triangleSvg);
            style.maskImage = getMaskUrl(triangleSvg);
        } else if (frame.shape === 'hexagon') {
            const hexagonSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="287 236.5 133 154" preserveAspectRatio="none"><path fill="black" d="M 353.5,236.5 L 420,275 L 420,352 L 353.5,390.5 L 287,352 L 287,275 z"/></svg>`;
            style.WebkitMaskImage = getMaskUrl(hexagonSvg);
            style.maskImage = getMaskUrl(hexagonSvg);
        }

        if (['heart', 'star', 'triangle', 'hexagon'].includes(frame.shape) || frame.mask) {
            style.WebkitMaskSize = '100% 100%';
            style.maskSize = '100% 100%';
            style.WebkitMaskRepeat = 'no-repeat';
            style.maskRepeat = 'no-repeat';
        }

        if (frame.shape === 'custom' && frame.path_data) {
            try {
                // Check if path_data is JSON points or SVG path
                if (frame.path_data.trim().startsWith('[')) {
                    const points = JSON.parse(frame.path_data);
                    if (Array.isArray(points) && points.length > 0) {
                        // Normalize points to fit exactly in 0-100% space
                        const minX = Math.min(...points.map((p: any) => p.x));
                        const minY = Math.min(...points.map((p: any) => p.y));
                        const maxX = Math.max(...points.map((p: any) => p.x));
                        const maxY = Math.max(...points.map((p: any) => p.y));
                        const pWidth = maxX - minX || 1;
                        const pHeight = maxY - minY || 1;

                        const polygonStr = points.map((p: any) =>
                            `${((p.x - minX) / pWidth) * 100}% ${((p.y - minY) / pHeight) * 100}%`
                        ).join(', ');
                        style.clipPath = `polygon(${polygonStr})`;
                    }
                } else {
                    style.clipPath = `path("${frame.path_data}")`;
                }
            } catch (e) {
                console.error("Failed to parse custom path_data", e);
                style.clipPath = `path("${frame.path_data}")`;
            }
        }

        if (frame.angle) {
            style.transform = (style.transform || '') + ` rotate(${frame.angle}deg)`;
        }

        if (frame.mask) {
            style.WebkitMaskImage = `url(${frame.mask})`;
            style.maskImage = `url(${frame.mask})`;
            style.WebkitMaskSize = '100% 100%';
            style.maskSize = '100% 100%';
            style.WebkitMaskRepeat = 'no-repeat';
            style.maskRepeat = 'no-repeat';
        }

        return style;
    };

    const {
        sessionStatus,
        selectedTemplate,
        capturedPhotos,
        addPhoto,
        addVideo, // Use addVideo from context
        addBurst, // New action
        setProcessedPhoto,
        timeLeft,
        setTimeLeft,
        completeSession,
        resetFlow,
        capturedBursts, // Access bursts for final composition
        setRecordedVideo,
        setRecordedGif,
        setVideoPromises,
        setPhotoFilters
    } = useFlow();

    // ... refs
    const photosRef = useRef<Record<number, string>>({});
    const burstsRef = useRef<Record<number, string[]>>({}); // Local ref for instant access in handleFinish

    useEffect(() => {
        photosRef.current = capturedPhotos;
    }, [capturedPhotos]);

    useEffect(() => {
        burstsRef.current = capturedBursts;
    }, [capturedBursts]);

    // Rendering Progress Listener
    useEffect(() => {
        const handleProgress = (_: any, progress: number) => {
            setRenderingProgress(progress);
        };
        window.electronAPI.on('image:rendering-progress', handleProgress);
        return () => {
            window.electronAPI.off('image:rendering-progress', handleProgress);
        };
    }, []);

    // Load Template Dimensions
    useEffect(() => {
        if (selectedTemplate?.template_image) {
            const img = new Image();
            img.onload = () => {
                console.log(`[CapturePage] Template dimensions loaded: ${img.width}x${img.height}`);
                setTemplateDimensions({ width: img.width, height: img.height });
            };
            img.src = selectedTemplate.template_image;
        }
    }, [selectedTemplate]);

    const gestureHoldTimer = useRef<number | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const burstFramesRef = useRef<string[]>([]); // Ref to store burst frames

    // Dynamic frame count from API
    const frameCount = selectedTemplate?.frame_count || 4;

    // Camera & Gesture Init
    useEffect(() => {
        let mounted = true;

        const initCamera = async () => {
            console.log('[CapturePage] Initializing camera...');
            window.electronAPI.startCamera();

            // Start gesture service in bg
            gestureService.init().then(() => {
                console.log('[CapturePage] Gesture Service ready');
            }).catch((err: any) => console.error("Gesture Init Failed", err));

            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        width: { ideal: 3840 },
                        height: { ideal: 2160 },
                        frameRate: { ideal: 60 }
                    }
                });

                if (mounted) {
                    streamRef.current = stream;
                    if (videoRef.current) {
                        videoRef.current.srcObject = stream;
                        videoRef.current.onloadedmetadata = () => {
                            console.log('[CapturePage] Camera ready');
                            setCameraReady(true);
                        };
                    }
                }
            } catch (e) {
                console.error("Webcam failed", e);
            }
        };

        initCamera();

        return () => {
            mounted = false;
            window.electronAPI.stopCamera();
            if (streamRef.current) {
                const tracks = streamRef.current.getTracks();
                tracks.forEach(t => t.stop());
                streamRef.current = null;
            }
        };
    }, []);

    // Effect to re-attach stream whenever video element remounts (activeFrame changes)
    useEffect(() => {
        if (cameraReady && videoRef.current && streamRef.current && !videoRef.current.srcObject) {
            console.log('[CapturePage] Re-attaching camera stream to video element');
            videoRef.current.srcObject = streamRef.current;
        }
    }, [activeFrame, cameraReady]);

    // Timer countdown logic with warning and auto-redirect
    useEffect(() => {
        if (sessionStatus !== 'ACTIVE') {
            router.replace('/');
            return;
        }

        // Show warning at 60 seconds (1 minute remaining)
        if (timeLeft === 60) {
            alert('⚠️ Waktu tersisa 1 menit! Segera selesaikan foto Anda.');
        }

        // Auto-redirect when time expires (no confirmation)
        if (timeLeft <= 0) {
            resetFlow();
            router.replace('/');
            return;
        }

        const timer = setInterval(() => {
            setTimeLeft(Math.max(0, timeLeft - 1));
        }, 1000);

        return () => clearInterval(timer);
    }, [timeLeft, sessionStatus, router, setTimeLeft, resetFlow]);

    // Gesture Loop
    useEffect(() => {
        if (!cameraReady || !videoRef.current || countdown !== null || isCoolingDown) return;

        let animationFrameId: number;

        const detect = async () => {
            if (videoRef.current && videoRef.current.readyState === 4) {
                const gesture = await gestureService.detectGesture(videoRef.current, Date.now());
                if (gesture) {
                    setDetectedGesture(gesture);
                    if (gesture === 'Victory' && !gestureHoldTimer.current) {
                        // Start countdown if held? Or immediate?
                        // Let's implement a simple trigger
                        handleCapture();
                    }
                } else {
                    setDetectedGesture(null);
                }
            }
            animationFrameId = requestAnimationFrame(detect);
        };

        detect();
        return () => cancelAnimationFrame(animationFrameId);
    }, [cameraReady, countdown, isCoolingDown, activeFrame]);

    // Helper to capture a low-res frame for GIF
    const captureLowResFrame = () => {
        if (!videoRef.current || !cameraReady) return null;
        const canvas = document.createElement('canvas');
        // HD (720p) for high quality Live Photo
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.scale(-1, 1);
            ctx.drawImage(videoRef.current, -canvas.width, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', 0.6);
        }
        return null;
    };

    const captureFrame = () => {
        if (!videoRef.current || !cameraReady) return '';
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.scale(-1, 1); // Mirror
            ctx.drawImage(videoRef.current, -canvas.width, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/png');
        }
        return '';
    };

    const handleRetake = (index: number) => {
        if (countdown !== null || isProcessing || isCoolingDown) return;
        console.log(`[CapturePage] Retaking frame: ${index}`);
        setActiveFrame(index);
        setLastCapturedIndex(null);
    };

    const handleCapture = async () => {
        if (activeFrame === null || countdown !== null || !cameraReady || isCoolingDown) return;

        console.log(`[CapturePage] Starting capture sequence for frame: ${activeFrame}`);

        // 1. Start Burst Capture (Background)
        burstFramesRef.current = [];
        const burstInterval = setInterval(() => {
            const frame = captureLowResFrame();
            if (frame) burstFramesRef.current.push(frame);
        }, 16); // Capture every 16ms (approx 60fps)

        // 2. Countdown Loop
        for (let c = 3; c > 0; c--) {
            setCountdown(c);
            await new Promise(r => setTimeout(r, 1000));
        }

        // 3. Stop Burst & Snap Main Photo
        clearInterval(burstInterval);
        setCountdown(null);
        setFlash(true);

        const base64 = captureFrame(); // High Res Snap

        // 4. Process & Store
        if (base64) {
            addPhoto(activeFrame, base64);
            setLastCapturedIndex(activeFrame); // Mark this as the last one taken

            // Generate GIF from burst
            if (burstFramesRef.current.length > 0) {
                // Clone array to prevent interference
                const currentBurst = [...burstFramesRef.current];

                // Save Raw Burst to Context (for final Composite)
                console.log(`[CapturePage] Saving ${currentBurst.length} burst frames for slot ${activeFrame}`);
                addBurst(activeFrame, currentBurst);

                console.log(`[CapturePage] Generating Local GIF from ${currentBurst.length} frames...`);

                window.electronAPI.processLivePhoto(currentBurst, {
                    template: selectedTemplate,
                    targetFrameIndex: activeFrame
                })
                    .then(gifBase64 => {
                        if (gifBase64) {
                            console.log(`[CapturePage] Local GIF generated for frame ${activeFrame}`);
                            addVideo(activeFrame, gifBase64);
                        }
                    })
                    .catch(err => console.error("GIF Gen Error:", err));
            }

            // Cooldown before next shot
            setIsCoolingDown(true);
            setTimeout(() => {
                setIsCoolingDown(false);
            }, 2000); // 2 second cooldown

            // Advance slot
            const nextEmpty = Array.from({ length: frameCount }).findIndex((_, i) => !capturedPhotos[i] && i !== activeFrame);
            if (nextEmpty !== -1) {
                setActiveFrame(nextEmpty);
            } else {
                setActiveFrame(null);
            }
        }

        setTimeout(() => setFlash(false), 200);

        const allFull = Array.from({ length: frameCount }).every((_, i) => capturedPhotos[i] || (i === activeFrame && base64));
        if (allFull) {
            console.log('[CapturePage] All frames captured.');
        }
    };

    const handleFinish = async () => {
        if (isProcessing) return;
        setIsProcessing(true);
        setRenderingProgress(0);

        console.log(`[CapturePage] Finishing capture. Template: ${selectedTemplate?.name}`);
        console.log(`[CapturePage] Applying filters:`, photoFilters);
        const photos = Array.from({ length: frameCount }).map((_, i) => photosRef.current[i] || '');

        // Save filters to context
        setPhotoFilters(photoFilters);

        try {
            console.log('[CapturePage] Starting parallel processing for Image, Live Photo, and Slideshow...');

            const bursts = burstsRef.current;
            console.log('[CapturePage] Bursts captured:', Object.keys(bursts).length, 'frames');

            // 1. Process Final Static Image
            const processed = await window.electronAPI.processImage(photos, {
                template: selectedTemplate,
                photoFilters: photoFilters
            });
            setProcessedPhoto(processed);

            // 2. Process Final Composite GIF (Live Photo) in Background
            let livePhotoPromise = Promise.resolve<string | null>(null);
            if (Object.keys(bursts).length > 0) {
                livePhotoPromise = window.electronAPI.processCompositeGif(bursts, selectedTemplate, [], photoFilters)
                    .then(livePhoto => {
                        if (livePhoto) {
                            console.log('[CapturePage] Background Composite GIF Ready. Size:', livePhoto.length, 'bytes');
                            setRecordedVideo(livePhoto);
                        }
                        return livePhoto;
                    })
                    .catch(err => {
                        console.error('[CapturePage] Composite GIF error:', err);
                        return null;
                    });
            } else {
                console.warn('[CapturePage] ⚠️ No bursts captured! Live photo will be null.');
            }

            // 3. Process MP4 Slideshow (GIF Photo) in Background
            const slideshowPromise = window.electronAPI.processSlideshow(photos)
                .then(slideshowMp4 => {
                    if (slideshowMp4) {
                        setRecordedGif(slideshowMp4);
                        console.log('[CapturePage] Background Slideshow MP4 generated successfully');
                    }
                    return slideshowMp4;
                })
                .catch(err => {
                    console.error('[CapturePage] Failed to generate slideshow MP4', err);
                    return null;
                });

            // Set background promises into Context so completeSession can wait for them
            setVideoPromises(livePhotoPromise, slideshowPromise);

            console.log('[CapturePage] Processing complete, proceeding to Edit Page (Background encoding running)...');

            // 3. DO NOT Complete Session Here - Move to Edit Page to include Stickers
            // await completeSession(processed, livePhoto);

            setShowFilterPanel(false);
            router.push('/edit');
        } catch (err) {
            console.error(`[CapturePage] Processing failed:`, err);
            setIsProcessing(false);
        }
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    return (
        <div className="h-screen w-screen bg-[#B8FB3C] relative overflow-hidden flex flex-col landscape:flex-row">
            {/* Camera Preview Section */}
            <div className="flex-1 relative flex items-center justify-center p-12 landscape:p-10 bg-black/40 min-h-0">

                {/* Main Template Container */}
                <div
                    className="relative shadow-[0_0_100px_rgba(0,0,0,0.5)] bg-white rounded-2xl overflow-hidden"
                    style={{
                        aspectRatio: templateDimensions ? `${templateDimensions.width}/${templateDimensions.height}` : '4/6',
                        height: '100%',
                        width: 'auto',
                        maxWidth: '100%',
                        maxHeight: '100%'
                    }}
                >
                    {/* 1. Template Background (Now on TOP: z-50) */}
                    {selectedTemplate?.template_image && (
                        <img
                            src={selectedTemplate.template_image}
                            alt="Template Background"
                            className="absolute inset-0 w-full h-full pointer-events-none z-50"
                        />
                    )}

                    {/* 2. Existing Captured Photos (Behind Template: z-10) */}
                    {templateDimensions && selectedTemplate?.frames?.map((frame, i) => (
                        <div
                            key={`photo-${i}`}
                            onClick={() => !countdown && !isProcessing && setActiveFrame(i)}
                            className={`absolute overflow-hidden transition-all duration-300 ${activeFrame === i
                                ? 'z-10 animate-pulse'
                                : 'z-0 hover:ring-2 hover:ring-[#B8FB3C]/50 cursor-pointer'
                                }`}
                            style={{
                                left: `${(frame.x / templateDimensions.width) * 100}%`,
                                top: `${(frame.y / templateDimensions.height) * 100}%`,
                                width: `${(frame.width / templateDimensions.width) * 100}%`,
                                height: `${(frame.height / templateDimensions.height) * 100}%`,
                                ...getFrameStyle(frame),
                                filter: activeFrame === i ? 'drop-shadow(0 0 15px #B8FB3C) drop-shadow(0 0 5px #B8FB3C)' : undefined,
                                outline: (activeFrame === i && frame.shape !== 'circle' && frame.shape !== 'heart' && frame.shape !== 'star' && frame.shape !== 'custom' && frame.shape !== 'triangle' && frame.shape !== 'hexagon') ? '4px solid #B8FB3C' : undefined
                            }}
                        >
                            {capturedPhotos[i] && activeFrame !== i ? (
                                <div className="w-full h-full relative group">
                                    <img
                                        src={capturedPhotos[i]}
                                        className="w-full h-full object-cover"
                                        style={getFrameStyle(frame)}
                                        alt={`Frame ${i}`}
                                    />
                                    {/* Permanent Retake Button centered */}
                                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleRetake(i);
                                            }}
                                            className="bg-[#B8FB3C] text-[#03045e] p-4 rounded-full shadow-xl hover:scale-110 transition-transform flex items-center justify-center border-4 border-white/50"
                                        >
                                            <RotateCcw size={24} />
                                        </button>
                                    </div>

                                    {/* Retake Overlay hint on hover */}
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                        <span className="text-[#B8FB3C] font-black text-xs uppercase tracking-widest flex items-center gap-1">
                                            <RefreshCcw size={12} className="animate-spin-slow" /> Ganti Foto
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                activeFrame !== i && (
                                    <div className="w-full h-full flex items-center justify-center text-[#03045e]/20 font-black text-2xl border-2 border-dashed border-[#03045e]/20 bg-black/5">
                                        {i + 1}
                                    </div>
                                )
                            )}
                        </div>
                    ))}

                    {/* 3. Live Camera Feed (Active Frame) (Behind Template: z-20) */}
                    {templateDimensions && activeFrame !== null && selectedTemplate?.frames?.[activeFrame] && (
                        <div
                            className="absolute overflow-hidden shadow-[0_0_20px_#B8FB3C] z-20"
                            style={{
                                left: `${(selectedTemplate.frames[activeFrame].x / templateDimensions.width) * 100}%`,
                                top: `${(selectedTemplate.frames[activeFrame].y / templateDimensions.height) * 100}%`,
                                width: `${(selectedTemplate.frames[activeFrame].width / templateDimensions.width) * 100}%`,
                                height: `${(selectedTemplate.frames[activeFrame].height / templateDimensions.height) * 100}%`,
                                ...getFrameStyle(selectedTemplate.frames[activeFrame]),
                                filter: 'drop-shadow(0 0 20px #B8FB3C)'
                            }}
                        >
                            <video
                                ref={videoRef}
                                autoPlay
                                muted
                                className={`w-full h-full object-cover scale-x-[-1] transition-opacity duration-1000 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
                                style={getFrameStyle(selectedTemplate.frames[activeFrame])}
                            />
                            {!cameraReady && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/80">
                                    <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                </div>
                            )}
                        </div>
                    )}

                    {/* 4. Overlays (Countdown, etc) */}
                    <AnimatePresence>
                        {countdown !== null && activeFrame !== null && selectedTemplate?.frames?.[activeFrame] && templateDimensions && (
                            <motion.div
                                key={countdown}
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1.2, opacity: 1 }}
                                exit={{ scale: 1.5, opacity: 0 }}
                                className="absolute z-50 flex items-center justify-center pointer-events-none"
                                style={{
                                    left: `${(selectedTemplate.frames[activeFrame].x / templateDimensions.width) * 100}%`,
                                    top: `${(selectedTemplate.frames[activeFrame].y / templateDimensions.height) * 100}%`,
                                    width: `${(selectedTemplate.frames[activeFrame].width / templateDimensions.width) * 100}%`,
                                    height: `${(selectedTemplate.frames[activeFrame].height / templateDimensions.height) * 100}%`,
                                }}
                            >
                                <span className="text-8xl landscape:text-[8rem] font-heading text-[#B8FB3C] drop-shadow-[0_0_20px_#03045e]">
                                    {countdown}
                                </span>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Gesture/Status Overlays - Positioned relative to container or specific area? 
                         Let's put them centered in container for now, or near the active frame?
                     */}
                    {detectedGesture === 'Victory' && (
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none">
                            <div className="bg-[#03045e] text-[#B8FB3C] px-6 py-2 rounded-xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center gap-2 animate-bounce">
                                ✌️ Gesture Detected!
                            </div>
                        </div>
                    )}

                </div>
            </div>

            {/* Right: Session HUD only (Preview removed/simplified since it's now main view) */}
            <div className="w-full landscape:w-[350px] bg-[#03045e]/5 backdrop-blur-3xl border-t landscape:border-l landscape:border-t-0 border-[#03045e]/10 flex flex-col p-6 font-playful z-10">
                {/* Session HUD */}
                <div className="flex justify-between items-center mb-6">
                    <div className="flex items-center gap-3 bg-[#03045e]/10 px-5 py-2 rounded-2xl border border-[#03045e]/10 w-full justify-center">
                        <div className={`w-3 h-3 rounded-full ${timeLeft < 60 ? 'bg-red-500 animate-pulse' : 'bg-[#03045e]'}`} />
                        <span className="text-2xl font-black text-[#03045e] font-mono">{formatTime(timeLeft)}</span>
                    </div>
                </div>

                <div className="flex-1 flex flex-col">
                    <div className="mb-6 text-center">
                        <h3 className="font-bold text-[#03045e] uppercase tracking-widest text-sm mb-1">{selectedTemplate?.name}</h3>
                        <p className="text-xs text-[#03045e]/60">Slot {activeFrame !== null ? activeFrame + 1 : '-'} of {frameCount}</p>

                        <button
                            onClick={() => {
                                if (confirm('Ganti template? Foto yang sudah diambil akan hilang.')) {
                                    // Optional: resetFlow(); if we want to clear everything
                                    router.push('/packages');
                                }
                            }}
                            disabled={isProcessing}
                            className="mt-4 text-[10px] font-bold uppercase tracking-widest text-[#03045e]/50 hover:text-[#03045e] underline transition-colors"
                        >
                            Change Template
                        </button>
                    </div>

                    <div className="mt-auto space-y-3">
                        {/* Optional: Retake Last Button */}
                        {lastCapturedIndex !== null && !isProcessing && (
                            <motion.button
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                onClick={() => handleRetake(lastCapturedIndex)}
                                className="w-full py-3 rounded-2xl border-2 border-red-500/30 text-red-500 font-black text-xs uppercase tracking-widest hover:bg-red-50 transition-all flex items-center justify-center gap-2"
                            >
                                <RotateCcw size={14} /> Retake Last Photo
                            </motion.button>
                        )}

                        {/* Manual Trigger */}
                        <button
                            onClick={() => handleCapture()}
                            disabled={activeFrame === null || countdown !== null || !cameraReady || isCoolingDown || isRecording}
                            className={`w-full py-6 rounded-[2rem] font-black text-xl uppercase tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 ${(activeFrame === null || isCoolingDown)
                                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                : 'bg-[#03045e] text-[#B8FB3C] hover:scale-[1.02] shadow-[#03045e]/30'
                                }`}
                        >
                            {isCoolingDown ? 'Wait...' : <><Camera size={24} /> SNAP PHOTO</>}
                        </button>

                        <button
                            onClick={() => {
                                const allCaptured = Array.from({ length: frameCount }).every((_, i) => capturedPhotos[i]);
                                if (allCaptured) {
                                    setShowFilterPanel(true);
                                } else {
                                    handleFinish();
                                }
                            }}
                            disabled={isProcessing || Object.keys(capturedPhotos).length === 0}
                            className="w-full py-3 text-center rounded-2xl border border-[#03045e]/50 text-[#03045e] font-black text-sm uppercase tracking-widest hover:bg-[#03045e]/10 transition-all disabled:bg-gray-200 disabled:text-gray-400"
                        >
                            {isProcessing ? 'Processing...' : Object.keys(capturedPhotos).length === frameCount ? 'EDIT FILTERS →' : 'Skip to Finish'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Flash Overlay */}
            {flash && <div className="absolute inset-0 bg-white z-[60] animate-out fade-out duration-1000" />}

            {/* Filter Editing Panel */}
            <AnimatePresence>
                {showFilterPanel && (
                    <motion.div
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ type: "spring", damping: 25, stiffness: 200 }}
                        className="absolute right-0 top-0 bottom-0 w-full landscape:w-[500px] bg-white z-[70] shadow-2xl overflow-hidden flex flex-col"
                    >
                        <div className="p-8 bg-[#B8FB3C] shrink-0">
                            <h2 className="text-3xl font-heading text-[#03045e] uppercase">Edit Filters</h2>
                            <p className="text-sm text-[#03045e]/60 mt-1">Adjust each photo before processing</p>
                        </div>

                        {/* Photo Grid */}
                        <div className="p-6 grid grid-cols-3 gap-4 shrink-0 overflow-x-auto border-b">
                            {Array.from({ length: frameCount }).map((_, i) => (
                                <button
                                    key={i}
                                    onClick={() => setSelectedPhotoForFilter(i)}
                                    className={`aspect-square rounded-2xl overflow-hidden border-4 transition-all ${selectedPhotoForFilter === i ? 'border-[#B8FB3C] scale-105 shadow-lg' : 'border-gray-200'
                                        }`}
                                >
                                    {capturedPhotos[i] ? (
                                        <img
                                            src={capturedPhotos[i]}
                                            className="w-full h-full object-cover transition-all duration-300"
                                            style={getFilterStyle(i)}
                                            alt={`Photo ${i + 1}`}
                                        />
                                    ) : (
                                        <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-300 font-bold text-2xl">
                                            {i + 1}
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>

                        {/* Filter Controls */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-6">
                            {/* Main Preview Image */}
                            <div className="aspect-[4/3] w-full bg-gray-100 rounded-3xl overflow-hidden shadow-inner border-4 border-white">
                                {capturedPhotos[selectedPhotoForFilter] ? (
                                    <img
                                        src={capturedPhotos[selectedPhotoForFilter]}
                                        className="w-full h-full object-cover transition-all duration-300"
                                        style={getFilterStyle(selectedPhotoForFilter)}
                                        alt="Preview"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-gray-400 font-heading uppercase tracking-widest">
                                        No Photo
                                    </div>
                                )}
                            </div>

                            <div className="bg-gray-50 rounded-2xl p-6 space-y-6">
                                {/* Grayscale Toggle */}
                                <div className="flex gap-2 p-1.5 bg-[#03045e]/5 rounded-2xl">
                                    <button
                                        onClick={() => {
                                            setLocalPhotoFilters(prev => ({
                                                ...prev,
                                                [selectedPhotoForFilter]: {
                                                    brightness: prev[selectedPhotoForFilter]?.brightness || 100,
                                                    contrast: prev[selectedPhotoForFilter]?.contrast || 100,
                                                    grayscale: false
                                                }
                                            }));
                                        }}
                                        className={`flex-1 py-3 rounded-xl font-black text-xs transition-all uppercase tracking-widest ${!photoFilters[selectedPhotoForFilter]?.grayscale
                                            ? 'bg-[#03045e] text-[#B8FB3C] shadow-lg'
                                            : 'text-[#03045e]/40 hover:bg-[#03045e]/5'
                                            }`}
                                    >
                                        Color
                                    </button>
                                    <button
                                        onClick={() => {
                                            setLocalPhotoFilters(prev => ({
                                                ...prev,
                                                [selectedPhotoForFilter]: {
                                                    brightness: prev[selectedPhotoForFilter]?.brightness || 100,
                                                    contrast: prev[selectedPhotoForFilter]?.contrast || 100,
                                                    grayscale: true
                                                }
                                            }));
                                        }}
                                        className={`flex-1 py-3 rounded-xl font-black text-xs transition-all uppercase tracking-widest ${photoFilters[selectedPhotoForFilter]?.grayscale
                                            ? 'bg-[#03045e] text-[#B8FB3C] shadow-lg'
                                            : 'text-[#03045e]/40 hover:bg-[#03045e]/5'
                                            }`}
                                    >
                                        B&W
                                    </button>
                                </div>

                                {/* Brightness Slider */}
                                <div className="space-y-2">
                                    <div className="flex justify-between text-[10px] font-black text-[#03045e] tracking-widest uppercase">
                                        <span>Brightness</span>
                                        <span className="bg-[#03045e]/10 px-2 py-0.5 rounded text-[9px]">
                                            {photoFilters[selectedPhotoForFilter]?.brightness || 100}%
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="200"
                                        value={photoFilters[selectedPhotoForFilter]?.brightness || 100}
                                        onChange={(e) => {
                                            const value = Number(e.target.value);
                                            setLocalPhotoFilters(prev => ({
                                                ...prev,
                                                [selectedPhotoForFilter]: {
                                                    brightness: value,
                                                    contrast: prev[selectedPhotoForFilter]?.contrast || 100,
                                                    grayscale: prev[selectedPhotoForFilter]?.grayscale || false
                                                }
                                            }));
                                        }}
                                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#03045e]"
                                    />
                                </div>

                                {/* Contrast Slider */}
                                <div className="space-y-2">
                                    <div className="flex justify-between text-[10px] font-black text-[#03045e] tracking-widest uppercase">
                                        <span>Contrast</span>
                                        <span className="bg-[#03045e]/10 px-2 py-0.5 rounded text-[9px]">
                                            {photoFilters[selectedPhotoForFilter]?.contrast || 100}%
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="200"
                                        value={photoFilters[selectedPhotoForFilter]?.contrast || 100}
                                        onChange={(e) => {
                                            const value = Number(e.target.value);
                                            setLocalPhotoFilters(prev => ({
                                                ...prev,
                                                [selectedPhotoForFilter]: {
                                                    brightness: prev[selectedPhotoForFilter]?.brightness || 100,
                                                    contrast: value,
                                                    grayscale: prev[selectedPhotoForFilter]?.grayscale || false
                                                }
                                            }));
                                        }}
                                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#03045e]"
                                    />
                                </div>

                                {/* Reset Button */}
                                <button
                                    onClick={() => {
                                        setLocalPhotoFilters(prev => {
                                            const updated = { ...prev };
                                            delete updated[selectedPhotoForFilter];
                                            return updated;
                                        });
                                    }}
                                    className="w-full py-2 text-xs font-bold text-[#03045e]/50 hover:text-red-500 transition-colors uppercase tracking-widest"
                                >
                                    Reset Filters
                                </button>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="p-6 bg-white border-t shrink-0 space-y-3">
                            <button
                                onClick={handleFinish}
                                className="w-full py-5 bg-[#03045e] text-[#B8FB3C] rounded-[2rem] font-black text-lg uppercase tracking-widest hover:scale-[1.02] transition-transform shadow-xl"
                            >
                                Continue to Edit
                            </button>
                            <button
                                onClick={() => setShowFilterPanel(false)}
                                className="w-full py-3 text-[#03045e]/60 text-sm font-bold uppercase tracking-widest hover:text-[#03045e]"
                            >
                                Back to Photos
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Auto-Finish Info */}
            <AnimatePresence>
                {isProcessing && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 z-[100] bg-[#B8FB3C] flex flex-col items-center justify-center text-center p-20"
                    >
                        <div className="relative mb-10">
                            <div className="w-40 h-40 border-8 border-[#03045e]/20 rounded-full" />
                            <div
                                className="absolute inset-0 w-40 h-40 border-8 border-[#03045e] border-t-transparent rounded-full animate-spin"
                                style={{
                                    borderTopColor: '#03045e',
                                    clipPath: `inset(0 0 0 0)` // Placeholder for more complex ring if needed
                                }}
                            />
                            <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-2xl font-black text-[#03045e]">{renderingProgress}%</span>
                            </div>
                        </div>
                        <h2 className="text-7xl font-heading text-[#03045e] mb-6">MOMENT SAVED!</h2>
                        <p className="text-2xl text-[#03045e]/50 font-playful">Developing your memories, please wait...</p>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
