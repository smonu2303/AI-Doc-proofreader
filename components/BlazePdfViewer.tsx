
import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { User } from 'firebase/auth';
import type { UserProfile, BlazeError } from '../types';
import { analyzePdfPageBlaze } from '../services/geminiService';
import { updateUserCredits, logActivity } from '../services/firebaseService';

// Make pdfjsLib and PDFLib available globally
declare const pdfjsLib: any;
declare const PDFLib: any;

const MOCK_SIGN_IN = true; // Match the setting in App.tsx

interface BlazePdfViewerProps {
    file: File;
    userProfile: UserProfile;
    currentUser: User;
    onReset: () => void;
    dictionary: Set<string>;
    addToDictionary: (word: string) => void;
}

type PageStatus = 'pending' | 'analyzing' | 'done' | 'error';

const BlazePdfViewer: React.FC<BlazePdfViewerProps> = ({ file, userProfile, currentUser, onReset, dictionary, addToDictionary }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const renderTaskRef = useRef<any>(null);
    const initialScanTriggered = useRef(false);

    const [pdfDoc, setPdfDoc] = useState<any>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);

    const [pageStatuses, setPageStatuses] = useState<Map<number, PageStatus>>(new Map());
    const [pageErrors, setPageErrors] = useState<Map<number, BlazeError[]>>(new Map());
    const [isRendering, setIsRendering] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    
    const [activeError, setActiveError] = useState<{ error: BlazeError; top: number; left: number } | null>(null);
    const [activeErrorKey, setActiveErrorKey] = useState<string | null>(null);
    
    const [localUserProfile, setLocalUserProfile] = useState(userProfile);
    const [appliedCorrections, setAppliedCorrections] = useState<Map<string, string>>(new Map());
    
    const [isScanningAll, setIsScanningAll] = useState(false);
    const [scanProgress, setScanProgress] = useState<{ current: number, total: number } | null>(null);
    
    const [activeTab, setActiveTab] = useState<'spelling' | 'grammar'>('spelling');

    // Load PDF and initialize statuses
    useEffect(() => {
        const loadPdf = async () => {
            if (!file) return;
            pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
            setPdfDoc(pdf);
            setTotalPages(pdf.numPages);
            setCurrentPage(1);

            const initialStatuses = new Map<number, PageStatus>();
            for (let i = 1; i <= pdf.numPages; i++) {
                initialStatuses.set(i, 'pending');
            }
            setPageStatuses(initialStatuses);
        };
        loadPdf();
    }, [file]);

    const analyzePage = useCallback(async (pageNum: number) => {
        if (!pdfDoc || !localUserProfile || pageStatuses.get(pageNum) !== 'pending') return;

        if (!localUserProfile.isAdmin && localUserProfile.credits < 1) {
            setPageStatuses(prev => new Map(prev).set(pageNum, 'error'));
            return;
        }

        setPageStatuses(prev => new Map(prev).set(pageNum, 'analyzing'));

        try {
            const page = await pdfDoc.getPage(pageNum);
            const viewport = page.getViewport({ scale: 2.0 });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d')!;
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            await page.render({ canvasContext: context, viewport: viewport }).promise;
            const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
            const pageImage = { data: dataUrl.split(',')[1], mimeType: 'image/jpeg' };
            
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map((item: any) => item.str).join(' ');

            const result = await analyzePdfPageBlaze(pageImage, pageText);
            
            const errorsWithKeys = result.errors.map((error, index) => ({
                ...error,
                key: `p${pageNum}-e${index}`
            }));

            setPageErrors(prev => new Map(prev).set(pageNum, errorsWithKeys));
            setPageStatuses(prev => new Map(prev).set(pageNum, 'done'));

            if (!localUserProfile.isAdmin) {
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
                    'ANALYSIS_ADVANCED', 
                    `Analyzed Page ${pageNum} of ${file.name}`
                );
            }
            
        } catch (error) {
            console.error(`Failed to analyze page ${pageNum}:`, error);
            setPageStatuses(prev => new Map(prev).set(pageNum, 'error'));
        }
    }, [pdfDoc, pageStatuses, localUserProfile, currentUser.uid, file]);
    
    const analyzeAllPages = useCallback(async () => {
        if (!pdfDoc || !localUserProfile) return;

        const pagesToScan = Array.from(pageStatuses.entries())
            .filter(([, status]) => status === 'pending')
            .map(([pageNum]) => pageNum);

        const pagesToScanCount = pagesToScan.length;
        if (pagesToScanCount === 0) return;

        if (!localUserProfile.isAdmin && localUserProfile.credits < pagesToScanCount) {
            alert(`Insufficient credits. You need ${pagesToScanCount} credits to scan the remaining pages, but you only have ${localUserProfile.credits}.`);
            return;
        }

        setIsScanningAll(true);
        setScanProgress({ current: 0, total: pagesToScanCount });

        let scannedCount = 0;
        for (const pageNum of pagesToScan) {
            await analyzePage(pageNum); 
            scannedCount++;
            setScanProgress({ current: scannedCount, total: pagesToScanCount });
        }

        setIsScanningAll(false);
    }, [pdfDoc, localUserProfile, pageStatuses, analyzePage]);
    
    useEffect(() => {
        if (pdfDoc && localUserProfile && !initialScanTriggered.current) {
            initialScanTriggered.current = true;
            analyzeAllPages();
        }
    }, [pdfDoc, localUserProfile, analyzeAllPages]);

    const renderPage = useCallback(async (pageNumber: number) => {
        if (renderTaskRef.current) renderTaskRef.current.cancel();

        const container = scrollContainerRef.current;
        if (!pdfDoc || !container) return;
        
        setIsRendering(true);
        try {
            const page = await pdfDoc.getPage(pageNumber);
            const style = window.getComputedStyle(container);
            const containerWidth = container.clientWidth - (parseFloat(style.paddingLeft) + parseFloat(style.paddingRight));
            const scale = containerWidth / page.getViewport({ scale: 1 }).width;
            const viewport = page.getViewport({ scale });
            const canvas = canvasRef.current;
            if (!canvas) return;
            
            const context = canvas.getContext('2d');
            if (!context) return;
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            const renderContext = {
                canvasContext: context,
                viewport: viewport,
                backgroundColor: 'rgba(255, 255, 255, 1)',
            };
            const renderTask = page.render(renderContext);
            renderTaskRef.current = renderTask;
            await renderTask.promise;
            renderTaskRef.current = null;
            
        } catch (error: any) {
            if (error.name !== 'RenderingCancelledException') console.error("Failed to render page:", error);
        } finally {
            setIsRendering(false);
        }
    }, [pdfDoc]);

    useEffect(() => {
        if (!pdfDoc) return;
        setActiveError(null);
        const doRender = () => requestAnimationFrame(() => renderPage(currentPage));
        doRender();
        const resizeObserver = new ResizeObserver(doRender);
        if (scrollContainerRef.current) resizeObserver.observe(scrollContainerRef.current);
        return () => resizeObserver.disconnect();
    }, [pdfDoc, currentPage, renderPage]);

    const handleHighlightClick = (e: React.MouseEvent, error: BlazeError) => {
        e.stopPropagation();
        const highlightEl = e.currentTarget as HTMLDivElement;
        const top = highlightEl.offsetTop + highlightEl.offsetHeight;
        const left = highlightEl.offsetLeft;
        setActiveError({ error, top, left });
    };
    
    const handleAddToDictionary = (error: BlazeError) => {
        if (error.incorrectPhrase) {
            addToDictionary(error.incorrectPhrase);
            setActiveError(null);
        }
    };

    const handleErrorSidebarClick = (error: BlazeError, pageNum: number) => {
        setActiveErrorKey(error.key);
        setTimeout(() => setActiveErrorKey(null), 2500);

        const openPopupAndScroll = () => {
            if (!canvasRef.current) return;
            const highlightElement = document.querySelector(`[data-key="${error.key}"]`) as HTMLElement;
            if (highlightElement) {
                highlightElement.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
                
                const normalizedError = (pageErrors.get(pageNum) || []).find(e => e.key === error.key);
                if (normalizedError) {
                    const pixelBoundingBox = {
                        x: normalizedError.boundingBox.x * canvasRef.current.width,
                        y: normalizedError.boundingBox.y * canvasRef.current.height,
                        width: normalizedError.boundingBox.width * canvasRef.current.width,
                        height: normalizedError.boundingBox.height * canvasRef.current.height,
                    };
                    const pixelError = { ...normalizedError, boundingBox: pixelBoundingBox };
                    const top = highlightElement.offsetTop + highlightElement.offsetHeight;
                    const left = highlightElement.offsetLeft;
                    setActiveError({ error: pixelError, top, left });
                }
            }
        };

        if (pageNum !== currentPage) {
            setCurrentPage(pageNum);
            setTimeout(openPopupAndScroll, 300);
        } else {
            openPopupAndScroll();
        }
    };
    
    const handleApplyFix = (error: BlazeError) => {
        setAppliedCorrections(prev => new Map(prev).set(error.key, error.suggestedPhrase));
        if (activeError?.error.key === error.key) {
            setActiveError(null);
        }
    };
    
    const allErrors = Array.from(pageErrors.entries()).flatMap(([pageNum, errors]) =>
        errors
            .filter(e => !dictionary.has(e.incorrectPhrase.toLowerCase()))
            .map(e => ({ ...e, pageNum }))
    );

    const handleApplyAllFixes = () => {
        const allCorrectionsToApply = new Map<string, string>();
        allErrors.forEach(error => {
            if (!appliedCorrections.has(error.key)) {
                allCorrectionsToApply.set(error.key, error.suggestedPhrase);
            }
        });
        setAppliedCorrections(prev => new Map([...prev, ...allCorrectionsToApply]));
        setActiveError(null);
    };

    useEffect(() => {
        const handleClickOutside = () => setActiveError(null);
        if (activeError) document.addEventListener('click', handleClickOutside);
        return () => document.removeEventListener('click', handleClickOutside);
    }, [activeError]);
    
    const handleExportPdf = async () => {
        const allUnappliedErrors = allErrors.filter(e => !appliedCorrections.has(e.key));
        if (!file || (allUnappliedErrors.length === 0 && appliedCorrections.size === 0)) return;
        
        setIsExporting(true);
        try {
            const { PDFDocument, rgb, StandardFonts } = PDFLib;
            const existingPdfBytes = await file.arrayBuffer();
            const pdfLibDoc = await PDFDocument.load(existingPdfBytes);
            const helveticaFont = await pdfLibDoc.embedFont(StandardFonts.Helvetica);
            const pages = pdfLibDoc.getPages();

            const errorColor = rgb(1, 0, 0);
            const lightYellowColor = rgb(1, 1, 0.8);
            const blackColor = rgb(0, 0, 0);
            const spellColor = rgb(1, 1, 0); // Yellow
            const grammarColor = rgb(0, 1, 1); // Cyan

            const errorsByPage = allErrors.reduce((acc, error) => {
                if (!acc[error.pageNum]) acc[error.pageNum] = [];
                acc[error.pageNum].push(error);
                return acc;
            }, {} as { [key: number]: BlazeError[] });

            for (const pageNumStr in errorsByPage) {
                const pageNum = parseInt(pageNumStr, 10);
                const errors = errorsByPage[pageNum];
                const pdfLibPage = pages[pageNum - 1];
                const { width: pageWidth, height: pageHeight } = pdfLibPage.getSize();

                errors.forEach((error) => {
                    const { x, y, width, height } = error.boundingBox;
                    
                    if (appliedCorrections.has(error.key)) {
                        const correctedText = appliedCorrections.get(error.key)!;
                        const boxX = x * pageWidth;
                        const boxY = pageHeight - (y * pageHeight) - (height * pageHeight);
                        const boxWidth = width * pageWidth;
                        const boxHeight = height * pageHeight;

                        pdfLibPage.drawRectangle({ x: boxX, y: boxY, width: boxWidth, height: boxHeight, borderColor: errorColor, borderWidth: 1 });
                        pdfLibPage.drawLine({ start: { x: boxX, y: boxY + boxHeight / 2 }, end: { x: boxX + boxWidth, y: boxY + boxHeight / 2 }, thickness: 1, color: errorColor });
                        
                        const fontSize = boxHeight * 0.8;
                        const textWidth = helveticaFont.widthOfTextAtSize(correctedText, fontSize);
                        
                        pdfLibPage.drawRectangle({ x: boxX + boxWidth + 4, y: boxY, width: textWidth + 2, height: boxHeight, color: lightYellowColor });
                        pdfLibPage.drawText(correctedText, { x: boxX + boxWidth + 5, y: boxY + (boxHeight * 0.1), font: helveticaFont, size: fontSize, color: blackColor });

                    } else {
                        const highlightColor = error.errorType === 'spelling' ? spellColor : grammarColor;
                        pdfLibPage.drawRectangle({
                            x: x * pageWidth,
                            y: pageHeight - (y * pageHeight) - (height * pageHeight),
                            width: width * pageWidth,
                            height: height * pageHeight,
                            color: highlightColor,
                            opacity: 0.4,
                        });
                    }
                });
            }

            const pdfBytes = await pdfLibDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `blaze-checked-${file.name}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(link.href);
        } catch (error) {
            console.error("Failed to export PDF:", error);
            alert("An error occurred while exporting the PDF.");
        } finally {
            setIsExporting(false);
        }
    };

    const goToPrevPage = () => setCurrentPage(prev => Math.max(1, prev - 1));
    const goToNextPage = () => setCurrentPage(prev => Math.min(totalPages, prev + 1));

    const currentNormalizedErrors = (pageErrors.get(currentPage) || [])
        .filter(e => !dictionary.has(e.incorrectPhrase.toLowerCase()) && !appliedCorrections.has(e.key));
    
    const unappliedErrors = allErrors.filter(e => !appliedCorrections.has(e.key));
    const spellingErrors = unappliedErrors.filter(e => e.errorType === 'spelling');
    const grammarErrors = unappliedErrors.filter(e => e.errorType === 'grammar');
    const activeList = activeTab === 'spelling' ? spellingErrors : grammarErrors;

    const totalSpellingErrors = allErrors.filter(e => e.errorType === 'spelling').length;
    const totalGrammarErrors = allErrors.filter(e => e.errorType === 'grammar').length;

    useEffect(() => {
        if (spellingErrors.length === 0 && grammarErrors.length > 0) setActiveTab('grammar');
        else if (grammarErrors.length === 0 && spellingErrors.length > 0) setActiveTab('spelling');
    }, [spellingErrors.length, grammarErrors.length]);
    
    return (
         <div className="w-full h-full bg-slate-800/60 backdrop-blur-sm border border-slate-700 shadow-2xl rounded-lg overflow-hidden p-4 flex flex-col">
            <div className="flex flex-wrap items-center justify-between mb-4 border-b border-slate-700 pb-4 gap-4">
                <div className="flex items-center gap-2">
                    <button onClick={onReset} disabled={isExporting || isScanningAll} className="flex items-center gap-2 px-4 py-2 bg-slate-700 text-slate-200 rounded-md hover:bg-slate-600 transition-colors disabled:opacity-50"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm.707-10.293a1 1 0 00-1.414-1.414L6 9.586V7a1 1 0 00-2 0v4a1 1 0 001 1h4a1 1 0 000-2H7.414l2.293-2.293z" clipRule="evenodd" /></svg> New PDF</button>
                    <button onClick={handleExportPdf} disabled={isExporting || isScanningAll || (allErrors.length === 0 && appliedCorrections.size === 0)} className="flex items-center justify-center gap-2 px-4 py-2 w-36 bg-cyan-600 text-white rounded-md hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">{isExporting ? (<div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>) : (<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" /></svg>)}<span>{isExporting ? 'Exporting...' : 'Export PDF'}</span></button>
                </div>
                <div className="flex items-center gap-4">
                    <button onClick={goToPrevPage} disabled={currentPage <= 1 || isExporting || isScanningAll} className="p-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed bg-slate-700 hover:bg-slate-600"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg></button>
                    <p className="flex-shrink-0 text-sm sm:text-base text-slate-300">Page {currentPage} of {totalPages}</p>
                    <button onClick={goToNextPage} disabled={currentPage >= totalPages || isExporting || isScanningAll} className="p-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed bg-slate-700 hover:bg-slate-600"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg></button>
                </div>
                <div className="flex items-center gap-x-6 gap-y-2 text-sm text-slate-400">
                    <div className="flex items-center gap-2" title={`${totalSpellingErrors} spelling errors found`}><div className="w-4 h-4 bg-yellow-400 border border-yellow-500 rounded-sm"></div><span>Spelling: <span className="font-bold text-white">{totalSpellingErrors}</span></span></div>
                    <div className="flex items-center gap-2" title={`${totalGrammarErrors} grammar errors found`}><div className="w-4 h-4 bg-cyan-400 border border-cyan-500 rounded-sm"></div><span>Grammar: <span className="font-bold text-white">{totalGrammarErrors}</span></span></div>
                </div>
            </div>
            <div className="flex-grow flex gap-4 mt-4 overflow-hidden">
                <div ref={scrollContainerRef} className="relative flex-grow h-full overflow-auto bg-slate-900 flex justify-center items-start p-4 rounded-md">
                    {isScanningAll && scanProgress && ( <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-md z-30 flex flex-col items-center justify-center rounded-lg animate-fadeIn"><div className="text-center p-4"><h3 className="text-2xl font-bold text-white mb-2">Analyzing Your Document</h3><p className="text-slate-300 mb-6 max-w-sm">Please wait while we check every page for errors. Results will appear on the sidebar as they are found.</p><div className="w-full max-w-xs bg-slate-700 rounded-full h-2.5"><div className="bg-violet-500 h-2.5 rounded-full transition-all duration-500 ease-linear" style={{ width: `${scanProgress.total > 0 ? (scanProgress.current / scanProgress.total) * 100 : 0}%` }}></div></div><p className="mt-3 text-white font-semibold">{scanProgress.current} / {scanProgress.total} Pages Scanned</p></div></div> )}
                     <div className="relative shadow-lg">
                        <canvas ref={canvasRef} style={{ display: 'block' }} />
                        <div className="absolute top-0 left-0 w-full h-full">
                           {currentNormalizedErrors.map(error => {
                                if (!canvasRef.current) return null;
                                const pixelBoundingBox = { x: error.boundingBox.x * canvasRef.current.width, y: error.boundingBox.y * canvasRef.current.height, width: error.boundingBox.width * canvasRef.current.width, height: error.boundingBox.height * canvasRef.current.height };
                                const pixelError = { ...error, boundingBox: pixelBoundingBox };
                                const highlightClass = error.errorType === 'spelling' ? 'bg-yellow-400/40 border-b-2 border-yellow-500 hover:bg-yellow-400/60' : 'bg-cyan-400/40 border-b-2 border-cyan-500 hover:bg-cyan-400/60';
                                return ( <div key={error.key} data-key={error.key} title={`Error: ${error.incorrectPhrase}`} className={`absolute cursor-pointer ${highlightClass} ${activeErrorKey === error.key ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}`} style={{ left: `${pixelBoundingBox.x}px`, top: `${pixelBoundingBox.y}px`, width: `${pixelBoundingBox.width}px`, height: `${pixelBoundingBox.height}px` }} onClick={(e) => handleHighlightClick(e, pixelError)} ></div> );
                            })}
                            {Array.from(appliedCorrections.entries()).filter(([key]) => (pageErrors.get(currentPage) || []).some(e => e.key === key)).map(([key, text]) => {
                                const error = (pageErrors.get(currentPage) || []).find(e => e.key === key)!;
                                if (!canvasRef.current) return null;
                                const pixelBoundingBox = { x: error.boundingBox.x * canvasRef.current.width, y: error.boundingBox.y * canvasRef.current.height, width: error.boundingBox.width * canvasRef.current.width, height: error.boundingBox.height * canvasRef.current.height };
                                return ( <React.Fragment key={key}><div className="absolute border border-red-500 pointer-events-none" style={{ left: `${pixelBoundingBox.x}px`, top: `${pixelBoundingBox.y}px`, width: `${pixelBoundingBox.width}px`, height: `${pixelBoundingBox.height}px`, }}><div className="absolute bg-red-500" style={{ left: 0, top: '50%', width: '100%', height: '2px', transform: 'translateY(-50%)' }} ></div></div><div className="absolute font-semibold flex items-center pointer-events-none" style={{ left: `${pixelBoundingBox.x + pixelBoundingBox.width + 4}px`, top: `${pixelBoundingBox.y}px`, height: `${pixelBoundingBox.height}px`, fontSize: `${pixelBoundingBox.height * 0.8}px`, lineHeight: 1, whiteSpace: 'nowrap' }}><span className="bg-yellow-200 text-black px-1 rounded-sm">{text}</span></div></React.Fragment> );
                            })}
                        </div>
                        {isRendering && <div className="absolute inset-0 bg-black/30 flex items-center justify-center z-10"><p className="text-white">Rendering...</p></div>}
                        {activeError && (
                            <div className="absolute z-50 bg-slate-800 rounded-md shadow-2xl border border-slate-600 text-sm animate-scaleIn w-72" style={{ top: `${activeError.top}px`, left: `${activeError.left}px` }} onClick={(e) => e.stopPropagation()}>
                                <div className="p-3">
                                    <h4 className="font-semibold text-slate-200 capitalize pb-2 mb-2 border-b border-slate-700">{activeError.error.errorType} Suggestion</h4>
                                    <p className="text-xs text-slate-400">Original:</p><p className="p-2 rounded bg-red-900/50 text-red-200 line-through font-mono text-xs">{activeError.error.incorrectPhrase}</p>
                                    <p className="text-xs text-slate-400 mt-2">Suggestion:</p><p className="p-2 rounded bg-green-900/50 text-green-200 font-medium">{activeError.error.suggestedPhrase}</p>
                                    {activeError.error.explanation && <p className="mt-2 text-xs italic text-slate-400">"{activeError.error.explanation}"</p>}
                                    <div className="mt-3 pt-3 border-t border-slate-600 flex flex-col gap-2"><button onClick={() => handleApplyFix(activeError.error)} className="w-full text-center px-3 py-1.5 text-sm text-white bg-cyan-600 hover:bg-cyan-700 rounded">Apply Fix</button><button onClick={() => handleAddToDictionary(activeError.error)} className="w-full text-center px-3 py-1.5 text-sm text-slate-400 hover:bg-slate-700 rounded">Add to Dictionary</button></div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                <div className="w-full md:w-[320px] flex-shrink-0 bg-slate-900/50 border border-slate-700 rounded-lg p-3 flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between mb-2 px-1">
                        <h3 className="text-lg font-semibold text-white">Corrections</h3>
                        {unappliedErrors.length > 0 && <button onClick={handleApplyAllFixes} disabled={isExporting} className="px-2 py-1 text-xs bg-cyan-600 text-white rounded hover:bg-cyan-700 disabled:opacity-50 transition-colors">Apply All Fixes</button> }
                    </div>
                    <div className="flex border-b border-slate-600 mb-3">
                        <button onClick={() => setActiveTab('spelling')} disabled={spellingErrors.length === 0} className={`flex-1 py-2 text-sm font-medium transition-colors ${activeTab === 'spelling' ? 'text-yellow-400 border-b-2 border-yellow-400' : 'text-slate-400 hover:text-white'} disabled:opacity-50 disabled:cursor-not-allowed`}>Spelling ({spellingErrors.length})</button>
                        <button onClick={() => setActiveTab('grammar')} disabled={grammarErrors.length === 0} className={`flex-1 py-2 text-sm font-medium transition-colors ${activeTab === 'grammar' ? 'text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-400 hover:text-white'} disabled:opacity-50 disabled:cursor-not-allowed`}>Grammar ({grammarErrors.length})</button>
                    </div>
                    <div className="flex-grow overflow-y-auto pr-1 -mr-1 space-y-2">
                        {activeList.length > 0 ? (
                           activeList.map(error => {
                                const isApplied = appliedCorrections.has(error.key);
                                return (
                                   <div key={error.key} className={`w-full text-left p-2 rounded-md transition-colors duration-200 ${isApplied ? 'bg-slate-800' : 'hover:bg-slate-700/50'} ${activeErrorKey === error.key ? 'bg-slate-700 ring-2 ring-violet-500' : ''}`}>
                                        <div onClick={() => handleErrorSidebarClick(error, error.pageNum)} className="cursor-pointer">
                                            <div className="flex justify-between items-center"><p className={`font-semibold truncate text-sm ${error.errorType === 'spelling' ? 'text-yellow-400' : 'text-cyan-400'}`} title={error.incorrectPhrase}>{error.incorrectPhrase}</p><span className="text-xs text-slate-500 flex-shrink-0">P.{error.pageNum}</span></div>
                                            <p className="text-xs text-slate-300 mt-1 truncate">→ <span className="font-medium text-white">{error.suggestedPhrase}</span></p>
                                        </div>
                                        <div className="mt-2 text-right">
                                            {isApplied ? ( <span className="text-sm font-semibold text-green-400 flex items-center justify-end gap-1"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>Applied</span> ) : ( <button onClick={() => handleApplyFix(error)} className="px-3 py-1 text-xs bg-cyan-600 text-white rounded hover:bg-cyan-700 transition-colors">Apply Fix</button> )}
                                        </div>
                                   </div>
                                );
                           })
                        ) : ( <div className="flex flex-col items-center justify-center h-full text-center text-slate-500 p-4"><p className="font-medium">{scanProgress ? `Scanning... ${scanProgress.current}/${scanProgress.total}` : `No ${activeTab} errors found!`}</p></div> )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BlazePdfViewer;
