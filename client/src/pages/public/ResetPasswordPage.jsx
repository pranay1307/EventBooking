import React, { useState } from 'react';
import { useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { Lock, ArrowRight, AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import api from '../../services/api.js';

export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Support both state-based token (from OTP verification) and legacy query token
  const emailFromState = location.state?.email || '';
  const resetAuthToken = location.state?.resetAuthToken || searchParams.get('token') || '';

  const [email, setEmail] = useState(emailFromState);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!resetAuthToken) {
      setStatus('error');
      setMessage('Missing reset authorization. Please restart the password recovery process.');
      return;
    }

    if (newPassword.length < 8) {
      setStatus('error');
      setMessage('Password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setStatus('error');
      setMessage('New password and confirmation do not match.');
      return;
    }

    setStatus('loading');
    setMessage('');

    try {
      const { data } = await api.post('/auth/reset-password', {
        email: email.trim().toLowerCase(),
        resetAuthToken,
        newPassword,
        confirmPassword
      });
      setStatus('success');
      setMessage(data.message || 'Password reset successful! Redirecting to login...');
      setTimeout(() => navigate('/login', { replace: true }), 2500);
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.message || 'Password reset failed. The authorization code may have expired.');
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-12 bg-slate-50">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-academic-navy flex items-center justify-center mx-auto mb-3">
            <Lock className="w-6 h-6 text-academic-navy" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Set New Password</h1>
          <p className="text-xs text-slate-500 mt-1">
            Choose a strong password with at least 8 characters for your campus account.
          </p>
        </div>

        {!resetAuthToken && (
          <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start space-x-2">
            <ShieldAlert className="w-4 h-4 text-academic-warning flex-shrink-0 mt-0.5" />
            <div>
              <span>No reset authorization detected. Please enter your email to receive a 6-digit verification code.</span>
              <div className="mt-2">
                <Link to="/forgot-password" className="font-bold text-academic-blue hover:underline">
                  Go to Password Recovery &rarr;
                </Link>
              </div>
            </div>
          </div>
        )}

        {status === 'success' && (
          <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start space-x-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}

        {status === 'error' && (
          <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start space-x-2.5 text-xs text-academic-error">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}

        {resetAuthToken && (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {!emailFromState && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Confirm College Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name.roll@kiet.edu"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-academic-blue"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Password *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-academic-blue"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Confirm New Password *</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-academic-blue"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={status === 'loading'}
              className="w-full mt-2 py-2.5 rounded-lg bg-academic-navy hover:bg-slate-800 text-white font-semibold text-xs transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>{status === 'loading' ? 'Updating Password...' : 'Reset Password & Revoke Sessions'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        <p className="text-center text-xs text-slate-500 mt-6 pt-4 border-t border-slate-100">
          Return to{' '}
          <Link to="/login" className="font-semibold text-academic-blue hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};
