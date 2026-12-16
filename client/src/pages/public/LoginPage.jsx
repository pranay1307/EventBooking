import React, { useState, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { Lock, Mail, AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth, isPathAuthorizedForUser, getPreferredDashboardForUser } from '../../context/AuthContext.jsx';

export const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const passwordInputRef = useRef(null);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setVerificationEmail('');
    setSubmitting(true);

    try {
      const res = await login(email.trim().toLowerCase(), password);
      const loggedInUser = res?.data?.user;
      const fromPath = location.state?.from?.pathname;

      if (
        fromPath &&
        !['/login', '/register', '/forgot-password', '/reset-password'].includes(fromPath) &&
        isPathAuthorizedForUser(loggedInUser, fromPath)
      ) {
        navigate(fromPath, { replace: true });
      } else {
        navigate(getPreferredDashboardForUser(loggedInUser), { replace: true });
      }
    } catch (err) {
      const resData = err.response?.data;
      if (resData?.requiresVerification && resData?.email) {
        sessionStorage.setItem('pendingVerificationEmail', resData.email);
        setVerificationEmail(resData.email);
      }
      // EN-005: Retain email, clear password, reset visibility, focus password input
      setPassword('');
      setShowPassword(false);
      setTimeout(() => passwordInputRef.current?.focus(), 50);
      setError(resData?.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-12 bg-slate-50">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md bg-white p-8 rounded-2xl shadow-sm border border-slate-200"
      >
        <div className="text-center mb-7">
          <h1 className="text-2xl font-black text-academic-navy tracking-tight">Welcome Back</h1>
          <p className="text-xs text-slate-500 mt-1">Sign in with your verified campus credentials</p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-2.5">
            <div className="flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-academic-error" />
              <span>{error}</span>
            </div>
            {verificationEmail && (
              <div className="pl-6">
                <Link
                  to={`/verify-email?email=${encodeURIComponent(verificationEmail)}`}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-academic-navy text-white font-semibold text-xs hover:bg-slate-800"
                >
                  Verify Email with 6-Digit OTP &rarr;
                </Link>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label htmlFor="loginEmail" className="block font-semibold text-slate-700 mb-1">
              College Email <span className="text-academic-error">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                id="loginEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@kiet.edu"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="loginPassword" className="block font-semibold text-slate-700">
                Password <span className="text-academic-error">*</span>
              </label>
              <Link to="/forgot-password" className="text-[11px] font-semibold text-academic-blue hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                id="loginPassword"
                ref={passwordInputRef}
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-9 pr-9 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 py-2.5 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-xs shadow-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
            {!submitting && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500 mt-6 pt-4 border-t border-slate-100">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-academic-blue hover:underline">
            Register as Student
          </Link>
        </p>
      </motion.div>
    </div>
  );
};
