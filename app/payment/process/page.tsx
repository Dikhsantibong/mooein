'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, Suspense, useRef } from 'react';
import { useFlow } from '../../context/FlowContext';
import { motion } from 'framer-motion';
import { Card } from '@/app/components/ui/Card';
import { Loader2, Copy } from 'lucide-react';

function PaymentProcessContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const amount = searchParams.get('amount');
    const method = searchParams.get('method');

    const { 
        setTransactionId, setOrderId, setPaymentStatus, setSessionStatus, 
        startSession, paymentStatus, transactionId, orderId 
    } = useFlow();
    const [loading, setLoading] = useState(false);
    const initTransactionPromise = useRef<Promise<any> | null>(null);

    useEffect(() => {
        if (!amount || !method) {
            router.replace('/');
            return;
        }

        // Silent background transaction creation so backend has the record
        const initTx = async () => {
            if (!window.electronAPI) return;
            try {
                const res = await window.electronAPI.createTransaction(Number(amount), method);
                if (res.error) {
                    console.error('Background payment creation failed:', res.message);
                    return;
                }
                setTransactionId(res.transactionId);
                if (res.orderId) setOrderId(res.orderId);
                setPaymentStatus('PENDING');
                setSessionStatus('PAYMENT_PENDING');
            } catch (err) {
                console.error('Background payment creation error:', err);
            }
        };

        if (!transactionId || paymentStatus === 'IDLE') {
            if (!initTransactionPromise.current) {
                initTransactionPromise.current = initTx();
            }
        }
    }, [amount, method, setTransactionId, setOrderId, setPaymentStatus, setSessionStatus, router, transactionId, paymentStatus]);

    if (!amount) return null;

    return (
        <div className="h-screen w-screen bg-[#B8FB3C] flex flex-col items-center justify-center p-10 relative overflow-hidden font-playful">
            {/* Background Decor */}
            <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-[#03045e]/10 to-transparent pointer-events-none" />

            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="z-10 flex flex-col items-center max-w-3xl w-full"
            >
                <h2 className="text-5xl md:text-6xl font-heading text-[#03045e] mb-10 tracking-wide uppercase">Complete Payment</h2>

                <Card className="w-full p-12 md:p-16 bg-white/80 backdrop-blur-xl text-[#03045e] rounded-3xl flex flex-col items-center gap-8 border-[#03045e]/10 shadow-2xl" gradientBorder>
                    <div className="text-center">
                        <p className="text-[#03045e]/60 uppercase text-sm md:text-base tracking-widest font-bold font-mono mb-3">Total Amount</p>
                        <p className="text-6xl md:text-7xl font-black text-[#03045e]">
                            Rp {Number(amount).toLocaleString('id-ID')}
                        </p>
                    </div>

                    <div className="w-full h-[2px] bg-[#03045e]/10" />

                    {/* Main QRIS Display */}
                    <div className="flex flex-col items-center animate-in fade-in zoom-in duration-500">
                        <div className="relative bg-white p-4 rounded-xl shadow-lg border border-[#03045e]/10">
                            {/* Display the static QRIS.jpeg as requested */}
                            <img 
                                src="/QRIS.jpeg" 
                                alt="QRIS Payment" 
                                className="w-80 h-auto md:w-96 object-contain mix-blend-multiply" 
                            />
                        </div>
                        <p className="mt-6 text-base md:text-lg text-[#03045e]/60 font-medium font-fredoka uppercase tracking-wider text-center">
                            Scan QRIS untuk Pembayaran
                        </p>
                        
                        {/* Transaction ID Badge */}
                         <div className="mt-4 text-xs md:text-sm bg-[#03045e]/10 px-4 py-2 rounded-full text-[#03045e] font-mono uppercase tracking-widest">
                            ORDER ID: {transactionId?.slice(0, 8) || '...'}
                        </div>
                    </div>

                    <div className="w-full h-[2px] bg-[#03045e]/10" />

                    {/* Manual Payment Confirmation Button */}
                    <button
                        onClick={async () => {
                            setLoading(true);
                            console.log('[Payment] Offline mode: Instantly confirmed by user');
                            
                            // Wait for background transaction creation if still running
                            if (initTransactionPromise.current) {
                                await initTransactionPromise.current;
                            }

                            setPaymentStatus('SUCCESS');
                            const success = await startSession();
                            if (success) {
                                router.replace('/packages');
                            } else {
                                alert('Gagal memulai sesi foto. Silakan coba lagi.');
                                setLoading(false);
                            }
                        }}
                        disabled={loading}
                        className="w-full py-4 bg-[#03045e] text-[#B8FB3C] font-black text-xl uppercase tracking-widest rounded-xl hover:scale-[1.02] transition-transform shadow-xl disabled:opacity-50 disabled:scale-100"
                    >
                        {loading ? 'MEMPROSES...' : 'SUDAH DI BAYAR'}
                    </button>
                </Card>

                <button
                    onClick={() => router.back()}
                    className="mt-8 text-[#03045e]/40 hover:text-[#03045e] font-bold tracking-widest uppercase text-sm"
                >
                    Cancel Transaction
                </button>
            </motion.div>
        </div>
    );
}

export default function PaymentProcessPage() {
    return (
        <Suspense fallback={<div>Loading Process...</div>}>
            <PaymentProcessContent />
        </Suspense>
    );
}
