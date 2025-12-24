
import type { Timestamp } from 'firebase/firestore';

// Represents a single text item extracted from a PDF page by PDF.js
export interface TextItem {
    str: string;
    dir: string;
    width: number;
    height: number;
    transform: number[]; // [scaleX, skewY, skewX, scaleY, x, y]
    fontName: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  isAdmin: boolean;
  credits: number;
  createdAt: Timestamp;
  dictionary?: string[];
}

// Fix: Centralized GrammarSuggestion type.
export interface GrammarSuggestion {
    suggestion: string;
    explanation: string;
}

// New types for Blaze Mode
export interface BoundingBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface BlazeError {
    key: string; // Unique key for React rendering
    errorType: 'spelling' | 'grammar';
    incorrectPhrase: string;
    suggestedPhrase: string;
    explanation: string;
    boundingBox: BoundingBox;
}

export interface ActivityLog {
    id: string;
    uid: string;
    email: string;
    action: 'SIGN_UP' | 'LOGIN' | 'SIGN_OUT' | 'ANALYSIS_CLASSIC' | 'ANALYSIS_ADVANCED' | 'ANALYSIS_IMAGE' | 'CREDIT_ADJUSTMENT';
    details: string;
    timestamp: Timestamp;
}
