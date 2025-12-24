
import React, { useState, useRef, useEffect } from 'react';

interface DictionaryModalProps {
    dictionary: Set<string>;
    onRemoveWord: (word: string) => Promise<void>;
    onAddWord: (word: string) => Promise<void>;
    onClose: () => void;
}

const DictionaryModal: React.FC<DictionaryModalProps> = ({ dictionary, onRemoveWord, onAddWord, onClose }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [newWord, setNewWord] = useState('');
    const [isProcessing, setIsProcessing] = useState<boolean | string>(false); // Can be true, false, or the key of the item being processed
    const [confirmation, setConfirmation] = useState('');
    // FIX: Replaced browser-incompatible `NodeJS.Timeout` with `ReturnType<typeof setTimeout>`.
    const confirmationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const words = Array.from(dictionary || []).sort();
    const filteredWords = words.filter((w) => (w as string).toLowerCase().includes(searchTerm.toLowerCase()));

    const showConfirmation = (message: string) => {
        if (confirmationTimeoutRef.current) {
            clearTimeout(confirmationTimeoutRef.current);
        }
        setConfirmation(message);
        confirmationTimeoutRef.current = setTimeout(() => {
            setConfirmation('');
        }, 2500);
    };
    
    useEffect(() => {
        // Cleanup timeout on unmount
        return () => {
            if (confirmationTimeoutRef.current) {
                clearTimeout(confirmationTimeoutRef.current);
            }
        };
    }, []);

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newWord.trim() && !isProcessing) {
            setIsProcessing(true);
            try {
                await onAddWord(newWord.trim());
                setNewWord(''); // Only clear on success
                showConfirmation('Saved!');
            } catch (error) {
                // Error is handled/alerted by the hook
            } finally {
                setIsProcessing(false);
            }
        }
    };

    const handleRemove = async (word: string) => {
        if (isProcessing) return;
        setIsProcessing(word);
        try {
            await onRemoveWord(word);
            showConfirmation('Removed!');
        } catch (error) {
            // Error is handled/alerted by the hook
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fadeIn">
             <div className="bg-slate-900 border border-slate-700 rounded-lg shadow-2xl w-full max-w-md h-[80vh] flex flex-col animate-scaleIn">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-slate-700">
                    <div className="flex items-center gap-3">
                         <h2 className="text-xl font-semibold text-white">Personal Dictionary</h2>
                         {confirmation && (
                            <span className="text-sm font-medium text-emerald-400 flex items-center gap-1 animate-fadeIn">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                                {confirmation}
                            </span>
                         )}
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                {/* Controls */}
                <div className="p-4 border-b border-slate-800 space-y-4 bg-slate-800/30">
                     {/* Add Word Form */}
                     <form onSubmit={handleAdd} className="flex gap-2">
                        <input
                            type="text"
                            placeholder="Add word to dictionary..."
                            value={newWord}
                            onChange={e => setNewWord(e.target.value)}
                            disabled={!!isProcessing}
                            className="flex-grow bg-slate-950 border border-slate-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-slate-500 disabled:opacity-50"
                        />
                        <button 
                            type="submit"
                            disabled={!newWord.trim() || !!isProcessing}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-md disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium min-w-[70px] flex items-center justify-center"
                        >
                            {isProcessing === true ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : 'Add'}
                        </button>
                     </form>

                     {/* Search Bar */}
                     <div className="relative">
                        <input
                            type="text"
                            placeholder="Search your words..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-md px-3 py-2 pl-9 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 placeholder-slate-500"
                        />
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-slate-500 absolute left-2.5 top-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                     </div>
                </div>

                {/* List */}
                <div className="flex-grow overflow-y-auto p-2">
                    {filteredWords.length > 0 ? (
                        <ul className="space-y-1">
                            {filteredWords.map((word) => (
                                <li key={word as string} className="flex items-center justify-between p-2 hover:bg-slate-800 rounded-md group transition-colors">
                                    <span className="text-slate-200 pl-2 font-medium">{word}</span>
                                    <button
                                        onClick={() => handleRemove(word as string)}
                                        disabled={!!isProcessing}
                                        className="text-slate-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all p-2 disabled:opacity-0"
                                        title="Remove from dictionary"
                                    >
                                     {isProcessing === word ? (
                                        <div className="w-5 h-5 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"></div>
                                     ) : (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                                     )}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-40 text-slate-500">
                            <p>{searchTerm ? 'No matching words found.' : 'Dictionary is empty.'}</p>
                        </div>
                    )}
                </div>
                
                <div className="p-4 border-t border-slate-700 bg-slate-800/30">
                     <p className="text-xs text-slate-400 text-center">Words in this dictionary will not be flagged as errors.</p>
                </div>
             </div>
        </div>
    );
};

export default DictionaryModal;
