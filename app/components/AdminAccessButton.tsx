'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';

export function AdminAccessButton() {
    const router = useRouter();
    const [isPressed, setIsPressed] = useState(false);
    const [progress, setProgress] = useState(0);
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const startTimeRef = useRef<number>(0);

    const HOLD_DURATION = 3000; // 3 seconds

    const handlePressStart = () => {
        setIsPressed(true);
        startTimeRef.current = Date.now();
        
        // Progress animation
        progressIntervalRef.current = setInterval(() => {
            const elapsed = Date.now() - startTimeRef.current;
            const newProgress = Math.min((elapsed / HOLD_DURATION) * 100, 100);
            setProgress(newProgress);
        }, 16); // ~60fps

        // Timer for navigation
        timerRef.current = setTimeout(() => {
            setIsPressed(false);
            setProgress(0);
            router.push('/admin');
        }, HOLD_DURATION);
    };

    const handlePressEnd = () => {
        setIsPressed(false);
        setProgress(0);
        
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        
        if (progressIntervalRef.current) {
            clearInterval(progressIntervalRef.current);
            progressIntervalRef.current = null;
        }
    };

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
            if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
        };
    }, []);

    return (
        <>
            {/* Hidden trigger area in top-right corner */}
            <div
                className="fixed top-0 right-0 w-16 h-16 z-[9999] cursor-pointer"
                onMouseDown={handlePressStart}
                onMouseUp={handlePressEnd}
                onMouseLeave={handlePressEnd}
                onTouchStart={handlePressStart}
                onTouchEnd={handlePressEnd}
                onTouchCancel={handlePressEnd}
            />

            {/* Visual feedback */}
            <AnimatePresence>
                {isPressed && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.5 }}
                        className="fixed top-4 right-4 z-[9998] pointer-events-none"
                    >
                        <div className="relative w-20 h-20">
                            {/* Background circle */}
                            <div className="absolute inset-0 rounded-full bg-[#03045e]/20 backdrop-blur-md border-2 border-[#B8FB3C]/30" />
                            
                            {/* Progress circle */}
                            <svg className="absolute inset-0 w-full h-full -rotate-90">
                                <circle
                                    cx="40"
                                    cy="40"
                                    r="35"
                                    stroke="#B8FB3C"
                                    strokeWidth="4"
                                    fill="none"
                                    strokeDasharray={`${2 * Math.PI * 35}`}
                                    strokeDashoffset={`${2 * Math.PI * 35 * (1 - progress / 100)}`}
                                    className="transition-all duration-75"
                                />
                            </svg>
                            
                            {/* Center icon */}
                            <div className="absolute inset-0 flex items-center justify-center">
                                <motion.div
                                    animate={{ rotate: 360 }}
                                    transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                                    className="text-[#B8FB3C] text-2xl font-black"
                                >
                                    🔧
                                </motion.div>
                            </div>
                        </div>
                        
                        {/* Hint text */}
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="absolute top-24 right-0 bg-[#03045e] text-[#B8FB3C] px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider whitespace-nowrap"
                        >
                            Tahan untuk Admin...
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
