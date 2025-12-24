
import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'framer-motion';

import FileUpload from './FileUpload';
import BlazePdfViewer from './BlazePdfViewer';
import type { UserProfile } from '../types';

interface AdvancedModeProps {
    currentUser: User;
    userProfile: UserProfile;
    onSwitchMode: () => void;
    dictionary: Set<string>;
    addToDictionary: (word: string) => void;
}

// New features for Advanced Mode
const features = [
    {
        icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 01-6.23-.693L4.2 15.3m15.6 0c1.252 2.167 1.683 4.834 1.534 7.423a23.96 23.96 0 01-1.465-2.075M4.2 15.3c-1.252 2.167-1.683 4.834-1.534 7.423a23.96 23.96 0 001.465-2.075" />
            </svg>
        ),
        title: "Advanced Multimodal AI",
        description: "Analyzes text and visual layout, catching errors standard proofreaders miss in complex designs."
    },
    {
        icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10.5 7.5v6m3-3h-6" />
            </svg>
        ),
        title: "Pixel-Perfect Highlighting",
        description: "Identifies the exact location of errors with precise bounding boxes, perfect for scanned pages and images."
    },
    {
        icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 13.5l3 3m0 0l3-3m-3 3v-6m1.06-4.19l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
            </svg>
        ),
        title: "Superior on Scans & Forms",
        description: "Excels where others fail. The go-to choice for proofreading scanned documents, filled-out forms, and design mockups."
    },
    {
        icon: (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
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


const AdvancedMode: React.FC<AdvancedModeProps> = ({ currentUser, userProfile, onSwitchMode, dictionary, addToDictionary }) => {
    const [file, setFile] = useState<File | null>(null);

    const resetState = () => {
        setFile(null);
    };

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
                    <div className="text-4xl md:text-7xl font-bold text-white flex items-center gap-4">
                        Advanced Mode
                        <span className="text-lg font-bold text-violet-300 bg-violet-600/50 border border-violet-500 px-3 py-1 rounded-full">PRO</span>
                    </div>
                    <div className="font-extralight text-base md:text-2xl text-slate-300 py-4 max-w-3xl">
                        Utilizing multimodal AI for pixel-perfect error detection. Ideal for scanned documents, forms, and complex layouts.
                    </div>
                    <div className="w-full max-w-2xl mt-6">
                        <FileUpload onFileSelect={setFile} />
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
                <div className="w-full h-full flex flex-col items-center justify-center animate-scaleIn">
                   <BlazePdfViewer
                     file={file}
                     userProfile={userProfile}
                     currentUser={currentUser}
                     onReset={resetState}
                     dictionary={dictionary}
                     addToDictionary={addToDictionary}
                   />
                </div>
            )}
        </div>
    );
};

export default AdvancedMode;
