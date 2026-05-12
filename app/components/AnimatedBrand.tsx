'use client';

import { motion } from 'framer-motion';

export function AnimatedBrand() {
    return (
        <div className="relative flex flex-col items-center">
            {/* Main Logo Container */}
            <div className="relative flex items-center h-[12rem]">
                {/* "m" */}
                <span className="text-[12rem] font-heading text-[#03045e] leading-none tracking-tighter">
                    m
                </span>

                {/* Eyes Container */}
                <div className="flex gap-3 mx-4 relative -top-4">
                    {/* Left Eye */}
                    <div className="relative flex flex-col items-center">
                        {/* Eyebrow */}
                        <motion.div 
                            animate={{ y: [0, -2, 0] }}
                            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                            className="w-16 h-3 bg-[#03045e] rounded-full mb-3 origin-center" 
                            style={{ rotate: '15deg' }}
                        />
                        <div className="w-28 h-28 bg-white rounded-full flex items-center justify-center shadow-lg relative border-4 border-[#03045e]/10 overflow-hidden">
                            <motion.div
                                animate={{ 
                                    scaleY: [1, 0.1, 1, 1, 1] 
                                }}
                                transition={{ 
                                    duration: 4, 
                                    repeat: Infinity,
                                    times: [0, 0.05, 0.1, 0.5, 1], // Quick blink
                                    ease: "easeInOut"
                                }}
                                className="w-14 h-14 bg-[#03045e] rounded-full"
                            />
                        </div>
                    </div>

                    {/* Right Eye */}
                    <div className="relative flex flex-col items-center">
                        {/* Eyebrow */}
                        <motion.div 
                            animate={{ y: [0, -2, 0] }}
                            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
                            className="w-16 h-3 bg-[#03045e] rounded-full mb-3 origin-center" 
                            style={{ rotate: '-15deg' }}
                        />
                        <div className="w-28 h-28 bg-white rounded-full flex items-center justify-center shadow-lg relative border-4 border-[#03045e]/10 overflow-hidden">
                            <motion.div
                                animate={{ 
                                    scaleY: [1, 0.1, 1, 1, 1] 
                                }}
                                transition={{ 
                                    duration: 4, 
                                    repeat: Infinity,
                                    times: [0, 0.05, 0.1, 0.5, 1], // Quick blink
                                    ease: "easeInOut"
                                }}
                                className="w-14 h-14 bg-[#03045e] rounded-full"
                            />
                        </div>
                    </div>

                    {/* Mouth/Dot below eyes */}
                    <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-8 h-10 bg-[#03045e] rounded-full shadow-md" />
                </div>

                {/* "ein" */}
                <span className="text-[12rem] font-heading text-[#03045e] leading-none tracking-tighter -ml-4">
                    ein
                </span>

                {/* "SNAP" top right */}
                <div className="absolute -top-4 -right-20">
                    <span className="text-3xl font-black text-[#03045e] uppercase tracking-widest font-playful">
                        SNAP
                    </span>
                </div>
            </div>

            {/* Subtitle */}
            <div className="mt-16 text-center">
                <p className="text-2xl font-black text-[#03045e] uppercase tracking-[0.4em] font-playful opacity-90">
                    More Happy With Mooein
                </p>
            </div>
        </div>
    );
}
