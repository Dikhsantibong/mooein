'use client';

import { motion, HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends HTMLMotionProps<'button'> {
    children?: React.ReactNode;
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
    size?: 'sm' | 'md' | 'lg' | 'xl';
    isLoading?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

export function Button({
    className,
    variant = 'primary',
    size = 'md',
    isLoading,
    children,
    leftIcon,
    rightIcon,
    ...props
}: ButtonProps) {

    const variants = {
        primary: 'bg-gradient-to-r from-[#03045e] via-[#02033b] to-[#B8FB3C] text-[#B8FB3C] shadow-lg shadow-[#03045e]/30 border border-[#03045e]/20 hover:shadow-[#03045e]/50 hover:text-white',
        secondary: 'bg-[#03045e]/10 text-[#03045e] border border-[#03045e]/20 hover:bg-[#03045e]/20 backdrop-blur-md',
        ghost: 'bg-transparent text-[#03045e]/70 hover:text-[#03045e] hover:bg-[#03045e]/5',
        danger: 'bg-red-500/20 text-red-200 border border-red-500/50 hover:bg-red-500/30',
        outline: 'bg-transparent border-2 border-[#03045e] text-[#03045e] hover:bg-[#03045e] hover:text-[#B8FB3C]'
    };

    const sizes = {
        sm: 'px-4 py-2 text-sm',
        md: 'px-6 py-3 text-base',
        lg: 'px-8 py-4 text-lg',
        xl: 'px-12 py-6 text-2xl font-bold tracking-wider'
    };

    return (
        <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={cn(
                'relative rounded-2xl font-semibold transition-all flex items-center justify-center gap-2 overflow-hidden',
                variants[variant],
                sizes[size],
                isLoading && 'opacity-70 cursor-not-allowed',
                className
            )}
            disabled={isLoading}
            {...props}
        >
            {/* Shimmer effect for primary */}
            {variant === 'primary' && (
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] animate-shimmer" />
            )}

            {isLoading && <Loader2 className="w-5 h-5 animate-spin" />}
            {!isLoading && leftIcon}
            {children}
            {!isLoading && rightIcon}
        </motion.button>
    );
}
