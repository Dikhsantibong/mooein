'use client';

import { motion, HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/utils';

interface CardProps extends HTMLMotionProps<'div'> {
    gradientBorder?: boolean;
}

export function Card({ className, children, gradientBorder = false, ...props }: CardProps) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
                'relative overflow-hidden rounded-3xl bg-[#B8FB3C]/40 backdrop-blur-xl border border-[#03045e]/10 p-6',
                gradientBorder && 'before:absolute before:inset-0 before:p-[2px] before:bg-gradient-to-br before:from-[#03045e]/50 before:via-[#B8FB3C]/50 before:to-transparent before:-z-10 before:rounded-3xl hover:before:from-[#03045e] hover:before:via-[#B8FB3C]',
                className
            )}
            {...props}
        >
            {children}
        </motion.div>
    );
}
