import React, { useState } from 'react';
import { 
    signInWithGooglePopup, 
    signInAuthUserWithEmailAndPassword, 
    createAuthUserWithEmailAndPassword 
} from '@/services/firebaseService';

// --- HELPER COMPONENTS (ICONS) ---

const GoogleIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 48 48">
        <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s12-5.373 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-2.641-.21-5.236-.611-7.743z" />
        <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
        <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
        <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C42.022 35.026 44 30.038 44 24c0-2.641-.21-5.236-.611-7.743z" />
    </svg>
);

const Eye = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>
);

const EyeOff = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
        <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
        <line x1="2" x2="22" y1="2" y2="22"/>
    </svg>
);


// --- TYPE DEFINITIONS ---

export interface Testimonial {
  avatarSrc: string;
  name: string;
  handle: string;
  text: string;
}

interface SignInPageProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  heroImageSrc?: string;
  testimonials?: Testimonial[];
}

const defaultFormFields = {
    email: '',
    password: '',
    confirmPassword: '',
};

// --- SUB-COMPONENTS ---

// A wrapper component for input fields to give them a glass-like UI effect.
const GlassInputWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-2xl border border-slate-700 bg-slate-50/5 backdrop-blur-sm transition-colors focus-within:border-violet-400/70 focus-within:bg-violet-500/10">
    {children}
  </div>
);

const TestimonialCard = ({ testimonial, delay }: { testimonial: Testimonial, delay: string }) => (
  <div className={`animate-testimonial ${delay} flex items-start gap-3 rounded-3xl bg-slate-900/40 bg-zinc-800/40 backdrop-blur-xl border border-white/10 p-5 w-64`}>
    <img src={testimonial.avatarSrc} className="h-10 w-10 object-cover rounded-2xl" alt="avatar" />
    <div className="text-sm leading-snug">
      <p className="flex items-center gap-1 font-medium">{testimonial.name}</p>
      <p className="text-slate-400">{testimonial.handle}</p>
      <p className="mt-1 text-slate-50/80">{testimonial.text}</p>
    </div>
  </div>
);

// --- MAIN COMPONENT ---

