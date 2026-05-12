import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load env vars
dotenv.config({ path: path.join(process.cwd(), '.env') });

export type PaymentMethodType = 'QRIS' | 'VA_BCA' | 'VA_MANDIRI' | 'VA_BNI' | 'VA_PERMATA' | 'EWALLET_OVO';

export type TransactionStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED';

interface Transaction {
    id: string; // Internal mapping ID
    orderId: string; // Remote Order ID
    status: TransactionStatus;
    amount: number;
    method: PaymentMethodType;
    paymentData: any;
    createdAt: number;
}

export class PaymentService extends EventEmitter {
    private transactions: Map<string, Transaction> = new Map();
    private baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000') + '/api/payments';
    private isMockMode: boolean = false;

    constructor() {
        super();
        console.log('='.repeat(60));
        console.log(`[PaymentService] Initialized with Remote API: ${this.baseUrl}`);
        console.log('='.repeat(60));
    }

    async createTransaction(amount: number, method: PaymentMethodType) {
        const transactionId = uuidv4();
        let orderId = `KIOSK-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

        try {
            console.log(`[PaymentService] Requesting payment: Rp${amount} via ${method} (Order: ${orderId})`);

            const response = await fetch(this.baseUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${process.env.TOKEN}`,
                    'X-Machine-Token': process.env.TOKEN || ''
                },
                body: JSON.stringify({
                    order_id: orderId,
                    amount: amount,
                    payment_method: method,
                    timestamp: new Date().toISOString()
                })
            });

            if (!response.ok) {
                let errorDetails = '';
                try {
                    const errorJson = await response.json();
                    errorDetails = JSON.stringify(errorJson);
                } catch (e) {
                    errorDetails = await response.text();
                }
                throw new Error(`Remote API Error: ${response.statusText} (${response.status}) - Details: ${errorDetails}`);
            }

            const data = await response.json();
            console.log('[PaymentService] Response:', JSON.stringify(data, null, 2));

            // Map standard response fields to the frontend's expected format
            // We assume 'data' contains the transaction details
            const remoteData = data.data || data;
            // Use remote order_id if returned, otherwise keep our local one
            orderId = remoteData.order_id || remoteData.id || orderId;

            let paymentData: any = {};

            // Determine payment data structure based on method and API response
            if (method === 'QRIS' || method === 'EWALLET_OVO') {
                // 1. Check for Midtrans actions array
                const qrAction = remoteData.actions?.find((a: any) => a.name === 'generate-qr-code');

                // 2. Look for QR string or URL in common fields
                let qrContent = qrAction?.url || remoteData.qr_url || remoteData.qr_string || remoteData.qr_code || remoteData.payment_url;

                // 3. Fallback: If it's a raw QR string (not a URL), we need to generate an image from it
                if (qrContent && !qrContent.startsWith('http')) {
                    console.log(`[PaymentService] Raw QR String detected, generating QR image URL...`);
                    qrContent = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(qrContent)}`;
                }

                if (!qrContent) {
                    const status = (remoteData.status || remoteData.transaction_status || '').toUpperCase();
                    const isPaid = ['SUCCESS', 'SETTLEMENT', 'CAPTURE', 'PAID'].includes(status);

                    if (isPaid) {
                        console.log(`[PaymentService] Transaction ${orderId} is already ${status}, skipping QR generation.`);
                    } else {
                        console.error('[PaymentService] CRITICAL: No QR image or string found in response!');
                        console.error('[PaymentService] Available keys:', Object.keys(remoteData));
                    }
                }

                paymentData = {
                    type: 'qr_string',
                    qrImage: qrContent || ''
                };
            } else if (method.startsWith('VA_')) {
                // Look for VA number info
                paymentData = {
                    type: 'virtual_account',
                    bank: method.replace('VA_', ''),
                    vaNumber: remoteData.va_number || remoteData.payment_code || 'PENDING',
                    billerCode: remoteData.biller_code || remoteData.company_code
                };
            }

            const transaction: Transaction = {
                id: transactionId,
                orderId: orderId,
                status: 'PENDING',
                amount,
                method,
                paymentData,
                createdAt: Date.now()
            };

            this.transactions.set(transactionId, transaction);

            console.log(`[PaymentService] Transaction initialized. Remote Order ID: ${orderId}`);
            return { transactionId, orderId, paymentData };

        } catch (error: any) {
            console.error('[PaymentService] Transaction failed:', error.message);

            // Fallback to mock if API fails or for testing
            if (process.env.NODE_ENV === 'development') {
                console.warn('[PaymentService] API failed, falling back to Mock Transaction');
                return this.createMockTransaction(amount, method, transactionId);
            }

            return {
                transactionId: null,
                error: true,
                message: error.message
            };
        }
    }

    async checkStatus(transactionId: string) {
        const tx = this.transactions.get(transactionId);
        if (!tx) {
            console.warn('[PaymentService] Transaction not found:', transactionId);
            return 'FAILED';
        }

        if (tx.status === 'SUCCESS') return 'SUCCESS';

        try {
            const checkUrl = `${this.baseUrl}/${tx.orderId}/check`;
            const response = await fetch(checkUrl, {
                method: 'GET',
                headers: {
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${process.env.TOKEN}`,
                    'X-Machine-Token': process.env.TOKEN || ''
                }
            });

            if (!response.ok) {
                console.warn(`[PaymentService] Status check failed for ${tx.orderId}: ${response.status}`);
                return tx.status;
            }

            const data = await response.json();
            const remoteData = data.data || data;
            const remoteStatus = (remoteData.status || remoteData.transaction_status || '').toUpperCase();

            console.log(`[PaymentService] Status for ${tx.orderId}: ${remoteStatus}`);

            let newStatus: TransactionStatus = tx.status;
            if (['SETTLEMENT', 'SUCCESS', 'CAPTURE', 'PAID'].includes(remoteStatus)) {
                newStatus = 'SUCCESS';
            } else if (['CANCEL', 'DENY', 'EXPIRE', 'FAILED'].includes(remoteStatus)) {
                newStatus = 'FAILED';
            }

            if (newStatus !== tx.status) {
                tx.status = newStatus;
                this.emit('status-change', { transactionId, status: newStatus });
            }

            return newStatus;

        } catch (error: any) {
            console.warn('[PaymentService] Status check error:', error.message);
            return tx.status;
        }
    }

    private async createMockTransaction(amount: number, method: string, transactionId: string) {
        const orderId = `MOCK-${Date.now()}`;
        const paymentData = method === 'QRIS' || method === 'EWALLET_OVO'
            ? { type: 'qr_string', qrImage: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=MOCK-${orderId}` }
            : { type: 'virtual_account', bank: method.replace('VA_', ''), vaNumber: '8990' + Date.now().toString().slice(-8) };

        const transaction: Transaction = {
            id: transactionId,
            orderId: orderId,
            status: 'PENDING',
            amount,
            method: method as PaymentMethodType,
            paymentData,
            createdAt: Date.now()
        };

        this.transactions.set(transactionId, transaction);
        return { transactionId, paymentData };
    }

    getTransaction(transactionId: string) {
        return this.transactions.get(transactionId);
    }
}

export const paymentService = new PaymentService();
