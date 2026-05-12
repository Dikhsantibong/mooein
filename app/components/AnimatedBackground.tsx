
'use client';

import { motion } from 'framer-motion';

export const AnimatedBackground = () => {
    // Colors adapted for the Lime Green (#B8FB3C) background
    // Idea: Use 'Pop Art' vibrant contrast or 'Retro' style
    const colors = {
        star: '#FFFFFF',   // White star pops against lime green
        teal: '#008060',   // Darker teal for contrast
        blue: '#2040E0',   // Deep blue
        orange: '#FF4500', // Bright Red-Orange
        pink: '#FF69B4',   // Hot Pink
        bg: '#B8FB3C'      // Original Lime Green
    };

    return (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none bg-[#B8FB3C]">
            {/* Blue Blob - Top Left */}
            <motion.div
                className="absolute -top-[10%] -left-[10%] w-[40vw] h-[40vw] rounded-full mix-blend-multiply filter blur-sm opacity-60"
                style={{ backgroundColor: colors.blue }}
                animate={{
                    scale: [1, 1.1, 1],
                    rotate: [0, 10, 0],
                    translateY: [0, 20, 0],
                }}
                transition={{
                    duration: 8,
                    repeat: Infinity,
                    ease: "easeInOut"
                }}
            />

            {/* Sun/Star - Top Right */}
            <motion.div
                className="absolute top-[8%] right-[5%] w-[25vh] h-[25vh]"
                animate={{
                    rotate: 360,
                }}
                transition={{
                    duration: 25,
                    repeat: Infinity,
                    ease: "linear"
                }}
            >
                {/* SVG for Star/Sun */}
                <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-md">
                    <path 
                        d="M100 0L123.511 76.4886L200 100L123.511 123.511L100 200L76.4886 123.511L0 100L76.4886 76.4886L100 0Z" 
                        fill={colors.star}
                    />
                    <path 
                        d="M100 20L115 85L180 100L115 115L100 180L85 115L20 100L85 85L100 20Z"
                        fill={colors.star}
                        style={{ transformOrigin: 'center', transform: 'rotate(45deg)' }}
                    />
                </svg>
            </motion.div>

            {/* Green Arch - Middle Left - Adjusted color to stand out on green */}
            <motion.div
                className="absolute top-[50%] -left-[5%] w-[35vh] h-[17.5vh]"
                animate={{
                    rotate: [-5, 5, -5],
                    translateY: [0, -15, 0]
                }}
                transition={{
                    duration: 6,
                    repeat: Infinity,
                    ease: "easeInOut"
                }}
            >
                 <div 
                    className="w-full h-full rounded-t-full border-4 border-white/20"
                    style={{ backgroundColor: colors.teal }}
                 />
                 {/* Inner Cutout */}
                 <div 
                    className="absolute bottom-0 left-[25%] w-[50%] h-[50%] rounded-t-full bg-[#B8FB3C]"
                 />
            </motion.div>

            {/* Orange Square/Diamond - Bottom Right - RESIZED SMALLER */}
            <motion.div
                className="absolute bottom-[10%] -right-[5%] w-[18vh] h-[18vh]" 
                animate={{
                    rotate: [0, -10, 0],
                    x: [0, -20, 0]
                }}
                transition={{
                    duration: 7,
                    repeat: Infinity,
                    ease: "easeInOut"
                }}
            >
                <div 
                    className="w-full h-full shadow-lg"
                    style={{ backgroundColor: colors.orange, transform: 'rotate(15deg)', borderRadius: '1rem' }}
                />
            </motion.div>

            {/* Pink Asterisk - Bottom Left */}
            <motion.div
                className="absolute bottom-[10%] left-[10%] w-[15vh] h-[15vh]"
                animate={{
                    rotate: -360,
                    scale: [1, 1.2, 1]
                }}
                transition={{
                    duration: 15,
                    repeat: Infinity,
                    ease: "linear"
                }}
            >
                 {/* Simple Asterisk */}
                 <div className="absolute inset-0 m-auto w-full h-[25%] rounded-full shadow-sm" style={{ backgroundColor: colors.pink, transform: 'rotate(0deg)' }} />
                 <div className="absolute inset-0 m-auto w-full h-[25%] rounded-full shadow-sm" style={{ backgroundColor: colors.pink, transform: 'rotate(60deg)' }} />
                 <div className="absolute inset-0 m-auto w-full h-[25%] rounded-full shadow-sm" style={{ backgroundColor: colors.pink, transform: 'rotate(120deg)' }} />
            </motion.div>
        </div>
    );
}
