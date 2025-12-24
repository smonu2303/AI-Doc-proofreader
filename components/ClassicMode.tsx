
import React, { useState, useCallback } from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'framer-motion';

import { analyzeText, analyzeImageText, type AnalysisResult } from '../services/geminiService';
import { updateUserCredits, logActivity } from '../services/firebaseService';
import FileUpload from './FileUpload';
import PdfViewer from './PdfViewer';
import StatusIndicator from './StatusIndicator';
import type { UserProfile, GrammarSuggestion } from '../types';

// Make pdfjsLib available globally
declare const pdfjsLib: any;
const MOCK_SIGN_IN = true; // Match the setting in App.tsx

type Status = 'idle' | 'parsing' | 'checking' | 'ready' | 'error';

interface ClassicModeProps {
    currentUser: User;
    userProfile: UserProfile;
    onSwitchMode: () => void;
    dictionary: Set<string>;
    addToDictionary: (word: string) => void;
}

const features = [
    {
        icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        ),
        title: "Smart Spelling & Grammar",
        description: "Go beyond basic checks. Our AI understands context to find complex errors in spelling, grammar, and punctuation."
    },
    {
        icon: (
             <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v.01" /><path d="M20.25 12A8.25 8.25 0 114.5 5.513" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ),
        title: "Credit-Based Usage",
        description: "New users get 4 free credits. Each page analyzed costs just one credit, putting you in control."
    },
    {
        icon: (
             <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
        ),
        title: "Scanned PDF Support",
        description: "Automatically extracts text from scanned documents and images for proofreading using advanced OCR."
    },
    {
        icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
        ),
        title: "Secure & Private",
        description: "Your documents are processed securely and are never stored on our servers after analysis."
    }
];

const featureVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const featuresContainerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.2,
      delayChildren: 0.5,
    },
  },
};


