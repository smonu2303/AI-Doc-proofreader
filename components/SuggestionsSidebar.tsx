
import React, { useState } from 'react';
import type { Highlight } from './PdfViewer';

interface SuggestionsSidebarProps {
    highlights: Highlight[];
    onSuggestionClick: (highlight: Highlight) => void;
    activeHighlightKey: string | null;
    onApplyAllFixes: () => void;
}

const SuggestionsSidebar: React.FC<SuggestionsSidebarProps> = ({ highlights, onSuggestionClick, activeHighlightKey, onApplyAllFixes }) => {
    const [activeTab, setActiveTab] = useState<'spelling' | 'grammar'>('spelling');

    const spellingErrors = highlights.filter(h => h.type === 'spelling');
    const grammarErrors = highlights.filter(h => h.type === 'grammar');
    
    const activeList = activeTab === 'spelling' ? spellingErrors : grammarErrors;
    
    if (spellingErrors.length === 0 && grammarErrors.length > 0 && activeTab === 'spelling') {
        setActiveTab('grammar');
    }

    const SuggestionItem: React.FC<{ highlight: Highlight }> = ({ highlight }) => {
        const isActive = activeHighlightKey === highlight.key;
        return (
            <button
                onClick={() => onSuggestionClick(highlight)}
                className={`w-full text-left p-3 rounded-md transition-colors duration-200 ${isActive ? 'bg-slate-700 ring-2 ring-cyan-500' : 'hover:bg-slate-700/50'}`}
            >
                {highlight.type === 'spelling' ? (
                    <>
                        <div className="flex justify-between items-center">
                            <span className="font-semibold text-yellow-400">{highlight.word}</span>
                             <span className="text-xs text-slate-400">Page {highlight.page}</span>
                        </div>
                        <p className="text-sm text-slate-300 mt-1">
                            Suggestion: <span className="font-medium text-white">{highlight.suggestions?.[0] || 'N/A'}</span>
                        </p>
                    </>
                ) : (
                    <>
                        <div className="flex justify-between items-center">
                            <p className="font-semibold text-cyan-400 truncate pr-2" title={highlight.incorrectPhrase}>
                                {highlight.incorrectPhrase}
                            </p>
                            <span className="text-xs text-slate-400 flex-shrink-0">Page {highlight.page}</span>
                        </div>
                        <p className="text-sm text-slate-300 mt-1">
                           Change to: <span className="font-medium text-white">{highlight.suggestedPhrase}</span>
                        </p>
                    </>
                )}
            </button>
        );
    };

    return (
        <div className="w-full md:w-[280px] flex-shrink-0 bg-slate-900/50 border border-slate-700 rounded-lg p-3 flex flex-col h-full overflow-hidden">
             <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-lg font-semibold text-white">Corrections</h3>
                {highlights.length > 0 && (
                    <button
                        onClick={onApplyAllFixes}
                        className="px-2 py-1 text-xs bg-cyan-600 text-white rounded hover:bg-cyan-700 transition-colors"
                    >
                        Apply All Fixes
                    </button>
                )}
            </div>
            <div className="flex border-b border-slate-600 mb-3">
                <button
                    onClick={() => setActiveTab('spelling')}
                    disabled={spellingErrors.length === 0}
                    className={`flex-1 py-2 text-sm font-medium transition-colors ${activeTab === 'spelling' ? 'text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-400 hover:text-white'} disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                    Spelling ({spellingErrors.length})
                </button>
                <button
                    onClick={() => setActiveTab('grammar')}
                     disabled={grammarErrors.length === 0}
                    className={`flex-1 py-2 text-sm font-medium transition-colors ${activeTab === 'grammar' ? 'text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-400 hover:text-white'} disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                    Grammar ({grammarErrors.length})
                </button>
            </div>
            <div className="flex-grow overflow-y-auto pr-1 -mr-1 space-y-2">
                {activeList.length > 0 ? (
                    activeList.map(h => <SuggestionItem key={h.key} highlight={h} />)
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-center text-slate-500 p-4">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        <p className="font-medium">No {activeTab} errors found!</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default SuggestionsSidebar;
