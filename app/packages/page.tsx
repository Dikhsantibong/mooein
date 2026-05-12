'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useFlow, Template } from '../context/FlowContext';
import { motion } from 'framer-motion';
import { Sparkles, ImageIcon } from 'lucide-react';

export default function PackagesPage() {
    const router = useRouter();
    const { setTemplate, sessionStatus, timeLeft, setTimeLeft, resetFlow, config } = useFlow();
    const [templates, setTemplates] = useState<Template[]>(() => {
        if (typeof window !== 'undefined') {
            const cached = localStorage.getItem('templates_cache');
            if (cached) {
                try { return JSON.parse(cached); } catch (e) {}
            }
        }
        return [];
    });
    
    const [isLoading, setIsLoading] = useState(() => {
        if (typeof window !== 'undefined') {
            return !localStorage.getItem('templates_cache');
        }
        return true;
    });

    const [imageErrors, setImageErrors] = useState<Record<number, boolean>>({});
    const [selectedCategory, setSelectedCategory] = useState('All');

    // Fetch template list
    useEffect(() => {
        if (!config) return; // Wait for config

        const CACHE_KEY = 'templates_cache';
        const cachedData = localStorage.getItem(CACHE_KEY);

        const fetchTemplates = async () => {
            try {
                const res = await fetch(`${config.apiUrl}/api/templates`, {
                    headers: {
                        'Authorization': `Bearer ${config.token}`,
                        'X-Machine-Token': config.token
                    }
                });
                const data = await res.json();

                // Handle both raw array and { data: [] } formats
                const templateList = Array.isArray(data) ? data : (data.data || []);
                
                const newDataString = JSON.stringify(templateList);
                if (newDataString !== cachedData) {
                    setTemplates(templateList);
                    localStorage.setItem(CACHE_KEY, newDataString);
                    console.log(`[PackagesPage] Updated templates from API (${templateList.length})`);
                }
            } catch (err) {
                console.error("Failed to fetch templates:", err);
            } finally {
                if (!cachedData) setIsLoading(false);
            }
        };
        fetchTemplates();
    }, [config]);

    // Timer logic with warning and auto-redirect
    useEffect(() => {
        if (sessionStatus !== 'ACTIVE') {
            router.replace('/');
            return;
        }

        // Show warning at 60 seconds (1 minute remaining)
        if (timeLeft === 60) {
            alert('⚠️ Waktu tersisa 1 menit! Segera pilih template.');
        }

        // Auto-redirect when time expires (no confirmation)
        if (timeLeft <= 0) {
            resetFlow();
            router.replace('/');
            return;
        }

        const timer = setInterval(() => {
            setTimeLeft(Math.max(0, timeLeft - 1));
        }, 1000);

        return () => clearInterval(timer);
    }, [timeLeft, sessionStatus, router, setTimeLeft, resetFlow]);

    const categories = ['All', ...Array.from(new Set(templates.map(t => t.category).filter(Boolean)))];
    const filteredTemplates = selectedCategory === 'All'
        ? templates
        : templates.filter(t => t.category === selectedCategory);

    const handleSelect = async (baseTemplate: Template) => {
        if (!config) {
            alert("Sedang memuat konfigurasi...");
            return;
        }

        const CACHE_KEY = `template_detail_${baseTemplate.id}`;
        const cachedData = localStorage.getItem(CACHE_KEY);
        
        if (cachedData) {
            try {
                const fullTemplate = JSON.parse(cachedData);
                setTemplate(fullTemplate);
                router.push('/capture');
                
                // Fetch in background to update cache for next time
                fetchFullTemplate(baseTemplate, CACHE_KEY, false);
                return;
            } catch (e) {
                console.error("Failed to parse template detail cache", e);
            }
        }

        setIsLoading(true);
        await fetchFullTemplate(baseTemplate, CACHE_KEY, true);
    };

    const fetchFullTemplate = async (baseTemplate: Template, cacheKey: string, navigate: boolean) => {
        if (!config) return;
        
        try {
            // Fetch full template details with frames
            const res = await fetch(`${config.apiUrl}/api/templates/${baseTemplate.id}`, {
                headers: {
                    'Authorization': `Bearer ${config.token}`,
                    'X-Machine-Token': config.token
                }
            });
            const data = await res.json();

            // Handle optional .data wrapper in detail view
            const fullTemplate = data.data || data;
            
            localStorage.setItem(cacheKey, JSON.stringify(fullTemplate));

            if (navigate) {
                setTemplate(fullTemplate);
                router.push('/capture');
            }
        } catch (err) {
            console.error("Failed to fetch template details:", err);
            if (navigate) alert("Terjadi kesalahan saat mengambil detail template.");
        } finally {
            if (navigate) setIsLoading(false);
        }
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const container = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: {
                staggerChildren: 0.1
            }
        }
    };

    return (
        <div className="h-screen w-screen bg-[#B8FB3C] flex flex-col items-center p-8 md:p-14 relative overflow-hidden text-[#03045e] font-playful">
            {/* Simple Header */}
            <div className="w-full max-w-7xl flex justify-between items-end mb-6 z-10 border-b-4 border-[#03045e] pb-6">
                <div>
                    <h2 className="text-5xl landscape:text-7xl font-heading text-[#03045e] uppercase tracking-tighter mb-2">
                        Pilih Template
                    </h2>
                    <p className="text-xl text-[#03045e]/70 font-bold uppercase tracking-widest">
                        {filteredTemplates.length} Designs Visible
                    </p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="flex flex-col items-end">
                        <span className="text-xs font-black uppercase tracking-widest opacity-50">Session Ends In</span>
                        <span className={`text-4xl font-mono font-black ${timeLeft < 60 ? 'text-red-500 animate-pulse' : 'text-[#03045e]'}`}>
                            {formatTime(timeLeft)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Category Filter - Fixed Clipping with more padding and items-center */}
            {!isLoading && categories.length > 1 && (
                <div className="w-full max-w-7xl mb-4 z-10 flex gap-6 overflow-x-auto no-scrollbar py-8 px-6 items-center min-h-[100px]">
                    {categories.map((cat) => (
                        <button
                            key={cat || 'other'}
                            onClick={() => setSelectedCategory(String(cat || 'All'))}
                            className={`px-10 py-4 rounded-full text-base font-black uppercase tracking-widest transition-all duration-300 whitespace-nowrap border-2 border-[#03045e] shadow-sm relative ${selectedCategory === cat
                                ? 'bg-[#03045e] text-[#B8FB3C] scale-110 shadow-2xl z-20'
                                : 'bg-white/40 text-[#03045e] hover:bg-white/60 z-10'
                                }`}
                        >
                            {String(cat)}
                        </button>
                    ))}
                </div>
            )}

            <motion.div
                variants={container}
                initial="hidden"
                animate="show"
                className="grid grid-cols-2 landscape:grid-cols-3 gap-6 landscape:gap-10 w-full max-w-7xl z-10 overflow-y-auto pb-20 no-scrollbar"
            >
                {isLoading ? (
                    <div className="col-span-full flex flex-col items-center justify-center p-20 min-h-[50vh]">
                        <div className="w-16 h-16 border-4 border-[#03045e] border-t-transparent rounded-full animate-spin mb-6" />
                        <p className="text-[#03045e] font-black uppercase tracking-widest animate-pulse">Loading Designs...</p>
                    </div>
                ) : (
                    filteredTemplates.map((tpl) => (
                        <motion.div
                            key={tpl.id}
                            initial={{ opacity: 1, y: 0 }}
                            animate={{ opacity: 1, y: 0 }}
                        >
                            <div
                                onClick={() => handleSelect(tpl)}
                                className="group relative bg-white border-4 border-transparent hover:border-[#03045e] rounded-xl flex flex-col cursor-pointer transition-all duration-300 overflow-hidden shadow-sm hover:shadow-2xl"
                            >
                                <div className="relative w-full aspect-[2/3] p-4 flex items-center justify-center bg-gray-800">
                                    {!imageErrors[tpl.id] ? (
                                        <img
                                            src={tpl.template_image}
                                            alt={tpl.name}
                                            className="w-full h-full object-contain drop-shadow-xl group-hover:scale-105 transition-transform duration-500"
                                            onError={() => setImageErrors(prev => ({ ...prev, [tpl.id]: true }))}
                                        />
                                    ) : (
                                        <div className="flex flex-col items-center gap-3 opacity-30">
                                            <ImageIcon className="w-16 h-16 text-white" />
                                            <span className="text-[10px] uppercase font-bold tracking-widest text-white">No Preview</span>
                                        </div>
                                    )}
                                </div>

                                <div className="p-4 bg-white border-t border-gray-100 flex justify-between items-center">
                                    <div className="truncate pr-4">
                                        <h3 className="text-xl font-black text-[#03045e] uppercase tracking-tight truncate">{tpl.name}</h3>
                                        <p className="text-xs text-[#03045e]/50 font-bold uppercase tracking-wider">
                                            {tpl.frame_count} Frames
                                        </p>
                                    </div>
                                    <div className="w-8 h-8 rounded-full bg-[#03045e] text-[#B8FB3C] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Sparkles className="w-4 h-4" />
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    ))
                )}
            </motion.div>

            <button
                onClick={() => {
                    if (confirm("Cancel session? Payment will not be refunded.")) {
                        resetFlow();
                        router.push('/');
                    }
                }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[#03045e]/40 hover:text-red-600 uppercase tracking-widest text-[10px] font-bold transition-colors"
            >
                Cancel Session
            </button>
        </div>
    );
}