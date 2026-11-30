import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CheckCircle2, AlertCircle, Mail, ArrowRight, RefreshCw } from 'lucide-react';
import api from '../../services/api.js';

const maskEmail = (email) => {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}@${domain}`;
};

export const VerifyEmailPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialEmail =
    searchParams.get('email') || sessionStorage.getItem('pendingVerificationEmail') || '';

  const [email, setEmail] = useState(initialEmail);
  const [editingEmail, setEditingEmail] = useState(!initialEmail);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [status, setStatus] = useState('idle'); // idle | verifying | success | error
  const [message, setMessage] = useState('');
  const [resendCooldown, setResendCooldown] = useState(initialEmail ? 60 : 0);
  const [resending, setResending] = useState(false);

  const inputRefs = useRef([]);

  useEffect(() => {
    if (email) {
      sessionStorage.setItem('pendingVerificationEmail', email);
    }
  }, [email]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleDigitChange = (index, value) => {
    const cleanChar = value.replace(/\D/g, '').slice(-1);
    const nextDigits = [...digits];
    nextDigits[index] = cleanChar;
    setDigits(nextDigits);

    if (cleanChar && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const nextDigits = [...digits];
        nextDigits[index] = '';
        setDigits(nextDigits);
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        const nextDigits = [...digits];
        nextDigits[index - 1] = '';
        setDigits(nextDigits);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const nextDigits = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      nextDigits[i] = pasted[i];
    }
    setDigits(nextDigits);
    const targetIdx = Math.min(5, pasted.length);
    inputRefs.current[targetIdx]?.focus();
  };

  const otpCode = digits.join('');

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setStatus('error');
      setMessage('Please enter your registered email address.');
      setEditingEmail(true);
      return;
    }

    if (!/^\d{6}$/.test(otpCode)) {
      setStatus('error');
      setMessage('Please enter all 6 numeric digits of your verification code.');
      return;
    }

    setStatus('verifying');
    setMessage('');

    try {
      const { data } = await api.post('/auth/verify-email', {
        email: cleanEmail,
        otp: otpCode
      });
      setStatus('success');
      setMessage(data.message || 'Email verified successfully!');
      sessionStorage.removeItem('pendingVerificationEmail');
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.message || 'Verification failed. Check your OTP and try again.');
    }
  };

  const handleResendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setEditingEmail(true);
      setStatus('error');
      setMessage('Please enter your email address before requesting a new OTP.');
      return;
    }

    setResending(true);
    setStatus('idle');
    setMessage('');

    try {
      const { data } = await api.post('/auth/resend-verification', { email: cleanEmail });
      setDigits(['', '', '', '', '', '']);
      setResendCooldown(data.cooldownSeconds || 60);
      setMessage(data.message || 'A fresh 6-digit verification OTP has been dispatched.');
      inputRefs.current[0]?.focus();
    } catch (err) {
      setStatus('error');
      const retryAfter = err.response?.data?.retryAfterSeconds;
      if (retryAfter) setResendCooldown(retryAfter);
      setMessage(err.response?.data?.message || 'Unable to resend OTP right now.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-12 bg-slate-50">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center"
      >
        <div className="w-12 h-12 mx-auto rounded-xl bg-blue-50 text-academic-blue flex items-center justify-center mb-4">
          <Mail className="w-6 h-6" />
        </div>

        <h1 className="text-xl font-black text-academic-navy tracking-tight">Verify Your Email</h1>
        <p className="text-xs text-slate-500 mt-1.5 mb-5">
          {email && !editingEmail ? (
            <>
              Enter the 6-digit verification code sent to{' '}
              <strong className="text-slate-800">{maskEmail(email)}</strong>.{' '}
              <button
                type="button"
                onClick={() => setEditingEmail(true)}
                className="text-academic-blue font-semibold hover:underline"
              >
                Change
              </button>
            </>
          ) : (
            'Enter your registered college email and 6-digit verification OTP.'
          )}
        </p>

        {status === 'success' && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2.5 mb-4 text-left">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <span>{message} Redirecting to login...</span>
          </div>
        )}

        {status === 'error' && message && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start space-x-2.5 mb-4 text-left">
            <AlertCircle className="w-4 h-4 text-academic-error flex-shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}

        {status === 'idle' && message && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-academic-navy text-xs flex items-start space-x-2.5 mb-4 text-left">
            <CheckCircle2 className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}

        {status !== 'success' && (
          <form onSubmit={handleVerifySubmit} className="space-y-5">
            {editingEmail && (
              <div className="text-left">
                <label htmlFor="verifyEmailInput" className="block text-xs font-semibold text-slate-700 mb-1">
                  Registered Email Address
                </label>
                <div className="flex gap-2">
                  <input
                    id="verifyEmailInput"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setSearchParams(e.target.value ? { email: e.target.value } : {});
                    }}
                    placeholder="student@college.edu"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
                  />
                  {email && (
                    <button
                      type="button"
                      onClick={() => setEditingEmail(false)}
                      className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 6-digit OTP Boxes */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                6-Digit Verification OTP (Valid for 5 minutes)
              </label>
              <div className="flex justify-center gap-2 sm:gap-2.5" onPaste={handlePaste}>
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    aria-label={`OTP digit ${index + 1}`}
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    className="w-11 h-12 sm:w-12 sm:h-13 text-center text-lg font-mono font-bold text-academic-navy border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-academic-blue focus:border-academic-blue"
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={status === 'verifying' || otpCode.length !== 6}
              className="w-full py-2.5 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-xs shadow-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>{status === 'verifying' ? 'Verifying OTP...' : 'Verify Email'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Didn&apos;t receive the code?</span>
              <button
                type="button"
                disabled={resendCooldown > 0 || resending}
                onClick={handleResendOtp}
                className="inline-flex items-center space-x-1 font-semibold text-academic-blue hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>
                  {resending
                    ? 'Sending...'
                    : resendCooldown > 0
                    ? `Resend OTP in ${resendCooldown}s`
                    : 'Resend OTP'}
                </span>
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 text-xs text-slate-500">
          Already verified?{' '}
          <Link to="/login" className="font-semibold text-academic-blue hover:underline">
            Go to Login
          </Link>
        </div>
      </motion.div>
    </div>
  );
};
