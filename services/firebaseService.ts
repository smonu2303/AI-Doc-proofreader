
import { app } from '@/firebaseConfig';
import {
    getAuth,
    signInWithPopup,
    GoogleAuthProvider,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    type User,
} from 'firebase/auth';
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    collection,
    getDocs,
    addDoc,
    onSnapshot,
    serverTimestamp,
    updateDoc,
    increment,
    query,
    arrayUnion,
    arrayRemove,
    orderBy,
    limit
} from 'firebase/firestore';

import type { UserProfile, ActivityLog } from '@/types';

export const auth = getAuth(app);
export const db = getFirestore(app);

const ADMIN_UID = '8SZJvO49INffARPIMEVxUaBxZan1';
const STARTING_CREDITS = 4;

// LOGGING

export const logActivity = async (uid: string, email: string, action: string, details: string) => {
    try {
        await addDoc(collection(db, 'activities'), {
            uid,
            email,
            action,
            details,
            timestamp: serverTimestamp()
        });
    } catch (error) {
        console.error("Error logging activity:", error);
    }
};

export const getAllActivities = async (limitCount = 100): Promise<ActivityLog[]> => {
    try {
        const q = query(collection(db, 'activities'), orderBy('timestamp', 'desc'), limit(limitCount));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ActivityLog));
    } catch (error) {
        console.error("Error fetching activities:", error);
        return [];
    }
};

// AUTHENTICATION

export const signInWithGooglePopup = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    if (result.user) {
        await logActivity(result.user.uid, result.user.email || 'Unknown', 'LOGIN', 'User signed in with Google');
    }
    return result;
};

export const createAuthUserWithEmailAndPassword = async (email: string, password: string) => {
    if (!email || !password) return;
    return await createUserWithEmailAndPassword(auth, email, password);
};

export const signInAuthUserWithEmailAndPassword = async (email: string, password: string) => {
    if (!email || !password) return;
    const result = await signInWithEmailAndPassword(auth, email, password);
    if (result.user) {
        await logActivity(result.user.uid, result.user.email || 'Unknown', 'LOGIN', 'User signed in with Email/Password');
    }
    return result;
};

export const signOutUser = async () => await signOut(auth);

export const onAuthStateChangedListener = (callback: (user: User | null) => void) =>
    onAuthStateChanged(auth, callback);

// FIRESTORE USER PROFILE

export const createUserDocumentFromAuth = async (userAuth: User) => {
    if (!userAuth) return;

    const userDocRef = doc(db, 'users', userAuth.uid);
    const userSnapshot = await getDoc(userDocRef);

    if (!userSnapshot.exists()) {
        const { email, uid } = userAuth;
        const createdAt = serverTimestamp();
        const isAdmin = uid === ADMIN_UID;

        try {
            await setDoc(userDocRef, {
                uid,
                email,
                createdAt,
                isAdmin,
                credits: STARTING_CREDITS,
                dictionary: [],
            });
            
            // Log sign up
            if (email) {
                await logActivity(uid, email, 'SIGN_UP', 'User created account');
            }

        } catch (error) {
            console.error('error creating the user', error);
        }
    }
};

export const getUserProfile = async (uid: string) => {
    const userDocRef = doc(db, 'users', uid);
    const userSnapshot = await getDoc(userDocRef);
    return userSnapshot.exists() ? userSnapshot.data() : null;
};


export const onUserProfileSnapshot = (uid: string, callback: (profile: UserProfile | null) => void) => {
    const userDocRef = doc(db, 'users', uid);
    return onSnapshot(userDocRef, (doc) => {
        callback(doc.exists() ? (doc.data() as UserProfile) : null);
    });
};


export const updateUserCredits = async (uid: string, newCreditAmount: number) => {
    const userDocRef = doc(db, 'users', uid);
    await updateDoc(userDocRef, { credits: newCreditAmount });
};

export const addToUserDictionary = async (uid: string, word: string) => {
    const userDocRef = doc(db, 'users', uid);
    // Use setDoc with merge: true to safely create the field if it doesn't exist
    await setDoc(userDocRef, {
        dictionary: arrayUnion(word.toLowerCase())
    }, { merge: true });
};

export const removeFromUserDictionary = async (uid: string, word: string) => {
    const userDocRef = doc(db, 'users', uid);
    await setDoc(userDocRef, {
        dictionary: arrayRemove(word.toLowerCase())
    }, { merge: true });
};

// ADMIN FUNCTIONS

export const getAllUsers = async (): Promise<UserProfile[]> => {
    const usersCollectionRef = collection(db, 'users');
    const q = query(usersCollectionRef);
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => doc.data() as UserProfile);
};

export const updateUserCreditsForUser = async (uid: string, creditsToChange: number) => {
    if (typeof creditsToChange !== 'number') return;
    const userDocRef = doc(db, 'users', uid);
    await updateDoc(userDocRef, {
        credits: increment(creditsToChange)
    });
    
    // Log admin action
    const userSnapshot = await getDoc(userDocRef);
    if (userSnapshot.exists()) {
        const userData = userSnapshot.data() as UserProfile;
        await logActivity(uid, userData.email, 'CREDIT_ADJUSTMENT', `Admin changed credits by ${creditsToChange}`);
    }
};
