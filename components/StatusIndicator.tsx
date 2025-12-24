import React from 'react';

interface StatusIndicatorProps {
  status: 'parsing' | 'checking' | 'error';
  error?: string;
}

const Spinner: React.FC = () => (
    <div className="w-12 h-12 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mb-4"></div>
);

const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status, error }) => {
  const getStatusContent = () => {
    switch (status) {
      case 'parsing':
        return {
          icon: <Spinner />,
          title: "Parsing PDF",
          message: "Extracting text from your document. Please wait...",
        };
      case 'checking':
        return {
          icon: <Spinner />,
          title: "Checking with AI",
          message: "Our AI is proofreading your document. This might take a moment.",
        };
      case 'error':
        return {
          icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 text-red-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          ),
          title: "An Error Occurred",
          message: error || "Something went wrong. Please try uploading the file again.",
        };
      default:
        return null;
    }
  };

  const content = getStatusContent();
  if (!content) return null;

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-slate-800/80 backdrop-blur-md border border-slate-700 rounded-lg shadow-md max-w-md text-center">
      {content.icon}
      <h2 className="text-2xl font-bold text-slate-100">{content.title}</h2>
      <p className="mt-2 text-slate-400">{content.message}</p>
    </div>
  );
};

export default StatusIndicator;