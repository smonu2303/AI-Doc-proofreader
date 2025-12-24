
import React, { useState, useCallback, useRef, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'framer-motion';
import { analyzeImageForProofreading } from '../services/geminiService';
import { updateUserCredits, logActivity } from '../services/firebaseService';
import ImageUpload from './ImageUpload';
import type { UserProfile, BlazeError } from '../types';

const MOCK_SIGN_IN = true; // Match the setting in App.tsx

interface ImageAnalysisModeProps {
    currentUser: User;
    userProfile: UserProfile;
    onSwitchMode: () => void;
}

type Status = 'idle' | 'analyzing' | 'ready' | 'error';

const fileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
};

const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
};


const ImageAnalysisMode: React.FC<ImageAnalysisModeProps> = ({ currentUser, userProfile, onSwitchMode }) => {
    const [file, setFile] = useState<File | null>(null);
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [status, setStatus] = useState<Status>('idle');
    const [errorMessage, setErrorMessage] = useState<string>('');
    const [localUserProfile, setLocalUserProfile] = useState(userProfile);
    const [errors, setErrors] = useState<BlazeError[]>([]);
    const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
    const [activeError, setActiveError] = useState<{ error: BlazeError; top: number; left: number } | null>(null);
    const [activeErrorKey, setActiveErrorKey] = useState<string | null>(null);
    const imageContainerRef = useRef<HTMLDivElement>(null);

    const resetState = () => {
        setFile(null);
        setImageUrl(null);
        setStatus('idle');
        setErrorMessage('');
        setErrors([]);
        setActiveError(null);
    };

    const handleFileSelect = useCallback(async (selectedFile: File) => {
        resetState();
        setStatus('ready'); // Go to ready state to show the image and analyze button
        setFile(selectedFile);
        const url = await fileToDataUrl(selectedFile);
        setImageUrl(url);
    }, []);

    const handleAnalyze = async () => {
        if (!file || !currentUser || !localUserProfile) return;

        if (!localUserProfile.isAdmin && localUserProfile.credits < 1) {
            setErrorMessage("Insufficient credits. You need at least 1 credit to analyze an image.");
            setStatus('error');
            return;
        }

        setStatus('analyzing');
        setErrors([]);
        setErrorMessage('');

        try {
            const base64Data = await fileToBase64(file);
            const image = { data: base64Data, mimeType: file.type };
            
            const result = await analyzeImageForProofreading(image);
            
            const errorsWithKeys = result.errors.map((error, index) => ({
                ...error,
                key: `img-e${index}`
            }));

            setErrors(errorsWithKeys);
            setStatus('ready');

            if (!localUserProfile.isAdmin && result.errors.length > 0) {
                const newCredits = localUserProfile.credits - 1;
                if (MOCK_SIGN_IN) {
                    setLocalUserProfile(profile => ({ ...profile!, credits: newCredits }));
                } else {
                    await updateUserCredits(currentUser.uid, newCredits);
                }
            }
            
            if (!MOCK_SIGN_IN) {
                 await logActivity(
                    currentUser.uid, 
                    currentUser.email || 'Unknown', 
                    'ANALYSIS_IMAGE', 
                    `Analyzed Image: ${file.name}`
                );
            }
            
        } catch (error) {
            console.error("Analysis failed:", error);
            const message = error instanceof Error ? error.message : "An unknown error occurred.";
            setErrorMessage(`Analysis failed. ${message}`);
            setStatus('error');
        }
    };

    useEffect(() => {
        const handleClickOutside = () => setActiveError(null);
        if (activeError) {
            document.addEventListener('click', handleClickOutside);
        }
        return () => document.removeEventListener('click', handleClickOutside);
    }, [activeError]);

    const handleHighlightClick = (e: React.MouseEvent, error: BlazeError) => {
        e.stopPropagation();
        const highlightEl = e.currentTarget as HTMLDivElement;
        const top = highlightEl.offsetTop + highlightEl.offsetHeight;
        const left = highlightEl.offsetLeft;
        setActiveError({ error, top, left });
    };

    const handleErrorSidebarClick = (error: BlazeError) => {
        setActiveErrorKey(error.key);
        setTimeout(() => setActiveErrorKey(null), 2500);

        if (!imageContainerRef.current) return;
        const highlightElement = imageContainerRef.current.querySelector(`[data-key="${error.key}"]`) as HTMLElement;
        if (highlightElement) {
            highlightElement.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });

            const top = highlightElement.offsetTop + highlightElement.offsetHeight;
            const left = highlightElement.offsetLeft;
            setActiveError({ error, top, left });
        }
    };
    
    useEffect(() => {
        const container = imageContainerRef.current;
        if (!container) return;
        const imageElement = container.querySelector('img');
        if (!imageElement) return;

        const resizeObserver = new ResizeObserver(() => {
            setImageSize({ width: imageElement.clientWidth, height: imageElement.clientHeight });
        });
        resizeObserver.observe(imageElement);
        return () => resizeObserver.disconnect();
    }, [imageUrl]);

    const isAnalyzing = status === 'analyzing';
    const totalSpellingErrors = errors.filter(e => e.errorType === 'spelling').length;
    const totalGrammarErrors = errors.filter(e => e.errorType === 'grammar').length;

    return (
        <div className="w-full h-full flex flex-col items-center justify-start pt-20 sm:pt-24 lg:pt-32">
            <button onClick={onSwitchMode} className="absolute top-20 left-6 z-30 flex items-center gap-2 px-4 py-2 bg-slate-700/80 text-slate-200 rounded-md hover:bg-slate-600 transition-colors shadow-lg">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                <span>Switch Mode</span>
            </button>
            
            {!file ? (
                <motion.div
                    initial={{ opacity: 0.0, y: 40 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3, duration: 0.8, ease: "easeInOut" }}
                    className="relative w-full max-w-4xl flex flex-col gap-4 items-center justify-center px-4 text-center"
                >
                    <div className="text-4xl md:text-7xl font-bold text-white flex items-center gap-4">
                        Image Proofreader
                        <span className="text-lg font-bold text-purple-300 bg-purple-600/50 border border-purple-500 px-3 py-1 rounded-full">NEW</span>
                    </div>
                    <div className="font-extralight text-base md:text-2xl text-slate-300 py-4 max-w-3xl">
                        Upload an image to find and correct spelling & grammar errors with pixel-perfect precision.
                    </div>
                    <div className="w-full max-w-2xl mt-6">
                        <ImageUpload onFileSelect={handleFileSelect} />
                    </div>
                </motion.div>
            ) : (
                <div className="w-full h-full bg-slate-800/60 backdrop-blur-sm border border-slate-700 shadow-2xl rounded-lg overflow-hidden p-4 flex flex-col animate-scaleIn">
                    <div className="flex flex-wrap items-center justify-between mb-4 border-b border-slate-700 pb-4 gap-4">
                        <div className="flex items-center gap-2">
                            <button onClick={resetState} disabled={isAnalyzing} className="flex items-center gap-2 px-4 py-2 bg-slate-700 text-slate-200 rounded-md hover:bg-slate-600 transition-colors disabled:opacity-50">New Image</button>
                            <button onClick={handleAnalyze} disabled={isAnalyzing} className="flex items-center justify-center gap-2 px-4 py-2 w-36 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                                {isAnalyzing ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : <span>Analyze</span>}
                            </button>
                        </div>
                        <div className="flex items-center gap-x-6 gap-y-2 text-sm text-slate-400">
                           <div className="flex items-center gap-2" title={`${totalSpellingErrors} spelling errors found`}><div className="w-4 h-4 bg-yellow-400/50 border border-yellow-500 rounded-sm"></div><span>Spelling: <span className="font-bold text-white">{totalSpellingErrors}</span></span></div>
                           <div className="flex items-center gap-2" title={`${totalGrammarErrors} grammar errors found`}><div className="w-4 h-4 bg-cyan-400/50 border border-cyan-500 rounded-sm"></div><span>Grammar: <span className="font-bold text-white">{totalGrammarErrors}</span></span></div>
                        </div>
                    </div>

                    <div className="flex-grow flex gap-4 mt-4 overflow-hidden">
                        <div ref={imageContainerRef} className="relative flex-grow h-full overflow-auto bg-slate-900 flex justify-center items-start p-4 rounded-md">
                            <div className="relative inline-block">
                                <img src={imageUrl!} alt="For analysis" className="max-w-full max-h-full block" />
                                <div className="absolute top-0 left-0 pointer-events-none" style={{ width: imageSize.width, height: imageSize.height }}>
                                    {errors.map(error => {
                                        const highlightClass = error.errorType === 'spelling' ? 'bg-yellow-500/30 hover:bg-yellow-500/50' : 'bg-cyan-500/30 hover:bg-cyan-500/50';
                                        return (
                                            <div
                                                key={error.key}
                                                data-key={error.key}
                                                title={`Error: ${error.incorrectPhrase}`}
                                                className={`absolute cursor-pointer pointer-events-auto ${highlightClass} ${activeErrorKey === error.key ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}`}
                                                style={{ left: `${error.boundingBox.x * 100}%`, top: `${error.boundingBox.y * 100}%`, width: `${error.boundingBox.width * 100}%`, height: `${error.boundingBox.height * 100}%` }}
                                                onClick={(e) => handleHighlightClick(e, error)}
                                            ></div>
                                        );
                                    })}
                                </div>
                                {isAnalyzing && ( <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex flex-col items-center justify-center z-20"><div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div><p className="mt-4 text-white font-semibold">Analyzing image with AI...</p></div> )}
                                {status === 'error' && ( <div className="absolute inset-0 bg-red-900/50 backdrop-blur-sm flex flex-col items-center justify-center z-20 text-center p-4"><h3 className="text-xl font-bold text-white">Analysis Failed</h3><p className="mt-2 text-red-200">{errorMessage}</p></div> )}
                                {activeError && (
                                    <div className="absolute z-50 bg-slate-800 rounded-md shadow-2xl border border-slate-600 text-sm animate-scaleIn w-72" style={{ top: `${activeError.top}px`, left: `${activeError.left}px` }} onClick={(e) => e.stopPropagation()} >
                                        <div className="p-3">
                                            <h4 className="font-semibold text-slate-200 capitalize pb-2 mb-2 border-b border-slate-700">{activeError.error.errorType} Suggestion</h4>
                                            <p className="text-xs text-slate-400">Original:</p><p className="p-2 rounded bg-red-900/50 text-red-200 line-through font-mono text-xs">{activeError.error.incorrectPhrase}</p>
                                            <p className="text-xs text-slate-400 mt-2">Suggestion:</p><p className="p-2 rounded bg-green-900/50 text-green-200 font-medium">{activeError.error.suggestedPhrase}</p>
                                            {activeError.error.explanation && <p className="mt-2 text-xs italic text-slate-400">"{activeError.error.explanation}"</p>}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                         <div className="w-full md:w-[280px] flex-shrink-0 bg-slate-900/50 border border-slate-700 rounded-lg p-3 flex flex-col overflow-hidden">
                            <h3 className="text-lg font-semibold text-white mb-3 px-1">Detected Errors</h3>
                            <div className="flex-grow overflow-y-auto pr-1 -mr-1 space-y-2">
                                {errors.length > 0 ? (
                                    errors.map(error => (
                                       <button key={error.key} onClick={() => handleErrorSidebarClick(error)} className={`w-full text-left p-2 rounded-md transition-colors duration-200 ${activeErrorKey === error.key ? 'bg-slate-700 ring-2 ring-purple-500' : 'hover:bg-slate-700/50'}`}>
                                            <p className={`font-semibold truncate text-sm ${error.errorType === 'spelling' ? 'text-yellow-400' : 'text-cyan-400'}`} title={error.incorrectPhrase}>
                                                {error.incorrectPhrase}
                                            </p>
                                            <p className="text-xs text-slate-300 mt-1 truncate">→ <span className="font-medium text-white">{error.suggestedPhrase}</span></p>
                                       </button>
                                   ))
                                ) : ( <div className="flex flex-col items-center justify-center h-full text-center text-slate-500 p-4"><p className="font-medium">No errors found yet. Click 'Analyze' to start.</p></div> )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ImageAnalysisMode;
