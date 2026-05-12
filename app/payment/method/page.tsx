'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Card } from '@/app/components/ui/Card';
import { Button } from '@/app/components/ui/Button';
import { QrCode, CreditCard, Wallet, Smartphone, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';
import { Suspense } from 'react';

const METHODS = [
    { id: 'QRIS', name: 'QRIS', icon: QrCode, desc: 'Scan with GoPay, OVO, Dana' },
    { id: 'VA_BCA', name: 'BCA Virtual Account', icon: CreditCard, desc: 'Mobile Banking Transfer' },
    { id: 'VA_MANDIRI', name: 'Mandiri Bill', icon: CreditCard, desc: 'Mobile Banking Transfer' },
    { id: 'EWALLET_OVO', name: 'OVO (Push)', icon: Smartphone, desc: 'Send to OVO Number' },
];

function PaymentMethodContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const amount = searchParams.get('amount');

    if (!amount) {
        router.replace('/');
        return null;
    }

    const handleSelect = async (methodId: string) => {
        // Navigate to process page with method and amount
        // The process page will initiate the transaction
        router.push(`/payment/process?amount=${amount}&method=${methodId}`);
    };

    return (
        <div className="h-screen w-screen bg-[#B8FB3C] flex flex-col items-center justify-center p-10 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(3,4,94,0.1),#B8FB3C_80%)]" />

            <Button
                onClick={() => router.back()}
                variant="ghost"
                className="absolute top-10 left-10 z-20"
                leftIcon={<ArrowLeft />}
            >
                Back
            </Button>

            <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="z-10 text-center mb-10"
            >
                <h2 className="text-4xl font-bold text-[#03045e] mb-2">Select Payment Method</h2>
                <p className="text-xl text-[#03045e]/60">Total: Rp {Number(amount).toLocaleString('id-ID')}</p>
            </motion.div>

            <div className="z-10 grid grid-cols-2 gap-6 max-w-4xl w-full">
                {METHODS.map((method) => (
                    <motion.div key={method.id} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                        <Card
                            onClick={() => handleSelect(method.id)}
                            className="p-6 cursor-pointer flex items-center gap-6 hover:bg-[#03045e]/10 transition-colors border-[#03045e]/10"
                        >
                            <div className="w-16 h-16 rounded-full bg-[#03045e]/5 flex items-center justify-center">
                                <method.icon className="w-8 h-8 text-[#03045e]" />
                            </div>
                            <div className="text-left">
                                <h3 className="text-2xl font-bold text-black">{method.name}</h3>
                                <p className="text-black/50">{method.desc}</p>
                            </div>
                        </Card>
                    </motion.div>
                ))}
            </div>
        </div>
    );
}

export default function PaymentMethodPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <PaymentMethodContent />
        </Suspense>
    );
}
