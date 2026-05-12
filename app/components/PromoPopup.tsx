'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useFlow } from '../context/FlowContext';

interface Banner {
    id: number | string;
    image: string; // Assuming API returns 'image' or 'url'
    title?: string;
    description?: string;
    active?: boolean;
}

export default function PromoPopup() {
    const { config } = useFlow();
    const [banners, setBanners] = useState<Banner[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (!config) return;

        const fetchBanners = async () => {
            try {
                const machineId = config.machineId;
                const res = await fetch(`${config.apiUrl}/api/machines/${machineId}/banners`, {
                    headers: {
                        'Authorization': `Bearer ${config.token}`,
                        'X-Machine-Token': config.token
                    }
                });
                const json = await res.json();

                let bannersData: Banner[] = [];

                if (Array.isArray(json)) {
                    bannersData = json;
                } else if (Array.isArray(json.data)) {
                    bannersData = json.data;
                } else if (json.data && Array.isArray(json.data.banners)) {
                    bannersData = json.data.banners;
                }

                if (bannersData.length > 0) {
                    setBanners(bannersData);
                    setIsOpen(true);
                }
            } catch (error) {
                console.error('[PromoPopup] Failed to fetch banners:', error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchBanners();
    }, [config]);

    // Auto-slide effect
    useEffect(() => {
        if (!isOpen || banners.length <= 1) return;

        const interval = setInterval(() => {
            setCurrentIndex((prev) => (prev + 1) % banners.length);
        }, 5000); // 5 seconds per slide

        return () => clearInterval(interval);
    }, [isOpen, banners.length]);

    const handleClose = () => {
        setIsOpen(false);
    };

    if (isLoading || !isOpen || banners.length === 0) return null;

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-10">
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={handleClose}
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer"
                    />

                    {/* Popup Content */}
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.9, opacity: 0, y: 20 }}
                        className="relative w-full max-w-4xl bg-white rounded-3xl overflow-hidden shadow-2xl border-4 border-[#03045e]/10"
                    >
                        {/* Close Button */}
                        <button
                            onClick={handleClose}
                            className="absolute top-4 right-4 z-20 bg-white/80 backdrop-blur hover:bg-white text-[#03045e] p-2 rounded-full shadow-lg transition-all hover:scale-110"
                        >
                            <X className="w-6 h-6 md:w-8 md:h-8" />
                        </button>

                        {/* Image Slider */}
                        <div className="relative aspect-[16/9] md:aspect-[21/9] w-full bg-gray-100 flex items-center justify-center overflow-hidden">
                            <AnimatePresence mode="wait">
                                <motion.img
                                    key={currentIndex}
                                    src={banners[currentIndex].image}
                                    alt={banners[currentIndex].title || 'Promo'}
                                    initial={{ opacity: 0, x: 50 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: -50 }}
                                    transition={{ duration: 0.5 }}
                                    className="absolute inset-0 w-full h-full object-cover"
                                />
                            </AnimatePresence>

                            {/* Dots Indicator (only if > 1) */}
                            {banners.length > 1 && (
                                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-10">
                                    {banners.map((_, idx) => (
                                        <button
                                            key={idx}
                                            onClick={() => setCurrentIndex(idx)}
                                            className={`w-2 h-2 md:w-3 md:h-3 rounded-full transition-all ${idx === currentIndex
                                                ? 'bg-white w-6 md:w-8'
                                                : 'bg-white/50 hover:bg-white/80'
                                                }`}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
