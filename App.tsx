
import React, { useState, useCallback, useEffect } from 'react';
import { AuroraBackground } from './components/ui/aurora-background';
import { SignInPage, Testimonial } from '@/components/ui/sign-in';
import { onAuthStateChangedListener, signOutUser, onUserProfileSnapshot, createUserDocumentFromAuth, logActivity } from './services/firebaseService';
import type { User } from 'firebase/auth';
import type { UserProfile } from './types';
import AdminPanel from './components/AdminPanel';
import ClassicMode from './components/ClassicMode';
import AdvancedMode from './components/BlazeMode';
import DictionaryModal from './components/DictionaryModal';
import { useDictionary } from './hooks/useDictionary';

// Make pdfjsLib available globally
declare const pdfjsLib: any;

// Set to true to bypass Firebase auth and use a mock user for testing.
const MOCK_SIGN_IN = true;

const sampleTestimonials: Testimonial[] = [
  {
    avatarSrc: "https://randomuser.me/api/portraits/women/57.jpg",
    name: "Sarah Chen",
    handle: "@sarahdigital",
    text: "Amazing platform! The user experience is seamless and the features are exactly what I needed."
  },
  {
    avatarSrc: "https://randomuser.me/api/portraits/men/64.jpg",
    name: "Marcus Johnson",
    handle: "@marcustech",
    text: "This service has transformed how I work. Clean design, powerful features, and excellent support."
  },
  {
    avatarSrc: "https://randomuser.me/api/portraits/men/32.jpg",
    name: "David Martinez",
    handle: "@davidcreates",
    text: "I've tried many platforms, but this one stands out. Intuitive, reliable, and genuinely helpful for productivity."
  },
];

const ModeSelector = ({ onSelectMode }: { onSelectMode: (mode: 'classic' | 'advanced') => void }) => (
    <div className="relative z-10 w-full min-h-screen flex flex-col items-center justify-center p-4 text-center animate-fadeInUp">
        <h1 className="text-4xl md:text-6xl font-bold text-white mb-4 tracking-tighter">
            Choose Your Proofreading Tool
        </h1>
        <p className="text-slate-300 text-lg md:text-xl mb-12 max-w-3xl">
            Select from our suite of AI-powered tools to proofread your documents.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full">
            <div
                onClick={() => onSelectMode('classic')}
                className="flex flex-col items-center text-center bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-xl p-8 cursor-pointer hover:border-cyan-500 hover:bg-slate-800/80 transition-all duration-300 transform hover:scale-105"
            >
                <h2 className="text-2xl font-bold text-white mb-3 flex items-center justify-center h-8">Classic Mode</h2>
                <p className="text-slate-400">
                    Standard analysis with word-based suggestions. Ideal for text-heavy documents and quick checks.
                </p>
            </div>
            <div
                onClick={() => onSelectMode('advanced')}
                className="flex flex-col items-center text-center bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-xl p-8 cursor-pointer hover:border-violet-500 hover:bg-slate-800/80 transition-all duration-300 transform hover:scale-105"
            >
                <h2 className="text-2xl font-bold text-white mb-3 flex items-center justify-center gap-2 h-8">
                    Advanced Mode
                    <span className="text-xs font-bold text-violet-300 bg-violet-600/50 border border-violet-500 px-2 py-0.5 rounded-full">PRO</span>
                </h2>
                <p className="text-slate-400">
                    Pixel-perfect error detection using advanced multimodal AI. Best for scanned or complex layouts.
                </p>
            </div>
        </div>
    </div>
);

const LoadingScreen = () => (
    <>
        <AuroraBackground />
        <div className="w-full h-screen flex flex-col items-center justify-center">
            <div className="w-16 h-16 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-white font-semibold">Loading your profile...</p>
        </div>
    </>
);


