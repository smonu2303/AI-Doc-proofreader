
import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { TextItem, GrammarSuggestion } from '../types';
import SuggestionsSidebar from './SuggestionsSidebar';

// Make pdfjsLib and PDFLib available globally
declare const pdfjsLib: any;
declare const PDFLib: any;

interface PdfViewerProps {
    file: File;
    misspelledWords: Map<string, string[]>;
    grammarMistakes: Map<string, GrammarSuggestion>;
    onReset: () => void;
    onAddToDictionary: (word: string) => void;
    dictionary?: Set<string>;
}

export interface Highlight {
    key: string;
    page: number;
    top: number;
    left: number;
    width: number;
    height: number;
    type: 'spelling' | 'grammar';
    // Spelling-specific
    word?: string;
    suggestions?: string[];
    // Grammar-specific
    incorrectPhrase?: string;
    suggestedPhrase?: string;
    explanation?: string;
}

interface Correction {
    newWord: string; // Or new phrase
    highlight: Highlight;
}

interface ActiveSuggestion {
    key: string;
    top: number;
    left: number;
    highlight: Highlight;
}

/**
 * Processes text items from PDF.js to group vertically aligned single characters into words.
 * This is crucial for correctly analyzing text that is not oriented horizontally.
 * @param items - An array of TextItem objects from pdf.js's getTextContent.
 * @returns A new array of TextItem objects with vertical words reconstructed.
 */
const processTextItems = (items: TextItem[]): TextItem[] => {
    const processedItems: TextItem[] = [];
    if (!items) return processedItems;

    let i = 0;
    while (i < items.length) {
        const currentItem = items[i];
        
        if (currentItem.str.trim().length === 0) {
            i++;
            continue;
        }

        const verticalWordItems: TextItem[] = [currentItem];
        let j = i + 1;
        let lastItemInVerticalSeq = currentItem;

        // Heuristic: Only try to form vertical words if the first item is a single character.
        if (currentItem.str.trim().length === 1) {
            while (j < items.length) {
                const nextItem = items[j];
                if (nextItem.str.trim().length === 0) {
                    j++;
                    continue;
                }

                const xThreshold = lastItemInVerticalSeq.width / 2;
                
                const isVerticallyAligned = 
                    Math.abs(lastItemInVerticalSeq.transform[4] - nextItem.transform[4]) < xThreshold;
                
                // In PDF coordinate system, Y increases upwards. A character below has a smaller Y.
                const isStackedBelow = 
                    lastItemInVerticalSeq.transform[5] > nextItem.transform[5] &&
                    (lastItemInVerticalSeq.transform[5] - nextItem.transform[5]) < (lastItemInVerticalSeq.height * 1.5);

                const isSingleChar = nextItem.str.trim().length === 1;

                if (isVerticallyAligned && isStackedBelow && isSingleChar) {
                    verticalWordItems.push(nextItem);
                    lastItemInVerticalSeq = nextItem;
                    j++;
                } else {
                    break;
                }
            }
        }

        if (verticalWordItems.length > 1) { // A vertical word was formed
            const firstChar = verticalWordItems[0];
            const lastChar = verticalWordItems[verticalWordItems.length - 1];
            
            const combinedStr = verticalWordItems.map(item => item.str).join('');
            
            const wordWidth = Math.max(...verticalWordItems.map(item => item.width));
            const wordHeight = firstChar.transform[5] - lastChar.transform[5] + lastChar.height;
            
            const newTransform = [...firstChar.transform] as [number, number, number, number, number, number];
            newTransform[4] = verticalWordItems.reduce((acc, item) => acc + item.transform[4], 0) / verticalWordItems.length;
            newTransform[5] = firstChar.transform[5];

            processedItems.push({
                ...firstChar,
                str: combinedStr,
                width: wordWidth,
                height: wordHeight,
                transform: newTransform,
            });

            i = j; // Move index past the processed vertical word items
        } else { // Not a vertical word, or a single item
            processedItems.push(currentItem);
            i++;
        }
    }
    return processedItems;
};


