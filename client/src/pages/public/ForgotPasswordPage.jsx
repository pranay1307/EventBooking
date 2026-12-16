import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, ArrowRight, AlertCircle, CheckCircle2, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import api from '../../services/api.js';

export const ForgotPasswordPage = () => {
  const [step, setStep] = useState(1); // 1: Email Form, 2: 6-Digit OTP Form
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const otpInputRefs = useRef([]);
  const navigate = useNavigate();

  // Cooldown countdown timer
  useEffect(() => {
    let timer;
    if (cooldown > 0) {
      timer = setInterval(() => setCooldown((prev) => prev - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    if (!email || loading) return;

    setError('');
    setInfoMessage('');
    setLoading(true);

    try {
      const { data } = await api.post('/auth/forgot-password', {
        email: email.trim().toLowerCase()
      });
      setStep(2);
      setInfoMessage('If your account exists, a 6-digit security code has been sent to your email.');
      setCooldown(data.cooldownSeconds || 60);
      setOtp(['', '', '', '', '', '']);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to dispatch recovery code.';
      setError(msg);
      if (err.response?.status === 429 && err.response?.data?.retryAfterSeconds) {
        setCooldown(err.response.data.retryAfterSeconds);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;

    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);

    // Auto-advance focus to next digit box
    if (value && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim();
    if (/^\d{6}$/.test(pasted)) {
      const digits = pasted.split('');
      setOtp(digits);
      otpInputRefs.current[5]?.focus();
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const fullOtp = otp.join('');
    if (fullOtp.length !== 6 || loading) {
      setError('Please enter all 6 digits of the verification code.');
      return;
    }

    setError('');
    setInfoMessage('');
    setLoading(true);

    try {
      const { data } = await api.post('/auth/verify-reset-otp', {
        email: email.trim().toLowerCase(),
        otp: fullOtp
      });

      // Pass single-use reset authorization token to the reset password page
      navigate('/reset-password', {
        state: {
          email: email.trim().toLowerCase(),
          resetAuthToken: data.resetAuthToken
        },
        replace: true
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-12 bg-slate-50">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-academic-navy flex items-center justify-center mx-auto mb-3">
            <KeyRound className="w-6 h-6 text-academic-navy" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {step === 1 ? 'Password Recovery' : 'Verify Recovery Code'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {step === 1
              ? 'Enter your registered campus email to receive a secure 6-digit OTP.'
              : `Enter the 6-digit verification code sent to ${email}.`}
          </p>
        </div>

        {infoMessage && (
          <div className="mb-4 p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-start space-x-2.5 text-xs text-blue-900">
            <CheckCircle2 className="w-4 h-4 text-academic-blue flex-shrink-0 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start space-x-2.5 text-xs text-academic-error">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 1 ? (
          /* Step 1: Email Form */
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label htmlFor="recoveryEmail" className="block text-xs font-semibold text-slate-700 mb-1">
                College Email Address <span className="text-academic-error">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="recoveryEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name.roll@kiet.edu"
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !email}
              className="w-full py-2.5 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-xs transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>{loading ? 'Sending Code...' : 'Send 6-Digit OTP'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          /* Step 2: 6-Digit OTP Form */
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2 text-center">
                6-Digit Security Code
              </label>
              <div className="flex justify-center gap-2" onPaste={handlePaste}>
                {otp.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (otpInputRefs.current[idx] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    className="w-10 h-12 text-center text-lg font-bold font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-academic-blue focus:border-academic-blue text-slate-900 bg-slate-50"
                  />
                ))}
              </div>
              <p className="text-[11px] text-slate-400 text-center mt-2">
                Valid for 5 minutes. 5 verification attempts allowed.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || otp.join('').length !== 6}
              className="w-full py-2.5 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-xs transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loading ? 'Verifying Code...' : 'Verify & Continue'}</span>
            </button>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-slate-500 hover:text-slate-800 font-medium"
              >
                &larr; Change Email
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={handleRequestOtp}
                className="text-academic-blue hover:underline font-semibold disabled:text-slate-400 flex items-center space-x-1"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                <span>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}</span>
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-xs text-slate-500 mt-6 pt-4 border-t border-slate-100">
          Remember your password?{' '}
          <Link to="/login" className="font-semibold text-academic-blue hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};