export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [showDictionaryModal, setShowDictionaryModal] = useState(false);
  const [mode, setMode] = useState<'classic' | 'advanced' | null>(null);

  // Lifted dictionary state
  const { dictionary, addToDictionary, removeFromDictionary } = useDictionary(userProfile, MOCK_SIGN_IN);

  const handleLogout = useCallback(async () => {
    if (MOCK_SIGN_IN) {
        setCurrentUser(null);
        setUserProfile(null);
    } else {
        if (currentUser) {
             await logActivity(currentUser.uid, currentUser.email || 'Unknown', 'SIGN_OUT', 'User signed out');
        }
        await signOutUser();
    }
    setShowAdminPanel(false);
    setShowDictionaryModal(false);
    setMode(null);
  }, [currentUser]);

  // Automatic 8-hour session timeout
  useEffect(() => {
    if (MOCK_SIGN_IN || !currentUser) return;

    const lastSignInTime = currentUser.metadata.lastSignInTime;
    if (!lastSignInTime) return;

    const eightHoursInMs = 8 * 60 * 60 * 1000;
    const signInTime = new Date(lastSignInTime).getTime();
    const currentTime = Date.now();
    const timeSinceSignIn = currentTime - signInTime;

    if (timeSinceSignIn >= eightHoursInMs) {
        // Session has expired
        handleLogout();
        alert("Your session has expired (8 hours limit). Please sign in again.");
    } else {
        // Set timer for remaining time
        const timeRemaining = eightHoursInMs - timeSinceSignIn;
        const timerId = setTimeout(() => {
            handleLogout();
            alert("Your session has expired (8 hours limit). Please sign in again.");
        }, timeRemaining);

        return () => clearTimeout(timerId);
    }
  }, [currentUser, handleLogout]);

  useEffect(() => {
    if (MOCK_SIGN_IN) {
        const mockUser = {
            uid: 'mock-admin-user',
            email: 'admin@test.com',
            displayName: 'Mock Admin',
        } as User;

        const mockUserProfile: UserProfile = {
            uid: 'mock-admin-user',
            email: 'admin@test.com',
            isAdmin: true,
            credits: 9999,
            createdAt: { toDate: () => new Date() } as any, // Mocking Firestore Timestamp
            dictionary: ['lorem', 'ipsum'], // Initial mock dictionary
        };

        setCurrentUser(mockUser);
        setUserProfile(mockUserProfile);
        setIsProfileLoading(false);
        return; // Early return to skip Firebase listener setup
    }
      
    let unsubscribeFromProfile: (() => void) | null = null;
    
    const unsubscribeFromAuth = onAuthStateChangedListener(async (user) => {
      if (unsubscribeFromProfile) unsubscribeFromProfile();
      
      if (user) {
        // Ensure the user document is created on sign-in to prevent race conditions
        await createUserDocumentFromAuth(user);
        
        setCurrentUser(user);
        
        // Listen for the profile document to be available
        unsubscribeFromProfile = onUserProfileSnapshot(user.uid, (profile) => {
          setUserProfile(profile as UserProfile);
          setIsProfileLoading(false); // Profile is loaded
        });
      } else {
        // User is signed out
        setCurrentUser(null);
        setUserProfile(null);
        setIsProfileLoading(false);
      }
    });

    return () => {
      unsubscribeFromAuth();
      if (unsubscribeFromProfile) {
        unsubscribeFromProfile();
      }
    };
  }, []);

  if (isProfileLoading) {
    return <LoadingScreen />;
  }

  if (!currentUser || !userProfile) {
    return (
       <SignInPage
        title={<><span className="font-light text-slate-50 tracking-tighter">Welcome to the</span><br/>AI Proofreader</>}
        description="Sign in or create an account to start proofreading your documents."
        heroImageSrc="https://images.unsplash.com/photo-1593720213428-28a5b9e94613?q=80&w=2070&auto=format&fit=crop"
        testimonials={sampleTestimonials}
      />
    );
  }

  return (
    <>
      <AuroraBackground />
       <div className="fixed top-6 right-6 z-50 flex items-center gap-4">
          {userProfile && (
            <div className="flex items-center gap-4">
                {/* Dictionary Button */}
                <button
                    onClick={() => setShowDictionaryModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-800/80 text-slate-200 rounded-md hover:bg-slate-700 transition-colors shadow-lg backdrop-blur-sm border border-slate-700"
                    aria-label="My Dictionary"
                    title="My Dictionary"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                    <span className="hidden sm:inline">Dictionary</span>
                </button>

               {userProfile.isAdmin && (
                  <button
                    onClick={() => setShowAdminPanel(!showAdminPanel)}
                    className="flex items-center gap-2 px-4 py-2 bg-violet-600 text-slate-200 rounded-md hover:bg-violet-700 transition-colors shadow-lg"
                    aria-label="Admin Panel"
                    title="Admin Panel"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M10 12a2 2 0 100-4 2 2 0 000 4z" /><path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" /></svg>
                    <span className="hidden sm:inline">Admin</span>
                  </button>
                )}
                <div className="flex items-center gap-2 px-4 py-2 bg-slate-800/80 text-slate-200 rounded-md shadow-lg backdrop-blur-sm border border-slate-700" title={userProfile.isAdmin ? 'Unlimited Credits' : `${userProfile.credits} credits remaining`}>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79-8-4M4 7l8-4 8 4m0 6c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
                    </svg>
                    <span className="font-semibold">{userProfile.isAdmin ? '∞' : userProfile.credits}</span>
                </div>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 text-slate-200 rounded-md hover:bg-slate-600 transition-colors shadow-lg"
            aria-label="Sign Out"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            <span className="hidden sm:inline">Sign Out</span>
          </button>
      </div>
      
      {showAdminPanel && userProfile?.isAdmin && <AdminPanel onClose={() => setShowAdminPanel(false)} />}
      
      {showDictionaryModal && (
          <DictionaryModal 
              dictionary={dictionary} 
              onRemoveWord={removeFromDictionary} 
              onAddWord={addToDictionary}
              onClose={() => setShowDictionaryModal(false)} 
          />
      )}
      
      <main className="relative z-20 w-full min-h-screen flex flex-col items-center justify-start p-4 sm:p-6 lg:p-8">
        {!mode ? (
            <ModeSelector onSelectMode={setMode} />
        ) : mode === 'classic' ? (
            <ClassicMode 
                currentUser={currentUser} 
                userProfile={userProfile} 
                onSwitchMode={() => setMode(null)} 
                dictionary={dictionary}
                addToDictionary={addToDictionary}
            />
        ) : (
            <AdvancedMode 
                currentUser={currentUser} 
                userProfile={userProfile} 
                onSwitchMode={() => setMode(null)}
                dictionary={dictionary}
                addToDictionary={addToDictionary}
            />
        )}
      </main>

       <a
        href="https://glitchaisolutions.framer.ai/"
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-4 right-4 text-sm font-bold text-slate-500 hover:text-cyan-400 transition-colors duration-300 z-50"
      >
        Made by Glitch AI Solutions
      </a>
    </>
  );
}