const ClassicMode: React.FC<ClassicModeProps> = ({ currentUser, userProfile, onSwitchMode, dictionary, addToDictionary }) => {
    const [file, setFile] = useState<File | null>(null);
    const [status, setStatus] = useState<Status>('idle');
    const [errorMessage, setErrorMessage] = useState<string>('');
    const [misspelledWords, setMisspelledWords] = useState<Map<string, string[]>>(new Map());
    const [grammarMistakes, setGrammarMistakes] = useState<Map<string, GrammarSuggestion>>(new Map());
    
    const [localUserProfile, setLocalUserProfile] = useState(userProfile);

    const resetState = () => {
        setFile(null);
        setStatus('idle');
        setErrorMessage('');
        setMisspelledWords(new Map());
        setGrammarMistakes(new Map());
    };

    const handleFileSelect = useCallback(async (selectedFile: File) => {
        if (!selectedFile || !currentUser || !localUserProfile) return;

        resetState();
        setFile(selectedFile);
        setStatus('parsing');

        try {
            pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;

            const arrayBuffer = await selectedFile.arrayBuffer();
            const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;

            if (!localUserProfile.isAdmin && localUserProfile.credits < pdf.numPages) {
                setErrorMessage(`Insufficient credits. This PDF has ${pdf.numPages} pages, but you only have ${localUserProfile.credits} credits.`);
                setStatus('error');
                return;
            }
            
            let fullText = '';
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                fullText += textContent.items.map((item: any) => item.str).join(' ');
                fullText += '\n';
            }

            let analysisResult: AnalysisResult;

            if (fullText.trim().length < 200 * pdf.numPages) {
                setStatus('parsing');
                const pageImages: { data: string, mimeType: string }[] = [];
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const viewport = page.getViewport({ scale: 1.5 });
                    const canvas = document.createElement('canvas');
                    const context = canvas.getContext('2d')!;
                    canvas.height = viewport.height;
                    canvas.width = viewport.width;
                    await page.render({ canvasContext: context, viewport: viewport }).promise;
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                    pageImages.push({ data: dataUrl.split(',')[1], mimeType: 'image/jpeg' });
                }
                
                if (pageImages.length === 0) {
                    setStatus('ready');
                    return;
                }
                setStatus('checking');
                analysisResult = await analyzeImageText(pageImages);
            } else {
                if (fullText.trim().length === 0) {
                    setStatus('ready');
                    return;
                }
                setStatus('checking');
                analysisResult = await analyzeText(fullText);
            }
            
            const spellingMap = new Map<string, string[]>();
            analysisResult.spelling.forEach(correction => {
                if (correction.word && Array.isArray(correction.suggestions)) {
                    spellingMap.set(correction.word.toLowerCase(), correction.suggestions);
                }
            });
            setMisspelledWords(spellingMap);

            const grammarMap = new Map<string, GrammarSuggestion>();
            analysisResult.grammar.forEach(correction => {
                if (correction.incorrectPhrase && correction.suggestedPhrase) {
                    grammarMap.set(correction.incorrectPhrase.toLowerCase(), {
                        suggestion: correction.suggestedPhrase,
                        explanation: correction.explanation,
                    });
                }
            });
            setGrammarMistakes(grammarMap);
            
            if (!localUserProfile.isAdmin) {
                const newCredits = localUserProfile.credits - pdf.numPages;
                if (MOCK_SIGN_IN) {
                    console.log(`[MOCK] Deducting ${pdf.numPages} credits. New balance: ${newCredits}`);
                    setLocalUserProfile(profile => ({ ...profile!, credits: newCredits }));
                } else {
                    await updateUserCredits(currentUser.uid, newCredits);
                }
            }
            
            // Log Activity
            if (!MOCK_SIGN_IN) {
                 await logActivity(
                    currentUser.uid, 
                    currentUser.email || 'Unknown', 
                    'ANALYSIS_CLASSIC', 
                    `Analyzed ${selectedFile.name} (${pdf.numPages} pages)`
                );
            }

            setStatus('ready');

        } catch (error) {
            console.error(error);
            const message = error instanceof Error ? error.message : 'An unknown error occurred.';
            setErrorMessage(`Failed to process PDF. ${message}`);
            setStatus('error');
        }
    }, [currentUser, localUserProfile]);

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
                    className="relative flex flex-col gap-4 items-center justify-center px-4 text-center"
                >
                    <div className="text-4xl md:text-7xl font-bold text-white">
                        Classic Mode
                    </div>
                    <div className="font-extralight text-base md:text-2xl text-slate-300 py-4 max-w-3xl">
                        Upload your PDF and let AI find spelling and grammar mistakes with smart correction suggestions.
                    </div>
                    <div className="w-full max-w-2xl mt-6">
                        <FileUpload onFileSelect={handleFileSelect} />
                    </div>
                    <motion.div
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-16 w-full max-w-6xl"
                        variants={featuresContainerVariants}
                        initial="hidden"
                        whileInView="visible"
                        viewport={{ once: true }}
                    >
                        {features.map((feature, index) => (
                            <motion.div 
                                key={index} 
                                className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-lg p-6 text-left"
                                variants={featureVariants}
                            >
                                <div className="flex items-center justify-center w-12 h-12 rounded-full bg-slate-700/50 border border-slate-600 mb-4">
                                    {feature.icon}
                                </div>
                                <h3 className="text-lg font-semibold text-white mb-2">{feature.title}</h3>
                                <p className="text-sm text-slate-400">{feature.description}</p>
                            </motion.div>
                        ))}
                    </motion.div>
                </motion.div>
            ) : (
                <div className="w-full h-full flex flex-col items-center justify-center">
                    {(status === 'parsing' || status === 'checking') && (
                        <div className="animate-fadeInUp">
                            <StatusIndicator status={status} error={errorMessage} />
                        </div>
                    )}

                    {status === 'ready' && (
                        <div className="w-full h-full animate-scaleIn">
                            <PdfViewer 
                                file={file} 
                                misspelledWords={misspelledWords} 
                                grammarMistakes={grammarMistakes} 
                                onReset={resetState} 
                                onAddToDictionary={addToDictionary}
                                dictionary={dictionary}
                            />
                        </div>
                    )}

                    {status === 'error' && (
                        <div className="animate-fadeInUp flex flex-col items-center gap-4">
                            <StatusIndicator status="error" error={errorMessage} />
                            <button
                                onClick={resetState}
                                className="px-6 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-opacity-50"
                            >
                                Try Again
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ClassicMode;
