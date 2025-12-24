import React from 'react';

interface ApiKeySelectorProps {
  onKeySelected: () => void;
  error?: string;
}

const AppIcon = () => (
    <div className="flex items-center justify-center w-16 h-16 mx-auto mb-6 bg-slate-800/50 border border-slate-700 rounded-xl shadow-lg">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
    </div>
);

const ApiKeySelector: React.FC<ApiKeySelectorProps> = ({ onKeySelected, error }) => {
  const handleSelectKey = async () => {
    try {
      await window.aistudio.openSelectKey();
      // Assume success and optimistically update UI to avoid race conditions
      onKeySelected();
    } catch (e) {
      console.error("Failed to open API key selection dialog:", e);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 text-center">
      <div className="w-full max-w-lg bg-slate-800/60 backdrop-blur-sm border border-slate-700 shadow-2xl rounded-lg p-8 animate-fadeInUp">
        <AppIcon />
        <h1 className="text-3xl font-bold text-white mb-4">API Key Required</h1>
        <p className="text-slate-400 mb-6">
          To use The AI Proofreader, you need to select a Google AI API key. This key is used to access the AI models that power the analysis.
        </p>

        {error && (
            <div className="bg-red-900/50 border border-red-700 text-red-300 p-3 rounded-md mb-6 text-sm">
                {error}
            </div>
        )}

        <button
          onClick={handleSelectKey}
          className="w-full px-6 py-3 bg-cyan-600 text-white font-semibold rounded-lg hover:bg-cyan-700 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-opacity-50 transition-all duration-300 transform hover:scale-105"
        >
          Select API Key
        </button>
        <p className="text-xs text-slate-500 mt-4">
          For more information, please visit the{' '}
          <a
            href="https://ai.google.dev/gemini-api/docs/billing"
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 hover:underline"
          >
            billing documentation
          </a>.
        </p>
      </div>
       <a
        href="https://glitchaisolutions.framer.ai/"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-4 right-4 text-sm font-bold text-slate-500 hover:text-cyan-400 transition-colors duration-300 z-50"
      >
        Made by Glitch AI Solutions
      </a>
    </div>
  );
};

export default ApiKeySelector;