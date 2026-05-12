'use client';

import { useRouter } from 'next/navigation';
import { useFlow } from '../context/FlowContext';
import { useState, useEffect } from 'react';
import { Button } from '@/app/components/ui/Button';
import { Card } from '@/app/components/ui/Card';
import { Printer, Download, Home, Share2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function ResultPage() {
    const router = useRouter();
    const { processedPhoto, cleanProcessedPhoto, sessionId, capturedPhotos, capturedVideos, selectedTemplate, resetFlow, transactionId, placedStickers, machineDetail, downloadToken, isUploadComplete, recordedGif, config } = useFlow();

    // Debug
    useEffect(() => {
        console.log('[ResultPage] Loaded. Captured Videos:', Object.keys(capturedVideos).length);
        console.log('[ResultPage] Selected Template:', selectedTemplate?.name);
    }, [capturedVideos, selectedTemplate]);

    const [isPrinting, setIsPrinting] = useState(false);
    const [previewMode, setPreviewMode] = useState<'static' | 'live' | 'gif'>('static');
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isUpdatingQuantity, setIsUpdatingQuantity] = useState(false);

    const [templateDimensions, setTemplateDimensions] = useState<{ width: number, height: number } | null>(null);

    // Fetch Template Dimensions for Percent Calculation
    useEffect(() => {
        if (selectedTemplate?.template_image) {
            const img = new Image();
            img.src = selectedTemplate.template_image;
            img.onload = () => {
                setTemplateDimensions({ width: img.naturalWidth, height: img.naturalHeight });
                console.log('[ResultPage] Template Dims:', img.naturalWidth, img.naturalHeight);
            };
        }
    }, [selectedTemplate]);

    const [printQuantity, setPrintQuantity] = useState(1);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [isPaymentVerifying, setIsPaymentVerifying] = useState(false);
    const [transactionData, setTransactionData] = useState<{ transactionId: string, orderId: string, qrImage: string } | null>(null);
    const isFreeMode = machineDetail?.is_free === true && machineDetail?.payment_required === false;

    // Upload Progress Listener — uses per-session channel to avoid collision
    useEffect(() => {
        const handleProgress = (_: any, progress: number) => {
            if (progress >= 0) {
                setUploadProgress(progress);
            }
        };

        // Per-session progress channel (queue-based system)
        if (sessionId) {
            window.electronAPI.on(`session:upload-progress:${sessionId}`, handleProgress);
        }
        // Legacy global channel (backward compatibility)
        window.electronAPI.on('session:upload-progress', handleProgress);

        return () => {
            if (sessionId) {
                window.electronAPI.off(`session:upload-progress:${sessionId}`, handleProgress);
            }
            window.electronAPI.off('session:upload-progress', handleProgress);
        };
    }, [sessionId]);

    // Config: 10k per extra copy, or 0 if free mode
    const extraPrintCost = isFreeMode ? 0 : (machineDetail?.additional_print_cost || 10000);

    const incrementQuantity = () => setPrintQuantity(q => Math.min(q + 1, 10)); // Increased to 10 for free mode if they want more
    const decrementQuantity = () => setPrintQuantity(q => Math.max(q - 1, 1));

    const totalCost = (printQuantity - 1) * extraPrintCost;

    // Use the official public download route
    // If downloadToken (from upload response) exists, use that.
    // Fallback to sessionId-based URL if token is missing (legacy or fail safe)
    const galleryUrl = downloadToken
        ? `${config?.apiUrl || 'http://127.0.0.1:8000'}/gallery/${downloadToken}`
        : `${config?.apiUrl || 'http://127.0.0.1:8000'}/photo-sessions/${sessionId || 'temp'}/download`;

    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(galleryUrl)}`;

    const confirmPrint = async () => {
        if (!processedPhoto || !sessionId) return;

        // If extra copies are needed, check if we need payment
        if (printQuantity > 1) {
            if (isFreeMode) {
                // In free mode, just update quantity and print
                try {
                    // Fire and forget quantity update in background -> now tracked
                    setIsUpdatingQuantity(true);
                    setUploadProgress(0);
                    await window.electronAPI.setPrintQuantity(sessionId, printQuantity);
                    setIsUpdatingQuantity(false);
                    await executePrint();
                } catch (err) {
                    console.error("Failed to set print quantity in free mode:", err);
                    alert("Gagal memproses jumlah print. Silakan coba lagi.");
                }
            } else {
                // Paid mode: Create real transaction
                setIsPrinting(true);
                try {
                    const res = await window.electronAPI.createTransaction(totalCost, 'QRIS');
                    if (res.error) {
                        alert(`Gagal membuat pembayaran: ${res.message}`);
                        setIsPrinting(false);
                        return;
                    }

                    setTransactionData({
                        transactionId: res.transactionId,
                        orderId: res.orderId || res.transactionId,
                        qrImage: res.paymentData?.qrImage || ''
                    });
                    setShowPaymentModal(true);
                } catch (err) {
                    console.error("Failed to create print transaction:", err);
                    alert("Terjadi kesalahan teknis saat membuat pembayaran.");
                }
                setIsPrinting(false);
            }
            return;
        }

        // If single copy (free/included), print directly
        await executePrint();
    };

    const handlePaymentSuccess = async () => {
        if (!sessionId || !transactionData) return;

        setIsPaymentVerifying(true);
        try {
            // Since we are using a static QRIS image, we proceed once user confirms payment
            console.log('[ResultPage] Static QRIS used, proceeding after manual confirmation');

            // Update quantity on backend with the orderId for traceability
            setIsUpdatingQuantity(true);
            setUploadProgress(0);
            await window.electronAPI.setPrintQuantity(sessionId, printQuantity, transactionData.orderId);
            setIsUpdatingQuantity(false);

            setShowPaymentModal(false);
            setTransactionData(null);
            await executePrint();
        } catch (err) {
            console.error("Failed to process payment confirmation:", err);
            alert("Terjadi kesalahan teknis saat memproses konfirmasi.");
        }
        setIsPaymentVerifying(false);
    };

    const executePrint = async () => {
        setIsPrinting(true);
        try {
            // Print Loop based on quantity
            for (let i = 0; i < printQuantity; i++) {
                console.log(`Printing copy ${i + 1} of ${printQuantity}`);
                await window.electronAPI.printImage(processedPhoto!);
                // Small delay between prints to prevent buffer overflow if needed
                if (i < printQuantity - 1) await new Promise(r => setTimeout(r, 1000));
            }
        } catch (err) {
            console.error("Printing failed:", err);
        }
        setTimeout(() => setIsPrinting(false), 3000);
    };

    const handleFinish = () => {
        resetFlow();
        router.replace('/');
    };

    return (
        <div className="h-screen w-screen flex flex-col landscape:flex-row bg-[#B8FB3C] overflow-hidden font-playful relative">
            {/* ... Payment Modal ... */}
            <AnimatePresence>
                {showPaymentModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ scale: 0.9, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.9, y: 20 }}
                            className="bg-white rounded-2xl p-6 landscape:p-10 w-full max-w-lg text-center shadow-2xl"
                        >
                            <h3 className="text-2xl landscape:text-3xl font-black text-[#03045e] mb-2 uppercase">
                                Print Tambahan
                            </h3>
                            <p className="text-[#03045e]/60 mb-6">
                                Anda meminta <strong className="text-[#03045e]">{printQuantity} lembar</strong> print.
                                <br />
                                Biaya tambahan untuk {printQuantity - 1} lembar ekstra:
                            </p>

                            <div className="bg-[#B8FB3C]/20 p-4 rounded-xl mb-6 border border-[#B8FB3C]">
                                <span className="text-4xl landscape:text-5xl font-black text-[#03045e]">
                                    Rp{totalCost.toLocaleString('id-ID')}
                                </span>
                            </div>

                            <div className="mb-6 flex flex-col items-center">
                                <div className="p-4 bg-white border-2 border-[#03045e]/10 rounded-xl shadow-inner mb-4">
                                    <img src="/QRIS.jpeg" alt="QRIS Payment" className="w-48 h-48 landscape:w-56 landscape:h-56 object-contain" />
                                </div>
                                <p className="text-[10px] font-mono text-[#03045e]/40 mb-2">Order ID: {transactionData?.orderId}</p>
                            </div>

                            <p className="text-xs text-red-500 mb-6 italic">
                                *Silakan scan QRIS di atas untuk membayar, lalu klik tombol di bawah setelah berhasil.
                            </p>

                            <div className="flex gap-4 justify-center">
                                <Button
                                    onClick={() => { setShowPaymentModal(false); setTransactionData(null); }}
                                    variant="ghost"
                                    disabled={isPaymentVerifying}
                                >
                                    BATAL
                                </Button>
                                <Button
                                    onClick={handlePaymentSuccess}
                                    isLoading={isPaymentVerifying}
                                    className="bg-[#03045e] text-white hover:bg-[#03045e]/90"
                                >
                                    VERIFIKASI PEMBAYARAN
                                </Button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Left: Image Preview */}
            <motion.div
                initial={{ x: -100, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.8 }}
                className="w-full landscape:w-2/3 flex-1 landscape:h-full p-8 landscape:p-16 flex items-center justify-center relative bg-black/20 min-h-0"
            >
                {/* Background Decorations */}
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(3,4,94,0.1),transparent_70%)]" />

                <motion.div
                    key={previewMode}
                    initial={{ rotate: -5, scale: 0.9 }}
                    animate={{ rotate: 0, scale: 1 }}
                    className="relative z-10 p-2 bg-white shadow-[0_20px_50px_rgba(0,0,0,0.5)] rounded-sm inline-block max-h-full max-w-full overflow-hidden"
                >
                    {/* Container for Image + Overlay */}
                    <div className="relative inline-block max-h-[50vh] landscape:max-h-[85vh] w-auto">
                        {/* Base Static Image (The Strip) */}
                        {/* If Live Photo is active, use the Clean Photo (no burned stickers) so we don't duplicate with overlays */}
                        {/* If Static or GIF, use Processed Photo (with burned stickers) or show GIF player */}
                        {previewMode === 'gif' && recordedGif ? (
                            <video
                                src={recordedGif}
                                autoPlay
                                loop
                                muted
                                playsInline
                                className="block max-h-[50vh] landscape:max-h-[85vh] w-auto shadow-inner rounded-sm"
                            />
                        ) : (previewMode === 'live' && cleanProcessedPhoto) ? (
                            <img
                                src={cleanProcessedPhoto}
                                alt="Result Clean"
                                className="block max-h-[50vh] landscape:max-h-[85vh] w-auto shadow-inner"
                            />
                        ) : processedPhoto ? (
                            <img
                                src={processedPhoto}
                                alt="Result"
                                className="block max-h-[50vh] landscape:max-h-[85vh] w-auto shadow-inner"
                            />
                        ) : (
                            <div className="w-[300px] h-[400px] bg-gray-200 flex items-center justify-center text-gray-400">Processing...</div>
                        )}

                        {/* Live Photo Overlays */}
                        {previewMode === 'live' && (
                            <>
                                {/* Debug info (hidden in prod) */}
                                {/* <div className="absolute top-0 left-0 bg-red-500 z-50 text-xs">
                                    Overlays: {selectedTemplate?.frames?.length} | 
                                    Videos: {Object.keys(capturedVideos).length} |
                                    Dims: {templateDimensions?.width}x{templateDimensions?.height}
                                </div> */}

                                {/* Template Overlay (High Z-Index to cover GIFs) */}
                                {selectedTemplate?.template_image && (
                                    <img
                                        src={selectedTemplate.template_image}
                                        alt="Template Overlay"
                                        className="absolute inset-0 w-full h-full pointer-events-none z-[55]"
                                    />
                                )}

                                {selectedTemplate?.frames && templateDimensions && selectedTemplate.frames.map((frame, i) => {
                                    const gif = capturedVideos[i];
                                    if (!gif) return null;

                                    // Calculate CSS Percentages
                                    const left = (frame.x / templateDimensions.width) * 100;
                                    const top = (frame.y / templateDimensions.height) * 100;
                                    const width = (frame.width / templateDimensions.width) * 100;
                                    const height = (frame.height / templateDimensions.height) * 100;

                                    return (
                                        <div
                                            key={i}
                                            className="absolute overflow-hidden"
                                            style={{
                                                left: `${left}%`,
                                                top: `${top}%`,
                                                width: `${width}%`,
                                                height: `${height}%`,
                                                borderRadius: frame.shape === 'circle' ? '50%' : '0%',
                                                zIndex: 50, // High Z-Index
                                                pointerEvents: 'none'
                                            }}
                                        >
                                            <video
                                                src={gif}
                                                autoPlay
                                                loop
                                                muted
                                                playsInline
                                                className="w-full h-full object-cover"
                                                style={{ borderRadius: frame.shape === 'circle' ? '50%' : '0%' }}
                                            />
                                        </div>
                                    );
                                })}

                                {/* Sticker Overlay for Live Photo - Re-render since GIFs cover the burned ones */}
                                {placedStickers.map((sticker) => (
                                    <div
                                        key={sticker.id}
                                        className="absolute z-[60]" // Higher than Live Photo
                                        style={{
                                            position: 'absolute',
                                            left: `${sticker.x}%`,
                                            top: `${sticker.y}%`,
                                            width: '150px', // Base width matching Edit Page
                                            // Note: Scale might look different if parent container size differs from canvas
                                            // The EditPage container is constrained by max-h-85vh. 
                                            // Here, the parent is also max-h-85vh.
                                            // We use transform directly.
                                            transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg) scale(${sticker.scale})`,
                                            pointerEvents: 'none'
                                        }}
                                    >
                                        <img
                                            src={sticker.url}
                                            alt="sticker"
                                            className="w-full h-full object-contain"
                                        />
                                    </div>
                                ))}

                                <div className="absolute top-4 right-4 bg-[#FF0000] text-white text-xs font-black px-3 py-1 rounded-full animate-pulse z-[70] shadow-lg border border-white/20">
                                    LIVE PREVIEW
                                </div>
                            </>
                        )}
                        {previewMode === 'gif' && (
                            <div className="absolute top-4 right-4 bg-[#FF0000] text-white text-xs font-black px-3 py-1 rounded-full animate-pulse z-[70] shadow-lg border border-white/20">
                                GIF PREVIEW
                            </div>
                        )}
                    </div>
                </motion.div>
            </motion.div>


            {/* Right: Controls & QR */}
            <motion.div
                initial={{ x: 100, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.8 }}
                className="w-full landscape:w-1/3 h-auto landscape:h-full shrink-0 flex flex-col justify-center p-6 landscape:p-12 bg-white/5 backdrop-blur-3xl border-t landscape:border-l landscape:border-t-0 border-white/10 z-20 shadow-2xl"
            >
                <div className="mb-6 landscape:mb-10 text-center landscape:text-left">
                    <h2 className="text-4xl landscape:text-6xl font-heading text-[#03045e] mb-2">WOW!</h2>
                    <p className="text-xl landscape:text-2xl text-[#03045e]/70 font-playful">Your memories are ready!</p>
                </div>

                <div className="space-y-6 landscape:space-y-8 flex-1 flex flex-col justify-center">
                    {/* Previews Toggles */}
                    <div className="flex flex-row gap-2">
                        <Button
                            onClick={() => setPreviewMode('static')}
                            variant={previewMode === 'static' ? 'primary' : 'secondary'}
                            className={`flex-1 ${previewMode === 'static' ? 'bg-[#03045e] text-white' : ''} text-xs landscape:text-sm px-2`}
                        >
                            FINAL IMAGE
                        </Button>
                        <Button
                            onClick={() => setPreviewMode('live')}
                            variant={previewMode === 'live' ? 'primary' : 'secondary'}
                            className={`flex-1 ${previewMode === 'live' ? 'bg-[#03045e] text-white' : ''} text-xs landscape:text-sm px-2`}
                        >
                            LIVE PHOTO
                        </Button>
                        <Button
                            onClick={() => setPreviewMode('gif')}
                            variant={previewMode === 'gif' ? 'primary' : 'secondary'}
                            className={`flex-1 ${previewMode === 'gif' ? 'bg-[#03045e] text-white' : ''} text-xs landscape:text-sm px-2`}
                        >
                            GIF
                        </Button>
                    </div>

                    {/* Print Quantity Selector */}
                    <div className="flex items-center justify-between bg-white/50 p-4 rounded-xl border border-white/20">
                        <span className="text-[#03045e] font-bold">Print Quantity:</span>
                        <div className="flex items-center gap-4">
                            <button
                                onClick={decrementQuantity}
                                className="w-10 h-10 rounded-full bg-white text-[#03045e] font-bold shadow-sm hover:bg-[#03045e] hover:text-white transition-colors"
                            >
                                -
                            </button>
                            <span className="text-2xl font-black text-[#03045e] w-8 text-center">{printQuantity}</span>
                            <button
                                onClick={incrementQuantity}
                                className="w-10 h-10 rounded-full bg-white text-[#03045e] font-bold shadow-sm hover:bg-[#03045e] hover:text-white transition-colors"
                            >
                                +
                            </button>
                        </div>
                    </div>

                    {/* Print Action */}
                    <div className="space-y-2 landscape:space-y-4">
                        <Button
                            onClick={confirmPrint}
                            isLoading={isPrinting}
                            size="xl"
                            className="w-full h-20 landscape:h-24 text-xl landscape:text-2xl bg-gradient-to-r from-[#03045e] to-[#02033b] text-[#B8FB3C] hover:scale-[1.02] transition-transform"
                            leftIcon={<Printer className="w-6 h-6 landscape:w-8 landscape:h-8" />}
                        >
                            {isPrinting ? 'PRINTING...' : `PRINT PHOTO ${printQuantity > 1 ? `(${printQuantity})` : ''}`}
                        </Button>
                        <p className="text-center text-[#03045e]/40 text-xs landscape:text-sm uppercase tracking-widest">
                            {printQuantity > 1
                                ? (isFreeMode ? 'Additional Prints: FREE' : `Total Extra Cost: Rp${totalCost.toLocaleString()}`)
                                : 'Automatic High-Quality Print'}
                        </p>
                    </div>

                    {/* QR Code Section */}
                    <Card className="p-4 landscape:p-6 bg-white flex flex-col items-center gap-2 landscape:gap-4 border-none shadow-xl mx-auto w-full max-w-sm" gradientBorder>
                        <div className="text-[#03045e] font-black tracking-tighter text-center">
                            <h4 className="text-lg landscape:text-xl uppercase">GET DIGITAL COPY</h4>
                            <p className="text-[10px] landscape:text-xs opacity-60">Scan to download your photo</p>
                        </div>
                        <img src={qrCodeUrl} alt="Download QR" className="w-32 h-32 landscape:w-40 landscape:h-40 mix-blend-multiply" />
                        <div className="flex items-center gap-2 text-[#03045e]/40 text-[10px] font-mono">
                            <Download className="w-3 h-3" />
                            {(downloadToken || transactionId || sessionId || 'MOOEIN').slice(0, 12).toUpperCase()}
                        </div>
                    </Card>
                </div>

                <div className="mt-6 landscape:mt-10 border-t border-[#03045e]/10 pt-4 landscape:pt-8 w-full min-h-[120px] flex flex-col items-center justify-center">
                    <AnimatePresence mode="wait">
                        {(!isUploadComplete || isUpdatingQuantity) && (
                            <motion.div
                                key="loading"
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className="flex flex-col items-center w-full mb-4"
                            >
                                <div className="flex items-center gap-4 bg-[#03045e]/5 px-6 py-3 rounded-xl w-full border border-[#03045e]/10">
                                    <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                                        <svg className="absolute inset-0 w-full h-full -rotate-90">
                                            <circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="4" className="text-[#03045e]/10" />
                                            <motion.circle
                                                cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="4"
                                                strokeDasharray="113.1"
                                                initial={{ strokeDashoffset: 113.1 }}
                                                animate={{ strokeDashoffset: 113.1 - (113.1 * uploadProgress) / 100 }}
                                                transition={{ duration: 0.5, ease: "easeOut" }}
                                                className="text-[#03045e] stroke-round"
                                            />
                                        </svg>
                                        <span className="text-[10px] font-black text-[#03045e]">{uploadProgress}%</span>
                                    </div>
                                    <div className="flex flex-col text-left">
                                        <p className="text-xs font-bold text-[#03045e]">
                                            {isUpdatingQuantity ? 'Updating Print Count...' : 'Uploading Assets...'}
                                        </p>
                                        <p className="text-[10px] text-[#03045e]/60">Continues in background</p>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        <motion.div
                            key="done"
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="w-full flex flex-col items-center"
                        >
                            <Button
                                onClick={handleFinish}
                                size="lg"
                                className="w-full h-14 bg-[#03045e] hover:bg-[#02033b] text-white text-lg tracking-wider"
                                leftIcon={<Home className="w-5 h-5" />}
                            >
                                FINISH SESSION
                            </Button>
                            {!isUploadComplete && (
                                <p className="text-center text-[#03045e]/50 text-[10px] mt-2 tracking-wide font-medium">
                                    You can finish now. Scan QR and wait for upload to complete.
                                </p>
                            )}
                        </motion.div>
                    </AnimatePresence>
                </div>
            </motion.div>
        </div>
    );
}

