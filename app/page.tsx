'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useFlow } from './context/FlowContext';
import { motion } from 'framer-motion';
import { AnimatedBrand } from './components/AnimatedBrand';
import { Button } from './components/ui/Button';
import PromoPopup from './components/PromoPopup';
import { ScribbleDecoration } from './components/ScribbleDecoration';
import { AnimatedBackground } from './components/AnimatedBackground';

export default function HomePage() {
  const router = useRouter();
  const { resetFlow, setSessionStatus } = useFlow();

  useEffect(() => {
    resetFlow();
  }, [resetFlow]);

  const handleStart = () => {
    resetFlow();
    setSessionStatus('WAITING_PAYMENT');
    router.push('/tutorial');
  };

  return (
    <div className="h-screen w-screen relative overflow-hidden flex flex-col items-center justify-center font-playful p-10">
      <AnimatedBackground />
      {/* Kept ScribbleDecoration overlay if needed, usually sits on top for extra texture */}
      <div className="relative z-10 w-full h-full flex flex-col items-center justify-center">
            <ScribbleDecoration />
            <PromoPopup /> {/* Added PromoPopup component */}
            {/* Main Content */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8 }}
                className="flex flex-col items-center gap-12 max-w-6xl w-full"
            >
                {/* Animated Brand Logo */}
                <AnimatedBrand />

                {/* Start Button */}
                <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="mt-8"
                >
                <Button
                    onClick={handleStart}
                    size="lg"
                    className="bg-[#03045e] text-[#B8FB3C] hover:bg-[#03045e]/90 px-16 py-8 text-3xl uppercase tracking-[0.2em] font-black rounded-full shadow-[0_20px_60px_rgba(3,4,94,0.3)] hover:scale-105 active:scale-95 transition-all"
                >
                    MULAI
                </Button>
                </motion.div>
            </motion.div>
      </div>
    </div>
  );
}
