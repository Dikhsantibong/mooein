'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CreditCard, Image as ImageIcon, Camera, Printer, ArrowRight } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { useFlow } from '../context/FlowContext';
import { TutorialBackground } from '@/app/components/TutorialBackground';

const STEPS = [
    {
        title: "Pembayaran",
        desc: "Scan QRIS Midtrans dengan mudah dan cepat.",
        icon: CreditCard,
        color: "bg-blue-500"
    },
    {
        title: "Pilih Template",
        desc: "Pilih layout foto favoritmu (Grid, Strip, atau Portrait).",
        icon: ImageIcon,
        color: "bg-purple-500"
    },
    {
        title: "Ambil Foto",
        desc: "Pose sesukamu! Kamu punya waktu 5 menit untuk ambil/retake foto.",
        icon: Camera,
        color: "bg-[#B8FB3C]"
    },
    {
        title: "Cetak & Download",
        desc: "Foto otomatis dicetak dan scan QR untuk versi digital.",
        icon: Printer,
        color: "bg-pink-500"
    }
];
export default function TutorialPage() {
    const router = useRouter();
    const { machineDetail, startSession, setTransactionId, setOrderId, setPaymentStatus } = useFlow();
    const [isProcessing, setIsProcessing] = useState(false);

    const handleContinue = async () => {
        if (isProcessing) return;
        
        // Check if free mode is enabled based on machine detail
        const isFree = machineDetail?.is_free === true && machineDetail?.payment_required === false;
        const amount = machineDetail?.price || 30000;

        if (isFree) {
            setIsProcessing(true);
            try {
                console.log('[Tutorial] Free mode detected, creating transaction with amount 0');
                
                if (!window.electronAPI) {
                    alert('Error: This feature requires the Electron App.');
                    setIsProcessing(false);
                    return;
                }

                // 1. Create transaction with amount 0
                const res = await window.electronAPI.createTransaction(0, 'QRIS');
                
                if (res.error) {
                    alert(`Gagal membuat transaksi gratis: ${res.message}`);
                    setIsProcessing(false);
                    return;
                }

                // 2. Set IDs in context
                setTransactionId(res.transactionId);
                if (res.orderId) setOrderId(res.orderId);
                setPaymentStatus('SUCCESS');

                // 3. Start session with the transaction/order ID (pass directly to avoid stale state)
                const success = await startSession(res.orderId || res.transactionId);
                
                if (success) {
                    router.push('/packages');
                } else {
                    alert('Gagal memulai sesi foto. Silakan coba lagi.');
                    setIsProcessing(false);
                }
            } catch (error: any) {
                console.error('[Tutorial] Error in free flow:', error);
                alert(`Terjadi kesalahan: ${error.message}`);
                setIsProcessing(false);
            }
        } else {
            // Normal paid flow
            router.push(`/payment/process?amount=${amount}&method=QRIS`);
        }
    };

    return (
        <div className="h-screen w-screen bg-[#B8FB3C] flex flex-col items-center justify-center p-10 relative overflow-hidden text-[#03045e] font-playful">
            {/* Background Decor */}
            <TutorialBackground />
            
            <motion.h1 
                initial={{ y: -50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="text-7xl font-heading text-[#03045e] mb-4 uppercase tracking-tighter"
            >
                Cara Main
            </motion.h1>
            <p className="text-2xl text-[#03045e]/60 mb-16 uppercase tracking-[0.2em]">Simple & Seru Banget!</p>

            <div className="grid grid-cols-1 portrait:grid-cols-2 landscape:grid-cols-4 gap-8 w-full max-w-7xl mb-16">
                {STEPS.map((step, i) => (
                    <motion.div
                        key={i}
                        initial={{ scale: 0.8, opacity: 0, y: 30 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.1 }}
                        className="bg-[#03045e]/5 backdrop-blur-xl border border-[#03045e]/10 p-8 rounded-[3rem] flex flex-col items-center text-center group hover:bg-[#03045e]/10 transition-colors"
                    >
                        <div className={`w-24 h-24 ${step.color} rounded-full flex items-center justify-center mb-6 shadow-2xl`}>
                            <step.icon className="w-12 h-12 text-white" />
                        </div>
                        <h3 className="text-3xl font-black text-[#03045e] mb-4 uppercase">{step.title}</h3>
                        <p className="text-lg text-[#03045e]/70 leading-relaxed font-fredoka">{step.desc}</p>
                        
                        {i < STEPS.length - 1 && (
                            <ArrowRight className="absolute -right-4 top-1/2 -translate-y-1/2 w-8 h-8 text-[#03045e]/20 hidden lg:block" />
                        )}
                    </motion.div>
                ))}
            </div>

            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="flex flex-col items-center gap-6"
            >
                <Button 
                    onClick={handleContinue}
                    size="xl"
                    disabled={isProcessing}
                    className="px-20 h-24 text-3xl rounded-full bg-[#03045e] text-[#B8FB3C] font-black uppercase tracking-widest shadow-[0_20px_50px_rgba(3,4,94,0.3)] hover:scale-110 transition-transform disabled:opacity-50 disabled:scale-100"
                >
                    {isProcessing ? 'PROSES...' : 'GAS MULAI!'}
                </Button>

                <button
                    onClick={() => router.push('/')}
                    className="text-[#03045e]/40 hover:text-[#03045e] font-bold uppercase tracking-widest text-sm transition-colors"
                >
                    Kembali ke Halaman Utama
                </button>
            </motion.div>
        </div>
    );
}
