'use client';

import { motion } from 'framer-motion';

export const TutorialBackground = () => {
    // Brand colors
    const colors = {
        blue: '#03045e',
        lime: '#B8FB3C',
        purple: '#a855f7', // Matching the purple-500 from steps
        pink: '#ec4899',   // Matching the pink-500 from steps
        white: '#ffffff',
    };

    return (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none">
            {/* 1. Floating Donut (Top Left) */}
            <motion.div
                className="absolute top-[10%] left-[5%] w-32 h-32 border-[16px] rounded-full opacity-80"
                style={{ borderColor: colors.blue }}
                animate={{
                    y: [0, -20, 0],
                    rotate: [0, 45, 0],
                    scale: [1, 1.1, 1],
                }}
                transition={{
                    duration: 6,
                    repeat: Infinity,
                    ease: "easeInOut"
                }}
            />

            {/* 2. Zigzag Line (Middle Right) */}
            <motion.svg
                viewBox="0 0 100 300"
                className="absolute top-[30%] -right-[2%] w-24 h-64 opacity-80"
                animate={{
                    y: [0, 30, 0],
                    rotate: [0, -5, 0],
                }}
                transition={{
                    duration: 8,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: 1
                }}
            >
                <path
                    d="M 10 10 L 90 40 L 10 70 L 90 100 L 10 130 L 90 160 L 10 190"
                    fill="none"
                    stroke={colors.purple}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </motion.svg>

            {/* 3. Rotating Crosses (Bottom Left) */}
            <motion.div
                className="absolute bottom-[15%] left-[8%]"
                animate={{ rotate: 360 }}
                transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
            >
                <div className="relative w-24 h-24 opacity-80">
                    <div className="absolute inset-0 m-auto w-full h-6 bg-[#03045e] rounded-full" />
                    <div className="absolute inset-0 m-auto h-full w-6 bg-[#03045e] rounded-full" />
                </div>
            </motion.div>

            {/* 4. Floating Triangle (Top Right) */}
            <motion.svg
                viewBox="0 0 100 100"
                className="absolute top-[15%] right-[15%] w-28 h-28 opacity-80"
                animate={{
                    rotate: [-10, 10, -10],
                    scale: [1, 1.2, 1],
                }}
                transition={{
                    duration: 7,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: 0.5
                }}
            >
                <path
                    d="M 50 10 L 90 80 L 10 80 Z"
                    fill="none"
                    stroke={colors.pink}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                {/* Inner triangle for decoration */}
                <path
                    d="M 50 35 L 70 70 L 30 70 Z"
                    fill={colors.pink}
                    className="opacity-60"
                />
            </motion.svg>

            {/* 5. Dotted Pattern Block (Bottom Right) */}
            <motion.div
                className="absolute bottom-[5%] right-[10%] w-40 h-40 opacity-40 flex flex-wrap gap-4 justify-center items-center content-center"
                animate={{
                    opacity: [0.4, 0.6, 0.4],
                    scale: [1, 1.05, 1]
                }}
                transition={{
                    duration: 5,
                    repeat: Infinity,
                    ease: "easeInOut"
                }}
            >
                 {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="w-6 h-6 rounded-full bg-[#03045e]" />
                 ))}
            </motion.div>
             
            {/* 6. Random Small Squiggle (Center Left) */}
             <motion.svg
                viewBox="0 0 100 100"
                className="absolute top-[50%] left-[2%] w-20 h-20 opacity-80"
                animate={{
                    rotate: [0, 360],
                    x: [0, 20, 0]
                }}
                transition={{
                    duration: 15,
                    repeat: Infinity,
                    ease: "linear"
                }}
            >
                 <path
                    d="M 10 50 Q 25 25 50 50 T 90 50"
                    fill="none"
                    stroke={colors.blue}
                    strokeWidth="8"
                    strokeLinecap="round"
                />
            </motion.svg>
        </div>
    );
};
