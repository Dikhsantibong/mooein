'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useFlow, PlacedSticker } from '../context/FlowContext';
import { Button } from '@/app/components/ui/Button';
import { ArrowRight, Undo, Smile, X, Trash2, RotateCw, Pen, Palette } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Sticker {
    id: number;
    name: string;
    image_url: string;
    category: string;
}

export default function EditPage() {
    const router = useRouter();
    const { processedPhoto, setProcessedPhoto, completeSession, sessionId, recordedVideo, recordedGif, capturedBursts, selectedTemplate, config } = useFlow();

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Drawing State
    const [isDrawing, setIsDrawing] = useState(false);
    const [color, setColor] = useState('#03045e');
    const [brushSize, setBrushSize] = useState(5);
    const [isSaving, setIsSaving] = useState(false);

    // Sticker State
    const [stickersList, setStickersList] = useState<Sticker[]>(() => {
        if (typeof window !== 'undefined') {
            const cached = localStorage.getItem('stickers_cache');
            if (cached) {
                try { return JSON.parse(cached); } catch(e) {}
            }
        }
        return [];
    });
    
    const [placedStickers, setPlacedStickers] = useState<PlacedSticker[]>([]);
    const [activeStickerId, setActiveStickerId] = useState<string | null>(null);
    const [showStickerPanel, setShowStickerPanel] = useState(false);
    
    const [isLoadingStickers, setIsLoadingStickers] = useState(() => {
        if (typeof window !== 'undefined') {
            return !localStorage.getItem('stickers_cache');
        }
        return false;
    });

    // Categories
    const [activeCategory, setActiveCategory] = useState<string>('All');
    const categories = ['All', ...Array.from(new Set(stickersList.map(s => s.category))).filter(Boolean)];
    const filteredStickers = activeCategory === 'All'
        ? stickersList
        : stickersList.filter(s => s.category === activeCategory);

    // History for Undo
    const [history, setHistory] = useState<ImageData[]>([]);

    const originalImageRef = useRef<HTMLImageElement | null>(null);

    // Redirect if no photo
    useEffect(() => {
        if (!processedPhoto) {
            router.replace('/');
            return;
        }
    }, [processedPhoto, router]);

    // Load processed photo onto canvas
    useEffect(() => {
        if (processedPhoto) {
            const img = new Image();
            img.src = processedPhoto;
            img.onload = () => {
                originalImageRef.current = img;
                const canvas = canvasRef.current;
                if (canvas) {
                    canvas.width = img.width;
                    canvas.height = img.height;
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        ctx.drawImage(img, 0, 0);
                        saveHistory();
                    }
                }
            };
        }
    }, [processedPhoto]);

    const saveHistory = () => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
            try {
                const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
                setHistory(prev => [...prev.slice(-10), data]);
            } catch (e) {
                console.error("Save history failed", e);
            }
        }
    };

    // Fetch Stickers
    useEffect(() => {
        if (!config) return;

        const CACHE_KEY = 'stickers_cache';
        const cachedData = localStorage.getItem(CACHE_KEY);

        const fetchStickers = async () => {
            if (!cachedData) setIsLoadingStickers(true);
            try {
                const res = await fetch(`${config.apiUrl}/api/stickers`, {
                    headers: {
                        'Authorization': `Bearer ${config.token}`,
                        'X-Machine-Token': config.token
                    }
                });
                const json = await res.json();
                if (json.status === 'success') {
                    const newDataString = JSON.stringify(json.data);
                    if (newDataString !== cachedData) {
                        setStickersList(json.data);
                        localStorage.setItem(CACHE_KEY, newDataString);
                    }
                }
            } catch (err) {
                console.error("Failed to fetch stickers:", err);
            } finally {
                setIsLoadingStickers(false);
            }
        };
        fetchStickers();
    }, [config]);

    const addSticker = (sticker: Sticker) => {
        const newSticker: PlacedSticker = {
            id: Math.random().toString(36).substr(2, 9),
            stickerId: sticker.id,
            url: sticker.image_url,
            x: 50,
            y: 50,
            scale: 1,
            rotation: 0
        };
        setPlacedStickers(prev => [...prev, newSticker]);
        setActiveStickerId(newSticker.id);
        setShowStickerPanel(false);
    };

    const removeSticker = (id: string) => {
        setPlacedStickers(prev => prev.filter(s => s.id !== id));
        if (activeStickerId === id) setActiveStickerId(null);
    };

    const handleUndo = () => {
        if (history.length <= 1) return;
        const newHistory = [...history];
        newHistory.pop();
        const prevState = newHistory[newHistory.length - 1];
        setHistory(newHistory);

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx && prevState) {
            ctx.putImageData(prevState, 0, 0);
        }
    };

    // Drawing
    const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        setIsDrawing(true);
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        const rect = canvas.getBoundingClientRect();
        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

        const x = (clientX - rect.left) * (canvas.width / rect.width);
        const y = (clientY - rect.top) * (canvas.height / rect.height);

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.lineWidth = brushSize * (canvas.width / 1000);
    };

    const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        if (!isDrawing) return;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        const rect = canvas.getBoundingClientRect();
        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX || 0;
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY || 0;

        const x = (clientX - rect.left) * (canvas.width / rect.width);
        const y = (clientY - rect.top) * (canvas.height / rect.height);

        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const stopDrawing = () => {
        if (isDrawing) {
            setIsDrawing(false);
            saveHistory();
        }
    };

    // Drag & Resize/Rotate Logic
    const [draggingStickerId, setDraggingStickerId] = useState<string | null>(null);
    const [resizingStickerId, setResizingStickerId] = useState<string | null>(null);
    const [rotatingStickerId, setRotatingStickerId] = useState<string | null>(null);

    const handlePointerDown = (e: React.PointerEvent, id: string) => {
        e.stopPropagation();
        e.preventDefault();
        setActiveStickerId(id);
        setDraggingStickerId(id);
        (e.target as Element).setPointerCapture(e.pointerId);
    };

    const handleResizeStart = (e: React.PointerEvent, id: string) => {
        e.stopPropagation();
        e.preventDefault();
        setResizingStickerId(id);
        setActiveStickerId(id);
        (e.target as Element).setPointerCapture(e.pointerId);
    };

    const handleRotationStart = (e: React.PointerEvent, id: string) => {
        e.stopPropagation();
        e.preventDefault();
        setRotatingStickerId(id);
        setActiveStickerId(id);
        (e.target as Element).setPointerCapture(e.pointerId);
    };

    const onContainerPointerMove = (e: React.PointerEvent) => {
        const container = containerRef.current;
        if (!container) return;
        e.preventDefault();

        const rect = container.getBoundingClientRect();

        if (draggingStickerId) {
            let x = ((e.clientX - rect.left) / rect.width) * 100;
            let y = ((e.clientY - rect.top) / rect.height) * 100;

            setPlacedStickers(prev => prev.map(s =>
                s.id === draggingStickerId ? { ...s, x, y } : s
            ));
        } else if (resizingStickerId) {
            const sticker = placedStickers.find(s => s.id === resizingStickerId);
            if (sticker) {
                const stickerCenterX = (sticker.x / 100) * rect.width;
                const stickerCenterY = (sticker.y / 100) * rect.height;
                const ptrX = e.clientX - rect.left;
                const ptrY = e.clientY - rect.top;

                const dist = Math.sqrt(Math.pow(ptrX - stickerCenterX, 2) + Math.pow(ptrY - stickerCenterY, 2));
                const baseRadius = 75;

                let newScale = dist / baseRadius;
                if (newScale < 0.2) newScale = 0.2;
                if (newScale > 5) newScale = 5;

                setPlacedStickers(prev => prev.map(s =>
                    s.id === resizingStickerId ? { ...s, scale: newScale } : s
                ));
            }
        } else if (rotatingStickerId) {
            const sticker = placedStickers.find(s => s.id === rotatingStickerId);
            if (sticker) {
                const stickerCenterX = (sticker.x / 100) * rect.width;
                const stickerCenterY = (sticker.y / 100) * rect.height;
                const ptrX = e.clientX - rect.left;
                const ptrY = e.clientY - rect.top;

                const angleRad = Math.atan2(ptrY - stickerCenterY, ptrX - stickerCenterX);
                let angleDeg = (angleRad * 180) / Math.PI;
                angleDeg += 90;

                setPlacedStickers(prev => prev.map(s =>
                    s.id === rotatingStickerId ? { ...s, rotation: angleDeg } : s
                ));
            }
        }
    };

    const onContainerPointerUp = () => {
        setDraggingStickerId(null);
        setResizingStickerId(null);
        setRotatingStickerId(null);
    };

    // Final Save
    const handleDone = async () => {
        if (isSaving) return;
        setIsSaving(true);
        setActiveStickerId(null);

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        // Burn stickers onto canvas
        if (placedStickers.length > 0) {
            try {
                const loadSticker = async (s: PlacedSticker) => {
                    return new Promise<{ img: HTMLImageElement, s: PlacedSticker } | null>(async (resolve) => {
                        try {
                            const base64 = await window.electronAPI.fetchSticker(s.url);
                            if (!base64) {
                                resolve(null);
                                return;
                            }

                            const img = new Image();
                            img.onload = () => resolve({ img, s });
                            img.onerror = () => resolve(null);
                            img.src = base64;
                        } catch (err) {
                            resolve(null);
                        }
                    });
                };

                const loadedResults = await Promise.all(placedStickers.map(loadSticker));
                const loadedImages = loadedResults.filter((r): r is { img: HTMLImageElement, s: PlacedSticker } => r !== null);

                loadedImages.forEach(({ img, s }) => {
                    const containerWidth = containerRef.current?.offsetWidth || canvas.width;
                    const containerHeight = containerRef.current?.offsetHeight || canvas.height;

                    const x = (s.x / 100) * canvas.width;
                    const y = (s.y / 100) * canvas.height;

                    const baseCssWidth = 150;
                    const paramScale = canvas.width / containerWidth;

                    const finalWidth = baseCssWidth * s.scale * paramScale;
                    const finalHeight = (baseCssWidth * (img.height / img.width)) * s.scale * paramScale;

                    ctx.save();
                    ctx.translate(x, y);
                    ctx.rotate((s.rotation * Math.PI) / 180);
                    ctx.drawImage(img, -finalWidth / 2, -finalHeight / 2, finalWidth, finalHeight);
                    ctx.restore();
                });
            } catch (err) {
                console.error("Error burning stickers:", err);
            }
        }

        const finalImageBase64 = canvas.toDataURL('image/png');
        setProcessedPhoto(finalImageBase64);

        try {
            // Start background upload
            if (sessionId) {
                console.log('[EditPage] Starting session upload in background...');
                completeSession(finalImageBase64, recordedVideo, recordedGif);
            }

            // Navigate immediately
            router.push('/result');
        } catch (err) {
            console.error('Failed to start session upload:', err);
            setIsSaving(false);
        }
    };

    return (
        <div className="h-screen w-screen bg-[#B8FB3C] overflow-hidden flex flex-col landscape:flex-row relative font-playful">
            {/* Left: Canvas Area */}
            <div
                className="flex-[1.5] flex items-center justify-center p-4 landscape:p-8 bg-black/5 min-h-0 relative select-none"
                onPointerMove={onContainerPointerMove}
                onPointerUp={onContainerPointerUp}
                onPointerLeave={onContainerPointerUp}
            >
                <div
                    ref={containerRef}
                    className="relative shadow-2xl rounded-xl overflow-hidden touch-none bg-white"
                    style={{
                        maxHeight: '90%',
                        maxWidth: '95%',
                        aspectRatio: originalImageRef.current ? `${originalImageRef.current.width}/${originalImageRef.current.height}` : 'auto'
                    }}
                >
                    <canvas
                        ref={canvasRef}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing}
                        onTouchMove={draw}
                        onTouchEnd={stopDrawing}
                        className="w-full h-full cursor-crosshair touch-none block"
                    />

                    {/* Sticker Overlay Layer */}
                    {!isSaving && placedStickers.map((sticker) => (
                        <div
                            key={sticker.id}
                            onPointerDown={(e) => {
                                if ((e.target as HTMLElement).dataset.handle !== 'resize') {
                                    handlePointerDown(e, sticker.id);
                                }
                            }}
                            className={`absolute z-10 w-[150px] cursor-move ${activeStickerId === sticker.id ? 'ring-2 ring-[#03045e] ring-dashed p-1' : ''}`}
                            style={{
                                position: 'absolute',
                                left: `${sticker.x}%`,
                                top: `${sticker.y}%`,
                                transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg) scale(${sticker.scale})`,
                                touchAction: 'none'
                            }}
                        >
                            <img
                                src={sticker.url}
                                alt="sticker"
                                className="w-full h-full object-contain pointer-events-none drop-shadow-md select-none"
                                draggable={false}
                            />

                            {activeStickerId === sticker.id && (
                                <>
                                    <button
                                        onPointerDown={(e) => {
                                            e.stopPropagation();
                                            removeSticker(sticker.id);
                                            setDraggingStickerId(null);
                                        }}
                                        className="absolute -top-3 -right-3 bg-red-500 text-white rounded-full p-1.5 shadow-md hover:bg-red-600 transition-colors z-50 cursor-pointer"
                                    >
                                        <X size={14} />
                                    </button>

                                    <div
                                        className="absolute -top-10 left-1/2 -translate-x-1/2 bg-[#B8FB3C] text-[#03045e] rounded-full p-2 shadow-md cursor-grab active:cursor-grabbing z-50 flex items-center justify-center border-2 border-[#03045e]"
                                        onPointerDown={(e) => handleRotationStart(e, sticker.id)}
                                    >
                                        <RotateCw size={16} />
                                    </div>

                                    <div
                                        className="absolute -bottom-4 -right-4 bg-[#03045e] text-white rounded-full p-2 shadow-md cursor-nwse-resize z-50 flex items-center justify-center"
                                        data-handle="resize"
                                        onPointerDown={(e) => handleResizeStart(e, sticker.id)}
                                    >
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                            <polyline points="15 3 21 3 21 9"></polyline>
                                            <polyline points="9 21 3 21 3 15"></polyline>
                                            <line x1="21" y1="3" x2="14" y2="10"></line>
                                            <line x1="3" y1="21" x2="10" y2="14"></line>
                                        </svg>
                                    </div>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {/* Right: Toolbar */}
            <div className="w-full landscape:w-[450px] bg-white border-t landscape:border-l landscape:border-t-0 flex flex-col z-20 shadow-2xl">
                {/* Header */}
                <div className="p-6 pb-2 text-center shrink-0">
                    <h2 className="text-4xl font-heading text-[#03045e] uppercase tracking-tight">Add Stickers</h2>
                    <p className="text-sm text-[#03045e]/60 mt-1">Filters already applied!</p>
                </div>

                {/* Scrollable Toolbox */}
                <div className="flex-1 overflow-y-auto p-6 pt-2 space-y-6 no-scrollbar">
                    {/* Tools */}
                    <div className="space-y-4">
                        <label className="text-[10px] font-black text-[#03045e]/40 uppercase tracking-[0.2em] px-2">Tools</label>

                        <div className="grid grid-cols-2 gap-3">
                            <Button
                                variant="outline"
                                onClick={() => { setShowStickerPanel(true); }}
                                leftIcon={<Smile className="w-4 h-4" />}
                                className="rounded-[1.5rem] h-14 font-black"
                            >
                                STICKER
                            </Button>
                            <Button
                                variant="outline"
                                onClick={handleUndo}
                                leftIcon={<Undo className="w-4 h-4" />}
                                className="rounded-[1.5rem] h-14 font-black bg-gray-50"
                            >
                                UNDO
                            </Button>
                            {activeStickerId && (
                                <Button
                                    variant="outline"
                                    onClick={() => removeSticker(activeStickerId!)}
                                    className="rounded-[1.5rem] h-14 font-black text-red-500 border-red-100 bg-red-50 hover:bg-red-100"
                                    leftIcon={<Trash2 className="w-4 h-4" />}
                                >
                                    TRASH
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Drawing Tools */}
                    <div className="space-y-4">
                        <label className="text-[10px] font-black text-[#03045e]/40 uppercase tracking-[0.2em] px-2">Draw</label>

                        <div className="bg-gray-50 rounded-2xl p-4 space-y-4">
                            {/* Color Picker */}
                            <div className="space-y-2">
                                <div className="text-[10px] font-black text-[#03045e] tracking-widest uppercase">Pen Color</div>
                                <div className="flex gap-2 flex-wrap">
                                    {['#03045e', '#e63946', '#f77f00', '#06d6a0', '#118ab2', '#8338ec', '#ffffff'].map((c) => (
                                        <button
                                            key={c}
                                            onClick={() => setColor(c)}
                                            className={`w-10 h-10 rounded-full transition-all ${color === c ? 'ring-4 ring-[#B8FB3C] scale-110' : 'hover:scale-105'
                                                }`}
                                            style={{ backgroundColor: c, border: c === '#ffffff' ? '2px solid #ddd' : 'none' }}
                                        />
                                    ))}
                                </div>
                            </div>

                            {/* Brush Size */}
                            <div className="space-y-2">
                                <div className="flex justify-between text-[10px] font-black text-[#03045e] tracking-widest uppercase">
                                    <span>Brush Size</span>
                                    <span className="bg-[#03045e]/10 px-2 py-0.5 rounded text-[9px]">{brushSize}px</span>
                                </div>
                                <input
                                    type="range"
                                    min="1"
                                    max="20"
                                    value={brushSize}
                                    onChange={(e) => setBrushSize(Number(e.target.value))}
                                    className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#03045e]"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sticker Panel */}
                <AnimatePresence>
                    {showStickerPanel && (
                        <motion.div
                            initial={{ y: "100%" }}
                            animate={{ y: 0 }}
                            exit={{ y: "100%" }}
                            className="absolute inset-x-0 bottom-0 top-[20%] bg-white rounded-t-[3rem] shadow-[0_-20px_50px_rgba(0,0,0,0.1)] z-50 flex flex-col overflow-hidden border-t-4 border-[#B8FB3C]"
                        >
                            <div className="p-8 pb-4 flex justify-between items-center shrink-0">
                                <div>
                                    <h3 className="text-2xl font-heading text-[#03045e]">Stickers</h3>
                                    <p className="text-[10px] font-black text-[#03045e]/40 uppercase tracking-widest">Pick your vibe</p>
                                </div>
                                <button
                                    onClick={() => setShowStickerPanel(false)}
                                    className="bg-gray-100 text-[#03045e] p-3 rounded-full hover:bg-gray-200"
                                >
                                    <X size={24} />
                                </button>
                            </div>

                            <div className="px-8 flex gap-3 overflow-x-auto no-scrollbar shrink-0 py-2">
                                {categories.map((cat) => (
                                    <button
                                        key={cat}
                                        onClick={() => setActiveCategory(cat)}
                                        className={`px-6 py-2 rounded-full text-[10px] font-black uppercase tracking-wider transition-all shadow-sm ${activeCategory === cat
                                            ? 'bg-[#03045e] text-[#B8FB3C] scale-110'
                                            : 'bg-gray-50 text-[#03045e]/40 hover:bg-gray-100 hover:text-[#03045e]'
                                            }`}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>

                            {isLoadingStickers ? (
                                <div className="flex-1 flex items-center justify-center text-[#03045e]/30 font-black animate-pulse uppercase tracking-[0.5em]">Loading...</div>
                            ) : (
                                <div className="flex-1 overflow-y-auto p-8 grid grid-cols-3 gap-6 no-scrollbar">
                                    {filteredStickers.map(s => (
                                        <button
                                            key={s.id}
                                            onClick={() => addSticker(s)}
                                            className="aspect-square bg-gray-50 rounded-[2rem] p-4 hover:bg-[#B8FB3C]/10 hover:scale-[1.05] transition-all group relative border border-gray-100"
                                        >
                                            <img src={s.image_url} alt={s.name} className="w-full h-full object-contain filter drop-shadow-sm group-hover:drop-shadow-lg" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Footer - Final Action */}
                <div className="p-6 shrink-0 bg-white shadow-[0_-10px_30px_rgba(0,0,0,0.05)]">
                    <Button
                        onClick={handleDone}
                        isLoading={isSaving}
                        size="xl"
                        className="w-full h-20 text-2xl font-black bg-[#03045e] text-[#B8FB3C] rounded-[2rem] shadow-xl hover:scale-[1.02] transition-transform flex items-center justify-center gap-4"
                    >
                        DONE <ArrowRight className="w-8 h-8" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