const PdfViewer: React.FC<PdfViewerProps> = ({ file, misspelledWords, grammarMistakes, onReset, onAddToDictionary, dictionary = new Set() }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const renderTaskRef = useRef<any>(null);
    const [pdfDoc, setPdfDoc] = useState<any>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);

    const [allHighlights, setAllHighlights] = useState<Map<number, Highlight[]>>(new Map());
    const [pageHighlights, setPageHighlights] = useState<Highlight[]>([]);
    
    const [totalSpellingErrors, setTotalSpellingErrors] = useState(0);
    const [totalGrammarErrors, setTotalGrammarErrors] = useState(0);


    const [isRendering, setIsRendering] = useState(false);
    const [isCalculating, setIsCalculating] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    const [activeSuggestion, setActiveSuggestion] = useState<ActiveSuggestion | null>(null);
    const [activeHighlightKey, setActiveHighlightKey] = useState<string | null>(null);

    const [ignoredWords, setIgnoredWords] = useState<Set<string>>(new Set());
    const [appliedCorrections, setAppliedCorrections] = useState<Map<string, Correction>>(new Map());

    useEffect(() => {
        const loadPdf = async () => {
            if (!file) return;
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
            setPdfDoc(pdf);
            setTotalPages(pdf.numPages);
            setCurrentPage(1);
        };
        loadPdf();
    }, [file]);

    const calculateAllHighlights = useCallback(async () => {
        if (!pdfDoc || (misspelledWords.size === 0 && grammarMistakes.size === 0)) {
            setAllHighlights(new Map());
            return;
        }
    
        setIsCalculating(true);
        const newAllHighlights = new Map<number, Highlight[]>();
    
        const grammarKeys = Array.from(grammarMistakes.keys());
        const grammarRegex = grammarKeys.length > 0 ? new RegExp(
            grammarKeys.map((k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
            'gi'
        ) : null;
    
        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
            const page = await pdfDoc.getPage(pageNum);
            const textContent = await page.getTextContent();
            const processedItems = processTextItems(textContent.items as TextItem[]);
            
            const currentPageHighlights: Highlight[] = [];
            const pageViewport = page.getViewport({ scale: 1 });
    
            processedItems.forEach((item: TextItem, itemIndex: number) => {
                const transform = item.transform;

                // Common Visual Adjustments for better mapping
                // Shift down by 20% of height to center on text better and cover descenders
                const verticalShiftRatio = 0.20; 
                const horizontalPadding = 2; // 2px padding

                // Find Spelling Highlights
                const wordRegex = /\S+/g;
                let match;
                while ((match = wordRegex.exec(item.str)) !== null) {
                    const word = match[0];
                    const cleanedWord = word.replace(/[^a-zA-Z]/g, '').toLowerCase();
                    
                    if (cleanedWord && misspelledWords.has(cleanedWord)) {
                        const suggestions = misspelledWords.get(cleanedWord)!;
                        const startIndex = match.index;
                        const avgCharWidth = item.str.length > 0 ? item.width / item.str.length : 0;
                        const wordWidth = word.length * avgCharWidth;
                        const wordOffset = startIndex * avgCharWidth;
                        
                        // Calculate visual position
                        // Top: Baseline + (Height * (1 - shift)) -> Converted to viewport coordinates
                        const pdfBoxTopY = transform[5] + (item.height * (1 - verticalShiftRatio));
                        const viewportTopY = pageViewport.height - pdfBoxTopY;

                        const topPercent = (viewportTopY / pageViewport.height) * 100;
                        const leftPercent = ((transform[4] + wordOffset - horizontalPadding) / pageViewport.width) * 100;
                        const widthPercent = ((wordWidth + (horizontalPadding * 2)) / pageViewport.width) * 100;
                        const heightPercent = (item.height / pageViewport.height) * 100;
    
                        currentPageHighlights.push({
                            key: `p${pageNum}-i${itemIndex}-m${startIndex}-spell`,
                            page: pageNum,
                            type: 'spelling',
                            word: cleanedWord,
                            left: leftPercent,
                            top: topPercent,
                            width: widthPercent,
                            height: heightPercent,
                            suggestions: suggestions,
                        });
                    }
                }
    
                // Find Grammar Highlights
                if (grammarRegex) {
                    let grammarMatch;
                    grammarRegex.lastIndex = 0; // Reset regex state for each item
                    while ((grammarMatch = grammarRegex.exec(item.str)) !== null) {
                        const incorrectPhrase = grammarMatch[0].toLowerCase();
                        const suggestionData = grammarMistakes.get(incorrectPhrase);

                        if (suggestionData) {
                            const originalPhrase = grammarMatch[0];
                            const startIndex = grammarMatch.index;
    
                            const avgCharWidth = item.str.length > 0 ? item.width / item.str.length : 0;
                            const phraseWidth = originalPhrase.length * avgCharWidth;
                            const phraseOffset = startIndex * avgCharWidth;
    
                            if (phraseWidth > 0) {
                                const pdfBoxTopY = transform[5] + (item.height * (1 - verticalShiftRatio));
                                const viewportTopY = pageViewport.height - pdfBoxTopY;

                                const topPercent = (viewportTopY / pageViewport.height) * 100;
                                const leftPercent = ((transform[4] + phraseOffset - horizontalPadding) / pageViewport.width) * 100;
                                const widthPercent = ((phraseWidth + (horizontalPadding * 2)) / pageViewport.width) * 100;
                                const heightPercent = (item.height / pageViewport.height) * 100;
    
                                currentPageHighlights.push({
                                    key: `p${pageNum}-i${itemIndex}-s${startIndex}-gram`,
                                    page: pageNum,
                                    type: 'grammar',
                                    left: leftPercent,
                                    top: topPercent,
                                    width: widthPercent,
                                    height: heightPercent,
                                    incorrectPhrase: incorrectPhrase,
                                    suggestedPhrase: suggestionData.suggestion,
                                    explanation: suggestionData.explanation,
                                });
                            }
                        }
                    }
                }
            });
    
            if (currentPageHighlights.length > 0) {
                newAllHighlights.set(pageNum, currentPageHighlights);
            }
        }
    
        setAllHighlights(newAllHighlights);
        setIsCalculating(false);
    }, [pdfDoc, misspelledWords, grammarMistakes]);

    useEffect(() => {
        if (pdfDoc && (misspelledWords.size > 0 || grammarMistakes.size > 0)) {
            calculateAllHighlights();
        }
    }, [pdfDoc, misspelledWords, grammarMistakes, calculateAllHighlights]);

    useEffect(() => {
        setPageHighlights(allHighlights.get(currentPage) || []);
        
        const all = Array.from(allHighlights.values()).flat().filter((h: Highlight) => {
             const keyToCheck = h.type === 'spelling' ? h.word! : h.incorrectPhrase!;
             return !dictionary.has(keyToCheck);
        });
        setTotalSpellingErrors(all.filter((h: Highlight) => h.type === 'spelling').length);
        setTotalGrammarErrors(all.filter((h: Highlight) => h.type === 'grammar').length);

    }, [allHighlights, currentPage, dictionary]);

    const renderPage = useCallback(async (pageNumber: number) => {
        if (renderTaskRef.current) {
            renderTaskRef.current.cancel();
        }

        if (!pdfDoc || !containerRef.current) return;
        
        setIsRendering(true);

        try {
            const page = await pdfDoc.getPage(pageNumber);
            const containerWidth = containerRef.current.clientWidth;
            const scale = containerWidth / page.getViewport({ scale: 1 }).width;
            const viewport = page.getViewport({ scale });
            const canvas = canvasRef.current;
            if (!canvas) return;
            
            const context = canvas.getContext('2d');
            if (!context) return;
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            const renderTask = page.render({ canvasContext: context, viewport: viewport });
            renderTaskRef.current = renderTask;

            await renderTask.promise;
            renderTaskRef.current = null;

        } catch (error: any) {
            // pdf.js throws a specific error on cancellation which we can ignore
            if (error.name !== 'RenderingCancelledException') {
               console.error("Failed to render page:", error);
            }
        } finally {
            setIsRendering(false);
        }
    }, [pdfDoc]);
    
    useEffect(() => {
        if (!pdfDoc) return;
        const doRender = () => requestAnimationFrame(() => renderPage(currentPage));
        doRender();
        const resizeObserver = new ResizeObserver(doRender);
        if (containerRef.current) {
            resizeObserver.observe(containerRef.current);
        }
        return () => resizeObserver.disconnect();
    }, [pdfDoc, currentPage, renderPage]);

    useEffect(() => {
        const handleClickOutside = () => setActiveSuggestion(null);
        if (activeSuggestion) {
            document.addEventListener('click', handleClickOutside);
        }
        return () => document.removeEventListener('click', handleClickOutside);
    }, [activeSuggestion]);
    
    const showSuggestionPopup = (highlight: Highlight, targetElement: HTMLElement) => {
        const container = containerRef.current;
        if (!container || !targetElement) return;

        const highlightRect = targetElement.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();

        const top = highlightRect.bottom - containerRect.top;
        const left = highlightRect.left - containerRect.left;

        setActiveSuggestion({
            key: highlight.key,
            top,
            left,
            highlight,
        });
    };


    const handleHighlightClick = (event: React.MouseEvent, highlight: Highlight) => {
        event.stopPropagation();
        showSuggestionPopup(highlight, event.target as HTMLElement);
    };
    
    const handleSuggestionClick = (highlight: Highlight) => {
        setActiveHighlightKey(highlight.key);
        setTimeout(() => setActiveHighlightKey(null), 2500);

        const openPopup = () => {
            const highlightElement = document.querySelector(`[data-key="${highlight.key}"]`);
            if (highlightElement) {
                showSuggestionPopup(highlight, highlightElement as HTMLElement);
            } else {
                setActiveSuggestion(null); // Close any open popup if the element isn't found
            }
        };

        if (highlight.page !== currentPage) {
            setCurrentPage(highlight.page);
            // Wait for re-render
            setTimeout(openPopup, 300);
        } else {
            openPopup();
        }
    };

    const allVisibleHighlights = Array.from(allHighlights.values()).flat().filter((h: Highlight) => {
        const keyToCheck = h.type === 'spelling' ? h.word! : h.incorrectPhrase!;
        return !ignoredWords.has(keyToCheck) && !appliedCorrections.has(h.key) && !dictionary.has(keyToCheck);
    });

    const handleApplyCorrection = (highlight: Highlight, suggestion: string) => {
        setAppliedCorrections(prev => new Map(prev).set(highlight.key, { newWord: suggestion, highlight }));
        setActiveSuggestion(null);
    };

    const handleApplyAllFixes = () => {
        const allCorrectionsToApply = new Map<string, Correction>();
        allVisibleHighlights.forEach((highlight: Highlight) => {
            const suggestion = highlight.type === 'spelling' 
                ? highlight.suggestions?.[0] 
                : highlight.suggestedPhrase;
    
            if (suggestion) {
                allCorrectionsToApply.set(highlight.key, { newWord: suggestion, highlight });
            }
        });
    
        setAppliedCorrections(prev => new Map([...prev, ...allCorrectionsToApply]));
        setActiveSuggestion(null); // Close any open popup
    };

    const handleIgnore = (highlight: Highlight) => {
        const keyToIgnore = highlight.type === 'spelling' ? highlight.word! : highlight.incorrectPhrase!;
        setIgnoredWords(prev => new Set(prev).add(keyToIgnore.toLowerCase()));
        setActiveSuggestion(null);
    };

    const handleAddToDictionary = (highlight: Highlight) => {
        if (highlight.type === 'spelling' && highlight.word) {
            onAddToDictionary(highlight.word);
            handleIgnore(highlight); // Re-use handleIgnore to hide highlight and popup
        }
    };

    const handleExportPdf = async () => {
        if (!pdfDoc || !file) return;
        setIsExporting(true);
        try {
            const { PDFDocument, rgb, StandardFonts } = PDFLib;
            const existingPdfBytes = await file.arrayBuffer();
            const pdfLibDoc = await PDFDocument.load(existingPdfBytes);
            const pages = pdfLibDoc.getPages();
            const spellColor = rgb(1, 1, 0);
            const grammarColor = rgb(0.5, 0.7, 1); // Light blue
            const lightYellowColor = rgb(1, 1, 0.8);

            interface ExportHighlight extends TextItem {
                key: string;
                page: number;
                type: 'spelling' | 'grammar';
                word?: string;
                incorrectPhrase?: string;
                matchData: { original: string; startIndex: number; };
            }

            const allExportHighlights: ExportHighlight[] = [];
            for (let i = 0; i < pdfDoc.numPages; i++) {
                const pageNum = i + 1;
                const page = await pdfDoc.getPage(pageNum);
                const textContent = await page.getTextContent();
                const processedItems = processTextItems(textContent.items as TextItem[]);

                processedItems.forEach((item: TextItem, itemIndex: number) => {
                    // Spelling
                    const wordRegex = /\S+/g;
                    let match;
                    while ((match = wordRegex.exec(item.str)) !== null) {
                        const word = match[0];
                        const cleanedWord = word.replace(/[^a-zA-Z]/g, '').toLowerCase();
                        if (cleanedWord && misspelledWords.has(cleanedWord)) {
                            allExportHighlights.push({ ...item, key: `p${pageNum}-i${itemIndex}-m${match.index}-spell`, page: pageNum, type: 'spelling', word: cleanedWord, matchData: { original: match[0], startIndex: match.index } });
                        }
                    }
                    // Grammar
                    for (const phrase of grammarMistakes.keys()) {
                        let startIndex = -1;
                        while ((startIndex = item.str.toLowerCase().indexOf(phrase, startIndex + 1)) !== -1) {
                            allExportHighlights.push({ ...item, key: `p${pageNum}-i${itemIndex}-s${startIndex}-gram`, page: pageNum, type: 'grammar', incorrectPhrase: phrase, matchData: { original: item.str.substring(startIndex, startIndex + phrase.length), startIndex } });
                        }
                    }
                });
            }

            for (const h of allExportHighlights) {
                const keyToCheck = h.type === 'spelling' ? h.word! : h.incorrectPhrase!;
                if (ignoredWords.has(keyToCheck) || appliedCorrections.has(h.key) || dictionary.has(keyToCheck)) continue;

                const pdfLibPage = pages[h.page - 1];
                const avgCharWidth = h.str.length > 0 ? h.width / h.str.length : 0;
                const wordWidth = h.matchData.original.length * avgCharWidth;
                const wordOffset = h.matchData.startIndex * avgCharWidth;
                const rectX = h.transform[4] + wordOffset;
                
                // Adjust vertical position for export to match viewer logic (approx)
                // Viewer uses a ~20% downward shift.
                // PDF coordinate system is bottom-up.
                // Viewer top is at Baseline + 0.8 * Height.
                // pdf-lib drawRectangle 'y' is bottom-left.
                // We want bottom at Baseline - 0.2 * Height.
                const rectY = h.transform[5] - (h.height * 0.2);

                const color = h.type === 'spelling' ? spellColor : grammarColor;
                pdfLibPage.drawRectangle({ x: rectX, y: rectY, width: wordWidth, height: h.height, color, opacity: 0.5 });
            }

            for (const correction of appliedCorrections.values()) {
                const h = allExportHighlights.find(hl => hl.key === correction.highlight.key);
                if (!h) continue;

                const pdfLibPage = pages[h.page - 1];
                
                const avgCharWidth = h.str.length > 0 ? h.width / h.str.length : 0;
                const wordOffset = h.matchData.startIndex * avgCharWidth;
                const rectX = h.transform[4] + wordOffset;
                // Cover up rect should also shift down to fully cover text
                const rectY = h.transform[5] - (h.height * 0.2); 
                const textY = h.transform[5]; // Text baseline stays same
                
                const font = await pdfLibDoc.embedFont(StandardFonts.Helvetica);
                const fontSize = h.height * 0.9;
                
                const originalWordWidth = h.matchData.original.length * avgCharWidth;
                const newWordWidth = font.widthOfTextAtSize(correction.newWord, fontSize);
                const coverWidth = Math.max(originalWordWidth, newWordWidth) + 1;

                pdfLibPage.drawRectangle({ x: rectX, y: rectY, width: coverWidth, height: h.height, color: lightYellowColor });
                pdfLibPage.drawText(correction.newWord, { x: rectX, y: textY, font, size: fontSize, color: rgb(0, 0, 0) });
            }

            const pdfBytes = await pdfLibDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `checked-${file.name}`;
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

    const visibleHighlights = pageHighlights.filter(h => {
        const keyToCheck = h.type === 'spelling' ? h.word! : h.incorrectPhrase!;
        return !ignoredWords.has(keyToCheck) && !appliedCorrections.has(h.key) && !dictionary.has(keyToCheck);
    });
    
    const correctedTextsOnPage = Array.from(appliedCorrections.values())
        .filter((c: Correction) => c.highlight.page === currentPage)
        .map((c: Correction) => ({
            key: c.highlight.key,
            text: c.newWord,
            style: {
                left: `${c.highlight.left}%`, top: `${c.highlight.top}%`, width: `${c.highlight.width}%`, height: `${c.highlight.height}%`,
                fontSize: `calc(${c.highlight.height}% * var(--canvas-height) / 1.2)`,
            }
        }));
    
    const getLoadingMessage = () => {
        if (isExporting) return 'Exporting PDF...';
        if (isCalculating) return 'Analyzing for errors...';
        if (isRendering) return 'Rendering page...';
        return '';
    };

    return (
        <div className="w-full h-full bg-slate-800/60 backdrop-blur-sm border border-slate-700 shadow-2xl rounded-lg overflow-hidden p-4 flex flex-col">
            <div className="flex flex-wrap items-center justify-between mb-4 border-b border-slate-700 pb-4 gap-4">
                 <div className="flex items-center gap-2">
                    <button onClick={onReset} disabled={isExporting} className="flex items-center gap-2 px-4 py-2 bg-slate-700 text-slate-200 rounded-md hover:bg-slate-600 transition-colors disabled:opacity-50"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm.707-10.293a1 1 0 00-1.414-1.414L6 9.586V7a1 1 0 00-2 0v4a1 1 0 001 1h4a1 1 0 000-2H7.414l2.293-2.293z" clipRule="evenodd" /></svg> New PDF</button>
                    <button onClick={handleExportPdf} disabled={isExporting || isRendering || isCalculating} className="flex items-center justify-center gap-2 px-4 py-2 w-36 bg-cyan-600 text-white rounded-md hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">{isExporting ? (<div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>) : (<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" /></svg>)}<span>{isExporting ? 'Exporting...' : 'Export PDF'}</span></button>
                </div>
                <div className="flex items-center gap-4">
                    <button onClick={goToPrevPage} disabled={currentPage <= 1 || isExporting} className="p-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed bg-slate-700 hover:bg-slate-600"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg></button>
                    <p className="flex-shrink-0 text-sm sm:text-base text-slate-300">Page {currentPage} of {totalPages}</p>
                    <button onClick={goToNextPage} disabled={currentPage >= totalPages || isExporting} className="p-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed bg-slate-700 hover:bg-slate-600"><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg></button>
                </div>
                <div className="flex items-center gap-x-6 gap-y-2 text-sm sm:text-sm text-slate-400">
                    <div className="flex items-center gap-2" title={`${totalSpellingErrors} spelling errors found`}>
                        <div className="w-4 h-4 bg-yellow-400 border border-yellow-500 rounded-sm"></div>
                        <span>Spelling: <span className="font-bold text-white">{totalSpellingErrors}</span></span>
                    </div>
                    <div className="flex items-center gap-2" title={`${totalGrammarErrors} grammar errors found`}>
                        <div className="w-4 h-4 bg-cyan-400 border border-cyan-500 rounded-sm"></div>
                        <span>Grammar: <span className="font-bold text-white">{totalGrammarErrors}</span></span>
                    </div>
                </div>
            </div>
            <div className="flex-grow flex gap-4 mt-4 overflow-hidden">
                <div ref={containerRef} className="relative flex-grow h-full overflow-y-auto bg-slate-900 flex justify-center items-start p-2 rounded-md">
                    {(isRendering || isExporting || isCalculating) && (
                        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex flex-col items-center justify-center z-20">
                            <div className="w-16 h-16 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
                            <p className="mt-4 text-white font-semibold">{getLoadingMessage()}</p>
                        </div>
                    )}
                    <div className="relative shadow-lg" style={{ '--canvas-height': `${canvasRef.current?.height ?? 500}px` } as React.CSSProperties}>
                        <canvas ref={canvasRef} />
                        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
                            {visibleHighlights.map(h => {
                                let tooltipText = '';
                                if (h.type === 'spelling' && h.suggestions && h.suggestions.length > 0) {
                                    tooltipText = `Correct to: ${h.suggestions[0]}`;
                                } else if (h.type === 'grammar' && h.suggestedPhrase) {
                                    tooltipText = `Change to: ${h.suggestedPhrase}`;
                                }

                                return (
                                    <div
                                        key={h.key}
                                        data-key={h.key}
                                        title={tooltipText}
                                        className={`absolute cursor-pointer pointer-events-auto transition-all duration-200 ${
                                            h.type === 'spelling' 
                                                ? 'bg-yellow-400/40 border-b-2 border-yellow-500 hover:bg-yellow-400/60' 
                                                : 'bg-cyan-400/40 border-b-2 border-cyan-500 hover:bg-cyan-400/60'
                                        } ${activeHighlightKey === h.key ? 'ring-2 ring-white ring-offset-2 ring-offset-black/50' : ''}`}
                                        style={{ left: `${h.left}%`, top: `${h.top}%`, width: `${h.width}%`, height: `${h.height}%` }}
                                        onClick={(e) => { const hl = pageHighlights.find(ph => ph.key === h.key); if (hl) handleHighlightClick(e, hl); }}
                                    ></div>
                                );
                            })}
                             {correctedTextsOnPage.map(ct => (
                                <div key={ct.key} className="absolute flex items-center justify-center bg-yellow-200 text-black pointer-events-none px-1" style={ct.style} >
                                    <span style={{ fontSize: ct.style.fontSize }}>{ct.text}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {activeSuggestion && (
                        <div className="absolute z-50 bg-slate-800 rounded-md shadow-2xl border border-slate-600 text-sm animate-scaleIn" style={{ top: `${activeSuggestion.top + 4}px`, left: `${activeSuggestion.left}px`, minWidth: '150px', maxWidth: '300px' }} onClick={(e) => e.stopPropagation()}>
                            {activeSuggestion.highlight.type === 'spelling' ? (
                                <>
                                    <div className="p-2 border-b border-slate-600"><h4 className="font-semibold text-slate-200">Suggestions for "{activeSuggestion.highlight.word}"</h4></div>
                                    {activeSuggestion.highlight.suggestions!.length > 0 ? (<ul className="py-1">{activeSuggestion.highlight.suggestions!.map((s, i) => (<li key={i}><button onClick={() => handleApplyCorrection(activeSuggestion.highlight, s)} className="w-full text-left px-3 py-1 text-slate-300 hover:bg-cyan-900/50">{s}</button></li>))}</ul>) : (<p className="px-3 py-2 text-slate-500 italic">No suggestions.</p>)}
                                    <div className="border-t border-slate-600 p-1 flex items-center gap-1">
                                        <button onClick={() => handleIgnore(activeSuggestion.highlight)} className="flex-1 text-center px-3 py-1 text-sm text-slate-400 hover:bg-slate-700 rounded">Ignore</button>
                                        <button
                                            title={`Add "${activeSuggestion.highlight.word}" to your personal dictionary`}
                                            onClick={() => handleAddToDictionary(activeSuggestion.highlight)}
                                            className="flex-1 text-center px-3 py-1 text-sm text-slate-400 hover:bg-slate-700 rounded"
                                        >
                                            Add to Dictionary
                                        </button>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="p-2">
                                        <h4 className="font-semibold text-slate-200">Grammar Suggestion</h4>
                                        <p className="mt-2 p-2 rounded bg-green-900/50 text-green-200 font-medium">{activeSuggestion.highlight.suggestedPhrase}</p>
                                        {activeSuggestion.highlight.explanation && <p className="mt-2 text-xs italic text-slate-400">"{activeSuggestion.highlight.explanation}"</p>}
                                        <div className="mt-2 pt-2 border-t border-slate-600">
                                            <button onClick={() => handleApplyCorrection(activeSuggestion.highlight, activeSuggestion.highlight.suggestedPhrase!)} className="w-full text-center px-3 py-1.5 text-sm text-white bg-cyan-600 hover:bg-cyan-700 rounded">Apply Correction</button>
                                        </div>
                                    </div>
                                    <div className="border-t border-slate-600 p-1">
                                        <button onClick={() => handleIgnore(activeSuggestion.highlight)} className="w-full text-left px-3 py-1 text-sm text-slate-400 hover:bg-slate-700 rounded">Ignore</button>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>
                 <SuggestionsSidebar
                    highlights={allVisibleHighlights}
                    onSuggestionClick={handleSuggestionClick}
                    activeHighlightKey={activeHighlightKey}
                    onApplyAllFixes={handleApplyAllFixes}
                />
            </div>
        </div>
    );
};

export default PdfViewer;
