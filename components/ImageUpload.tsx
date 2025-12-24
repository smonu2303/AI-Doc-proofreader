import React, { useState, useCallback } from 'react';

interface ImageUploadProps {
  onFileSelect: (file: File) => void;
  disabled?: boolean;
}

const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const SUPPORTED_FORMATS = ['image/jpeg', 'image/png', 'image/webp'];

const ImageUpload: React.FC<ImageUploadProps> = ({ onFileSelect, disabled }) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleFile = (file: File | null) => {
    if (!file) return;

    if (!SUPPORTED_FORMATS.includes(file.type)) {
      alert("Only JPG, PNG, and WEBP files are supported.");
      return;
    }
    
    if (file.size > MAX_FILE_SIZE_BYTES) {
      alert(`File is too large. Please upload an image smaller than ${MAX_FILE_SIZE_MB}MB.`);
      return;
    }
    
    onFileSelect(file);
  }

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
      e.dataTransfer.clearData();
    }
  }, [onFileSelect, disabled]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFile(e.target.files[0]);
    }
    e.target.value = '';
  };

  const isDisabled = disabled;
  const cursorClass = isDisabled ? 'cursor-not-allowed' : 'cursor-pointer';
  const hoverClass = isDisabled ? '' : 'hover:border-purple-500 hover:bg-slate-800/80';

  return (
    <div 
        className={`w-full max-w-2xl mx-auto p-10 border-2 border-dashed rounded-xl transition-all duration-300 bg-slate-800/50 border-slate-700 ${hoverClass} ${cursorClass} ${isDragging ? 'border-purple-400 bg-slate-800/90 scale-105 shadow-2xl shadow-purple-500/20' : ''}`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
    >
      <input
        type="file"
        id="image-upload"
        className="hidden"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        disabled={isDisabled}
      />
      <label htmlFor="image-upload" className={`flex flex-col items-center justify-center text-center ${cursorClass}`}>
        <div className="flex items-center justify-center w-16 h-16 rounded-full bg-slate-700/50 text-purple-400 mb-5 border border-slate-600">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
        </div>
        <p className="text-xl font-semibold text-white">
            Upload Your Image
        </p>
        <p className="text-slate-400 mt-2">Drag and drop your image here, or <span className="text-purple-400 font-medium">click to browse</span></p>
        <div className="mt-6 flex items-center text-sm text-slate-500">
             <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                 <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
             </svg>
             <span>Supports JPG, PNG, WEBP up to 5MB</span>
        </div>
      </label>
    </div>
  );
};

export default ImageUpload;