'use client';

import { motion } from 'framer-motion';

export function ScribbleDecoration() {
    return (
        <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
            {/* Top Left Scribble */}
            <motion.svg
                viewBox="0 0 200 400"
                className="absolute -top-20 -left-10 w-48 md:w-80 h-auto text-[#03045e] opacity-10"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.1 }}
                transition={{ duration: 2, ease: "easeInOut" }}
            >
                <motion.path
                    d="M 50 20 C 10 50, 80 80, 50 120 C 10 160, 90 200, 40 250 C 10 300, 80 350, 50 380"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="15"
                    strokeLinecap="round"
                    animate={{ 
                        d: [
                            "M 50 20 C 10 50, 80 80, 50 120 C 10 160, 90 200, 40 250 C 10 300, 80 350, 50 380",
                            "M 55 25 C 15 55, 85 75, 55 125 C 15 155, 95 195, 45 255 C 15 295, 85 345, 55 385",
                            "M 50 20 C 10 50, 80 80, 50 120 C 10 160, 90 200, 40 250 C 10 300, 80 350, 50 380"
                        ]
                    }}
                    transition={{ 
                        repeat: Infinity, 
                        duration: 5, 
                        ease: "easeInOut",
                        repeatType: "mirror"
                    }}
                />
            </motion.svg>

            {/* Bottom Right Scribble */}
            <motion.svg
                viewBox="0 0 200 400"
                className="absolute -bottom-20 -right-10 w-48 md:w-80 h-auto text-[#03045e] opacity-10 rotate-180"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 0.1 }}
                transition={{ duration: 2, ease: "easeInOut", delay: 0.5 }}
            >
                <motion.path
                    d="M 50 20 C 10 50, 80 80, 50 120 C 10 160, 90 200, 40 250 C 10 300, 80 350, 50 380"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="15"
                    strokeLinecap="round"
                    animate={{ 
                        d: [
                            "M 50 20 C 10 50, 80 80, 50 120 C 10 160, 90 200, 40 250 C 10 300, 80 350, 50 380",
                            "M 45 15 C 5 45, 75 85, 45 115 C 5 165, 85 205, 35 245 C 5 305, 75 355, 45 375",
                            "M 50 20 C 10 50, 80 80, 50 120 C 10 160, 90 200, 40 250 C 10 300, 80 350, 50 380"
                        ]
                    }}
                    transition={{ 
                        repeat: Infinity, 
                        duration: 6, 
                        ease: "easeInOut",
                        repeatType: "mirror"
                    }}
                />
            </motion.svg>

             {/* Top Right Circle/Starish */}
             <motion.svg
                viewBox="0 0 200 200"
                className="absolute top-10 right-10 w-24 md:w-40 h-auto text-[#03045e] opacity-10"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 0.1 }}
                transition={{ duration: 1.5, ease: "backOut", delay: 1 }}
            >
                <motion.path
                    d="M 100 20 Q 120 80 180 100 Q 120 120 100 180 Q 80 120 20 100 Q 80 80 100 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 20, ease: "linear" }}
                />
            </motion.svg>

            {/* Bottom Left small squiggles */}
            <motion.svg
                viewBox="0 0 200 200"
                className="absolute bottom-10 left-10 w-32 md:w-52 h-auto text-[#03045e] opacity-10"
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 0.1 }}
                transition={{ duration: 1, ease: "easeOut", delay: 0.8 }}
            >
                 <motion.path
                    d="M 20 100 Q 50 50 80 100 T 140 100 T 200 100"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                    animate={{ 
                        d: [
                             "M 20 100 Q 50 50 80 100 T 140 100 T 200 100",
                             "M 20 110 Q 50 60 80 110 T 140 110 T 200 110",
                             "M 20 100 Q 50 50 80 100 T 140 100 T 200 100"
                        ]
                    }}
                    transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                />
            </motion.svg>
        </div>
    );
}
