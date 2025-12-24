
import { useState, useEffect } from 'react';
import { addToUserDictionary, removeFromUserDictionary } from '@/services/firebaseService';
import type { UserProfile } from '@/types';

export const useDictionary = (userProfile: UserProfile | null, isMock: boolean = false) => {
    const [dictionary, setDictionary] = useState<Set<string>>(new Set());

    // Sync from profile. The profile update comes from the Firestore snapshot, 
    // which includes local latency compensation. This acts as our source of truth.
    useEffect(() => {
        if (userProfile && userProfile.dictionary) {
            setDictionary(new Set(userProfile.dictionary.map(w => w.toLowerCase())));
        } else {
            setDictionary(new Set());
        }
    }, [userProfile]);

    const addToDictionary = async (word: string) => {
        if (!word) return;
        const lowerWord = word.toLowerCase();
        
        if (isMock) {
            setDictionary(prev => {
                const newSet = new Set(prev);
                newSet.add(lowerWord);
                return newSet;
            });
            return;
        }

        if (userProfile?.uid) {
            try {
                await addToUserDictionary(userProfile.uid, lowerWord);
            } catch (error) {
                console.error("Failed to add to dictionary in Firestore:", error);
                alert("Failed to save word. Please check your Firestore Security Rules in the Firebase Console.");
                throw error; // Re-throw so UI knows it failed
            }
        }
    };

    const removeFromDictionary = async (word: string) => {
        if (!word) return;
        const lowerWord = word.toLowerCase();

        if (isMock) {
             setDictionary(prev => {
                const newSet = new Set(prev);
                newSet.delete(lowerWord);
                return newSet;
            });
            return;
        }

        if (userProfile?.uid) {
            try {
                await removeFromUserDictionary(userProfile.uid, lowerWord);
            } catch (error) {
                console.error("Failed to remove from dictionary in Firestore:", error);
                alert("Failed to remove word. Please check your Firestore Security Rules in the Firebase Console.");
                throw error; // Re-throw so UI knows it failed
            }
        }
    };

    return { dictionary, addToDictionary, removeFromDictionary };
};