export const SignInPage: React.FC<SignInPageProps> = ({
  title = <span className="font-light text-slate-50 tracking-tighter">Welcome</span>,
  description = "Access your account and continue your journey with us",
  heroImageSrc,
  testimonials = [],
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [formFields, setFormFields] = useState(defaultFormFields);
  const { email, password, confirmPassword } = formFields;
  const [error, setError] = useState('');

  const resetFormFields = () => {
    setFormFields(defaultFormFields);
    setError('');
  };

  const handleGoogleSignIn = async () => {
    try {
        await signInWithGooglePopup();
    } catch (err) {
        setError("Could not complete Google sign-in. Please try again.");
        console.error('Google sign in error', err);
    }
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setFormFields({ ...formFields, [name]: value });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (isSignUp) {
        if (password !== confirmPassword) {
            setError("Passwords do not match");
            return;
        }
        try {
            await createAuthUserWithEmailAndPassword(email, password);
            resetFormFields();
        } catch (err: any) {
            if (err.code === 'auth/email-already-in-use') {
                setError('Cannot create user, email already in use');
            } else if (err.code === 'auth/weak-password') {
                setError('Password should be at least 6 characters');
            } else {
                setError('An error occurred during sign up');
                console.error(err);
            }
        }
    } else {
        try {
            await signInAuthUserWithEmailAndPassword(email, password);
            resetFormFields();
        } catch (err: any) {
            if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
                setError('Incorrect email or password');
            } else {
                setError('An error occurred during sign in');
                console.error(err);
            }
        }
    }
  };

  const toggleMode = () => {
    setIsSignUp(!isSignUp);
    resetFormFields();
  };

  return (
    <div className="h-[100dvh] flex flex-col md:flex-row font-sans w-[100dvw]">
      {/* Left column: sign-in form */}
      <section className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="flex flex-col gap-6">
            <h1 className="animate-element animate-delay-100 text-4xl md:text-5xl font-semibold leading-tight text-slate-50">{title}</h1>
            <p className="animate-element animate-delay-200 text-slate-400">{description}</p>

            <form className="space-y-5" onSubmit={handleSubmit}>
              <div className="animate-element animate-delay-300">
                <label className="text-sm font-medium text-slate-400">Email Address</label>
                <GlassInputWrapper>
                  <input name="email" type="email" value={email} onChange={handleChange} placeholder="Enter your email address" required className="w-full bg-transparent text-sm p-4 rounded-2xl focus:outline-none" />
                </GlassInputWrapper>
              </div>

              <div className="animate-element animate-delay-400">
                <label className="text-sm font-medium text-slate-400">Password</label>
                <GlassInputWrapper>
                  <div className="relative">
                    <input name="password" type={showPassword ? 'text' : 'password'} value={password} onChange={handleChange} placeholder="Enter your password" required className="w-full bg-transparent text-sm p-4 pr-12 rounded-2xl focus:outline-none" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-3 flex items-center">
                      {showPassword ? <EyeOff className="w-5 h-5 text-slate-400 hover:text-slate-50 transition-colors" /> : <Eye className="w-5 h-5 text-slate-400 hover:text-slate-50 transition-colors" />}
                    </button>
                  </div>
                </GlassInputWrapper>
              </div>
              
              {isSignUp && (
                <div className="animate-element animate-delay-500">
                  <label className="text-sm font-medium text-slate-400">Confirm Password</label>
                  <GlassInputWrapper>
                      <input name="confirmPassword" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={handleChange} placeholder="Confirm your password" required className="w-full bg-transparent text-sm p-4 pr-12 rounded-2xl focus:outline-none" />
                  </GlassInputWrapper>
                </div>
              )}

              {!isSignUp && (
                  <div className="animate-element animate-delay-500 flex items-center justify-between text-sm">
                      <label className="flex items-center gap-3 cursor-pointer">
                          <input type="checkbox" name="rememberMe" className="custom-checkbox" />
                          <span className="text-slate-50/90">Keep me signed in</span>
                      </label>
                      <a href="#" onClick={(e) => { e.preventDefault(); alert("Password reset functionality to be implemented."); }} className="hover:underline text-violet-400 transition-colors">Reset password</a>
                  </div>
              )}

              {error && (
                <p className="text-red-400 text-sm animate-element animate-delay-500">{error}</p>
              )}

              <button type="submit" className="animate-element animate-delay-600 w-full rounded-2xl bg-violet-600 py-4 font-medium text-white hover:bg-violet-700 transition-colors">
                {isSignUp ? 'Create Account' : 'Sign In'}
              </button>
            </form>

            <div className="animate-element animate-delay-700 relative flex items-center justify-center">
              <span className="w-full border-t border-slate-700"></span>
              <span className="px-4 text-sm text-slate-400 bg-slate-950 absolute">Or continue with</span>
            </div>

            <button onClick={handleGoogleSignIn} className="animate-element animate-delay-800 w-full flex items-center justify-center gap-3 border border-slate-700 rounded-2xl py-4 hover:bg-slate-800 transition-colors">
                <GoogleIcon />
                Continue with Google
            </button>

            <p className="animate-element animate-delay-900 text-center text-sm text-slate-400">
              {isSignUp ? 'Already have an account?' : 'New to our platform?'}
              <a href="#" onClick={(e) => { e.preventDefault(); toggleMode(); }} className="ml-1 text-violet-400 hover:underline transition-colors">
                  {isSignUp ? 'Sign In' : 'Create Account'}
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* Right column: hero image + testimonials */}
      {heroImageSrc && (
        <section className="hidden md:block flex-1 relative p-4">
          <div className="animate-slide-right animate-delay-300 absolute inset-4 rounded-3xl bg-cover bg-center" style={{ backgroundImage: `url(${heroImageSrc})` }}></div>
          {testimonials.length > 0 && (
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-4 px-8 w-full justify-center">
              <TestimonialCard testimonial={testimonials[0]} delay="animate-delay-1000" />
              {testimonials[1] && <div className="hidden xl:flex"><TestimonialCard testimonial={testimonials[1]} delay="animate-delay-1200" /></div>}
              {testimonials[2] && <div className="hidden 2xl:flex"><TestimonialCard testimonial={testimonials[2]} delay="animate-delay-1400" /></div>}
            </div>
          )}
        </section>
      )}
    </div>
  );
};