'use client';

import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Power, ArrowLeft, Settings, X, Save, Upload, RefreshCw, Trash2, AlertCircle, CheckCircle, Clock, Loader } from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';

export default function AdminPage() {
    const router = useRouter();
    const [isProcessing, setIsProcessing] = useState(false);
    const [machineId, setMachineId] = useState('');
    const [token, setToken] = useState('');
    const [apiUrl, setApiUrl] = useState('');

    // Upload Queue State
    const [queueStatus, setQueueStatus] = useState<{
        total: number; pending: number; uploading: number; completed: number; failed: number;
        items: any[];
    } | null>(null);
    const [isQueueLoading, setIsQueueLoading] = useState(false);

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    useEffect(() => {
        // Load current env
        const loadEnv = async () => {
             try {
                const env = await window.electronAPI.getEnv();
                setMachineId(env.machineId || '');
                setToken(env.token || '');
                setApiUrl(env.apiUrl || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000');
             } catch (err) {
                 console.error("Failed to load env", err);
             }
        };
        if (isSettingsOpen) {
            loadEnv();
            fetchQueueStatus();
        }
    }, [isSettingsOpen]);

    const handleSaveConfig = async () => {
        if (!machineId || !token) {
            alert("Machine ID dan Token tidak boleh kosong!");
            return;
        }

        if (confirm('Simpan konfigurasi dan restart aplikasi?')) {
            setIsProcessing(true);
            try {
                const res = await window.electronAPI.setEnv(machineId, token, apiUrl);
                if (res.error) {
                    alert('Gagal menyimpan config: ' + res.error);
                    setIsProcessing(false);
                } else {
                    // Success, restart
                    await window.electronAPI.restartApp();
                }
            } catch (err) {
                 console.error("Save config failed", err);
                 alert("Gagal menyimpan konfigurasi.");
                 setIsProcessing(false);
            }
        }
    };

    const handleRestart = async () => {
        if (confirm('🔄 Restart aplikasi?\n\nAplikasi akan dimulai ulang.')) {
            setIsProcessing(true);
            try {
                await window.electronAPI.restartApp();
            } catch (err) {
                console.error('Restart failed:', err);
                alert('Gagal restart aplikasi');
                setIsProcessing(false);
            }
        }
    };

    const handleQuit = async () => {
        if (confirm('❌ Tutup aplikasi?\n\nAplikasi akan ditutup sepenuhnya.')) {
            setIsProcessing(true);
            try {
                await window.electronAPI.quitApp();
            } catch (err) {
                console.error('Quit failed:', err);
                alert('Gagal menutup aplikasi');
                setIsProcessing(false);
            }
        }
    };

    // ── Upload Queue Management ──

    const fetchQueueStatus = useCallback(async () => {
        try {
            setIsQueueLoading(true);
            const status = await window.electronAPI.getUploadQueueStatus();
            setQueueStatus(status);
        } catch (err) {
            console.error('[Admin] Failed to fetch queue status:', err);
        } finally {
            setIsQueueLoading(false);
        }
    }, []);

    // Auto-refresh queue status every 5 seconds
    useEffect(() => {
        fetchQueueStatus();
        const interval = setInterval(fetchQueueStatus, 5000);
        return () => clearInterval(interval);
    }, [fetchQueueStatus]);

    const handleRetryUpload = async (queueId: string) => {
        await window.electronAPI.retryUpload(queueId);
        await fetchQueueStatus();
    };

    const handleRetryAll = async () => {
        await window.electronAPI.retryAllFailed();
        await fetchQueueStatus();
    };

    const handleClearCompleted = async () => {
        await window.electronAPI.clearCompletedUploads();
        await fetchQueueStatus();
    };

    const handleRemoveUpload = async (queueId: string) => {
        if (confirm('Hapus item ini dari antrian? File temp akan dihapus.')) {
            await window.electronAPI.removeUpload(queueId);
            await fetchQueueStatus();
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'pending': return <Clock className="w-4 h-4 text-yellow-400" />;
            case 'uploading': return <Loader className="w-4 h-4 text-blue-400 animate-spin" />;
            case 'completed': return <CheckCircle className="w-4 h-4 text-green-400" />;
            case 'failed': return <AlertCircle className="w-4 h-4 text-red-400" />;
            default: return null;
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'pending': return 'text-yellow-400';
            case 'uploading': return 'text-blue-400';
            case 'completed': return 'text-green-400';
            case 'failed': return 'text-red-400';
            default: return 'text-white/50';
        }
    };

    return (
        <div className="h-screen w-screen bg-gradient-to-br from-[#03045e] to-[#0077b6] flex flex-col items-center justify-center p-10 font-playful relative overflow-hidden">
            
            {/* Settings Button */}
             <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                onClick={() => setIsSettingsOpen(true)}
                className="absolute top-10 right-10 p-4 rounded-full bg-white/10 backdrop-blur-md border-2 border-white/30 text-white hover:bg-[#B8FB3C] hover:text-[#03045e] hover:border-[#B8FB3C] transition-all z-10"
            >
                <Settings className="w-8 h-8" />
            </motion.button>

            {/* Header */}
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center mb-16"
            >
                <h1 className="text-6xl font-heading text-[#B8FB3C] mb-4 uppercase tracking-tight">
                    Admin Panel
                </h1>
                <p className="text-xl text-white/60 uppercase tracking-widest font-bold">
                    Kontrol Aplikasi
                </p>
            </motion.div>

            {/* Control Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-4xl mb-12">
                {/* Restart Button */}
                <motion.button
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.1 }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleRestart}
                    disabled={isProcessing}
                    className="group relative bg-white/10 backdrop-blur-xl border-4 border-[#B8FB3C] rounded-3xl p-12 flex flex-col items-center gap-6 hover:bg-[#B8FB3C]/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <div className="w-32 h-32 rounded-full bg-[#B8FB3C] flex items-center justify-center group-hover:rotate-180 transition-transform duration-500">
                        <RotateCcw className="w-16 h-16 text-[#03045e]" strokeWidth={3} />
                    </div>
                    <div className="text-center">
                        <h2 className="text-4xl font-black text-[#B8FB3C] uppercase tracking-tight mb-2">
                            Restart
                        </h2>
                        <p className="text-white/70 text-sm uppercase tracking-widest font-bold">
                            Mulai Ulang Aplikasi
                        </p>
                    </div>
                </motion.button>

                {/* Quit Button */}
                <motion.button
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.2 }}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleQuit}
                    disabled={isProcessing}
                    className="group relative bg-white/10 backdrop-blur-xl border-4 border-red-400 rounded-3xl p-12 flex flex-col items-center gap-6 hover:bg-red-400/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <div className="w-32 h-32 rounded-full bg-red-400 flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                        <Power className="w-16 h-16 text-white" strokeWidth={3} />
                    </div>
                    <div className="text-center">
                        <h2 className="text-4xl font-black text-red-400 uppercase tracking-tight mb-2">
                            Tutup
                        </h2>
                        <p className="text-white/70 text-sm uppercase tracking-widest font-bold">
                            Keluar dari Aplikasi
                        </p>
                    </div>
                </motion.button>
            </div>

            {/* Upload Queue Monitor */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="w-full max-w-4xl mb-8"
            >
                <div className="bg-white/10 backdrop-blur-xl border-2 border-white/20 rounded-3xl p-6">
                    {/* Queue Header */}
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[#B8FB3C]/20 flex items-center justify-center">
                                <Upload className="w-5 h-5 text-[#B8FB3C]" />
                            </div>
                            <div>
                                <h3 className="text-lg font-black text-white uppercase tracking-tight">Upload Queue</h3>
                                <p className="text-xs text-white/40 font-bold uppercase tracking-widest">
                                    {queueStatus ? `${queueStatus.total} total` : 'Loading...'}
                                </p>
                            </div>
                        </div>
                        <button
                            onClick={fetchQueueStatus}
                            disabled={isQueueLoading}
                            className="p-2 rounded-full bg-white/10 text-white/60 hover:bg-white/20 hover:text-white transition-all disabled:opacity-50"
                        >
                            <RefreshCw className={`w-5 h-5 ${isQueueLoading ? 'animate-spin' : ''}`} />
                        </button>
                    </div>

                    {/* Queue Stats */}
                    {queueStatus && queueStatus.total > 0 && (
                        <>
                            <div className="grid grid-cols-4 gap-3 mb-4">
                                <div className="bg-yellow-500/10 rounded-xl p-3 text-center border border-yellow-500/20">
                                    <div className="text-2xl font-black text-yellow-400">{queueStatus.pending}</div>
                                    <div className="text-[9px] font-bold text-yellow-400/60 uppercase tracking-widest">Pending</div>
                                </div>
                                <div className="bg-blue-500/10 rounded-xl p-3 text-center border border-blue-500/20">
                                    <div className="text-2xl font-black text-blue-400">{queueStatus.uploading}</div>
                                    <div className="text-[9px] font-bold text-blue-400/60 uppercase tracking-widest">Uploading</div>
                                </div>
                                <div className="bg-green-500/10 rounded-xl p-3 text-center border border-green-500/20">
                                    <div className="text-2xl font-black text-green-400">{queueStatus.completed}</div>
                                    <div className="text-[9px] font-bold text-green-400/60 uppercase tracking-widest">Done</div>
                                </div>
                                <div className="bg-red-500/10 rounded-xl p-3 text-center border border-red-500/20">
                                    <div className="text-2xl font-black text-red-400">{queueStatus.failed}</div>
                                    <div className="text-[9px] font-bold text-red-400/60 uppercase tracking-widest">Failed</div>
                                </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-2 mb-4">
                                {queueStatus.failed > 0 && (
                                    <button
                                        onClick={handleRetryAll}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-yellow-500/20 text-yellow-400 text-xs font-bold uppercase tracking-wider hover:bg-yellow-500/30 transition-colors border border-yellow-500/20"
                                    >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        Retry Semua Gagal
                                    </button>
                                )}
                                {queueStatus.completed > 0 && (
                                    <button
                                        onClick={handleClearCompleted}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-green-500/20 text-green-400 text-xs font-bold uppercase tracking-wider hover:bg-green-500/30 transition-colors border border-green-500/20"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Bersihkan Selesai
                                    </button>
                                )}
                            </div>

                            {/* Queue Items */}
                            <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar">
                                {queueStatus.items.map((item: any) => (
                                    <div
                                        key={item.id}
                                        className="bg-black/20 rounded-xl p-3 flex items-center gap-3 border border-white/5"
                                    >
                                        {getStatusIcon(item.status)}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-mono text-white/80 truncate">
                                                    {item.sessionId}
                                                </span>
                                                <span className={`text-[9px] font-black uppercase tracking-wider ${getStatusColor(item.status)}`}>
                                                    {item.status}
                                                </span>
                                            </div>
                                            <div className="text-[10px] text-white/30 mt-0.5">
                                                {new Date(item.createdAt).toLocaleString('id-ID')}
                                                {item.retryCount > 0 && (
                                                    <span className="ml-2 text-yellow-400/60">
                                                        Retry: {item.retryCount}/{item.maxRetries}
                                                    </span>
                                                )}
                                            </div>
                                            {item.lastError && (
                                                <div className="text-[10px] text-red-400/70 mt-1 truncate">
                                                    ⚠ {item.lastError}
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex gap-1 shrink-0">
                                            {item.status === 'failed' && (
                                                <button
                                                    onClick={() => handleRetryUpload(item.id)}
                                                    className="p-1.5 rounded-lg bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 transition-colors"
                                                    title="Retry"
                                                >
                                                    <RefreshCw className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            {(item.status === 'failed' || item.status === 'completed') && (
                                                <button
                                                    onClick={() => handleRemoveUpload(item.id)}
                                                    className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
                                                    title="Hapus"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}

                    {/* Empty State */}
                    {queueStatus && queueStatus.total === 0 && (
                        <div className="text-center py-6 text-white/30">
                            <CheckCircle className="w-10 h-10 mx-auto mb-2 opacity-50" />
                            <p className="text-xs font-bold uppercase tracking-widest">Antrian kosong</p>
                            <p className="text-[10px] mt-1">Semua upload telah selesai</p>
                        </div>
                    )}
                </div>
            </motion.div>

            {/* Back Button */}
            <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                onClick={() => router.push('/')}
                className="flex items-center gap-3 px-8 py-4 rounded-full bg-white/10 backdrop-blur-xl border-2 border-white/30 text-white hover:bg-white/20 transition-all"
            >
                <ArrowLeft className="w-6 h-6" />
                <span className="font-black uppercase tracking-widest">Kembali</span>
            </motion.button>

            {/* Settings Modal */}
            {isSettingsOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="absolute inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-6"
                >
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="bg-[#03045e] w-full max-w-2xl rounded-3xl border-4 border-[#B8FB3C] p-8 shadow-2xl relative"
                    >
                        <button 
                            onClick={() => setIsSettingsOpen(false)}
                            className="absolute top-4 right-4 p-2 text-white/50 hover:text-white transition-colors"
                        >
                            <X className="w-8 h-8" />
                        </button>

                        <h2 className="text-3xl font-black text-[#B8FB3C] uppercase tracking-tight mb-8 text-center flex items-center justify-center gap-4">
                            <Settings className="w-8 h-8" />
                            Konfigurasi Mesin
                        </h2>
                        
                        <div className="space-y-6">
                            {/* Machine ID */}
                            <div className="space-y-2">
                                <label className="text-white/70 text-sm uppercase tracking-widest font-bold">Machine ID</label>
                                <input 
                                    type="text" 
                                    value={machineId || ''}
                                    onChange={(e) => setMachineId(e.target.value)}
                                    className="w-full bg-black/20 border-2 border-white/10 rounded-xl p-4 text-white font-mono focus:border-[#B8FB3C] outline-none transition-colors"
                                    placeholder="e.g. 1"
                                />
                            </div>

                            {/* API URL */}
                            <div className="space-y-2">
                                <label className="text-white/70 text-sm uppercase tracking-widest font-bold">API URL (Backend)</label>
                                <input 
                                    type="text" 
                                    value={apiUrl || ''}
                                    onChange={(e) => setApiUrl(e.target.value)}
                                    className="w-full bg-black/20 border-2 border-white/10 rounded-xl p-4 text-white font-mono focus:border-[#B8FB3C] outline-none transition-colors"
                                    placeholder="e.g. https://mooeinsnap.com"
                                />
                            </div>

                            {/* Token */}
                            <div className="space-y-2">
                                <label className="text-white/70 text-sm uppercase tracking-widest font-bold">API Token</label>
                                <textarea 
                                    value={token || ''}
                                    onChange={(e) => setToken(e.target.value)}
                                    className="w-full bg-black/20 border-2 border-white/10 rounded-xl p-4 text-white font-mono focus:border-[#B8FB3C] outline-none transition-colors h-32 resize-none text-xs"
                                    placeholder="Paste token here..."
                                />
                            </div>

                            {/* Upload Queue Summary */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <label className="text-white/70 text-sm uppercase tracking-widest font-bold flex items-center gap-2">
                                        <Upload className="w-4 h-4" />
                                        Antrian Upload
                                    </label>
                                    <button
                                        onClick={fetchQueueStatus}
                                        className="text-white/40 hover:text-white transition-colors"
                                    >
                                        <RefreshCw className={`w-4 h-4 ${isQueueLoading ? 'animate-spin' : ''}`} />
                                    </button>
                                </div>

                                <div className="bg-black/20 rounded-xl p-4 border-2 border-white/10">
                                    {queueStatus ? (
                                        <>
                                            <div className="grid grid-cols-4 gap-2 mb-3">
                                                <div className="text-center">
                                                    <div className={`text-xl font-black ${queueStatus.pending > 0 ? 'text-yellow-400' : 'text-white/20'}`}>
                                                        {queueStatus.pending}
                                                    </div>
                                                    <div className="text-[8px] font-bold text-white/30 uppercase tracking-widest">Pending</div>
                                                </div>
                                                <div className="text-center">
                                                    <div className={`text-xl font-black ${queueStatus.uploading > 0 ? 'text-blue-400' : 'text-white/20'}`}>
                                                        {queueStatus.uploading}
                                                    </div>
                                                    <div className="text-[8px] font-bold text-white/30 uppercase tracking-widest">Proses</div>
                                                </div>
                                                <div className="text-center">
                                                    <div className={`text-xl font-black ${queueStatus.failed > 0 ? 'text-red-400' : 'text-white/20'}`}>
                                                        {queueStatus.failed}
                                                    </div>
                                                    <div className="text-[8px] font-bold text-white/30 uppercase tracking-widest">Gagal</div>
                                                </div>
                                                <div className="text-center">
                                                    <div className={`text-xl font-black ${queueStatus.completed > 0 ? 'text-green-400' : 'text-white/20'}`}>
                                                        {queueStatus.completed}
                                                    </div>
                                                    <div className="text-[8px] font-bold text-white/30 uppercase tracking-widest">Selesai</div>
                                                </div>
                                            </div>

                                            {/* Quick Actions */}
                                            {(queueStatus.failed > 0 || queueStatus.completed > 0) && (
                                                <div className="flex gap-2 pt-2 border-t border-white/5">
                                                    {queueStatus.failed > 0 && (
                                                        <button
                                                            onClick={handleRetryAll}
                                                            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-yellow-500/10 text-yellow-400 text-[10px] font-bold uppercase tracking-wider hover:bg-yellow-500/20 transition-colors"
                                                        >
                                                            <RefreshCw className="w-3 h-3" />
                                                            Retry Gagal
                                                        </button>
                                                    )}
                                                    {queueStatus.completed > 0 && (
                                                        <button
                                                            onClick={handleClearCompleted}
                                                            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-green-500/10 text-green-400 text-[10px] font-bold uppercase tracking-wider hover:bg-green-500/20 transition-colors"
                                                        >
                                                            <Trash2 className="w-3 h-3" />
                                                            Hapus Selesai
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {queueStatus.total === 0 && (
                                                <p className="text-center text-white/20 text-[10px] font-bold uppercase tracking-widest">
                                                    ✓ Semua foto telah terupload
                                                </p>
                                            )}
                                        </>
                                    ) : (
                                        <p className="text-center text-white/20 text-xs animate-pulse">Memuat...</p>
                                    )}
                                </div>
                            </div>

                            <div className="flex justify-end pt-4 gap-4">
                                <button
                                    onClick={() => setIsSettingsOpen(false)}
                                    className="px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-white/70 hover:text-white transition-colors"
                                >
                                    Batal
                                </button>
                                <button
                                    onClick={handleSaveConfig}
                                    disabled={isProcessing}
                                    className="bg-[#B8FB3C] text-[#03045e] px-8 py-3 rounded-xl font-black uppercase tracking-widest hover:scale-105 transition-transform disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                >
                                    <Save className="w-5 h-5" />
                                    {isProcessing ? 'Menyimpan...' : 'Simpan & Restart'}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}

            {/* Processing Overlay */}
            {isProcessing && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50"
                >
                    <div className="text-center">
                        <div className="w-24 h-24 border-8 border-[#B8FB3C] border-t-transparent rounded-full animate-spin mb-6" />
                        <p className="text-2xl font-black text-white uppercase tracking-widest">
                            Memproses...
                        </p>
                    </div>
                </motion.div>
            )}
        </div>
    );
}
