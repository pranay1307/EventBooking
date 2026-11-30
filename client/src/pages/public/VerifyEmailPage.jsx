import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CheckCircle2, AlertCircle, Mail, ArrowRight } from 'lucide-react';
import api from '../../services/api.js';

export const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [status, setStatus] = useState('idle'); // idle | verifying | success | error
  const [message, setMessage] = useState('');
  const navigate = useNavigate();

  const handleVerify = async (tokenToUse) => {
    if (!tokenToUse) return;
    setStatus('verifying');
    setMessage('');

    try {
      const { data } = await api.post('/auth/verify-email', { token: tokenToUse });
      setStatus('success');
      setMessage(data.message || 'Email verified successfully!');
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.message || 'Verification failed. Token may be invalid or expired.');
    }
  };

  useEffect(() => {
    const urlToken = searchParams.get('token');
    if (urlToken) {
      handleVerify(urlToken);
    }
  }, [searchParams]);

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md bg-white p-8 rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-200 text-center"
      >
        <div className="w-12 h-12 mx-auto rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
          <Mail className="w-6 h-6" />
        </div>

        <h2 className="text-2xl font-black text-slate-900 tracking-tight">Email Verification</h2>
        <p className="text-xs text-slate-500 mt-1 mb-6">
          Enter the 64-character verification token sent to your college inbox
        </p>

        {status === 'success' && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2.5 mb-4">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <span className="text-left">{message} Redirecting to login...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center space-x-2.5 mb-4">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
            <span className="text-left">{message}</span>
          </div>
        )}

        {status !== 'success' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleVerify(token);
            }}
            className="space-y-4"
          >
            <div>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste verification token here"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500 text-xs font-mono text-center"
              />
            </div>

            <button
              type="submit"
              disabled={status === 'verifying' || !token}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs shadow-md shadow-brand-600/20 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>{status === 'verifying' ? 'Verifying...' : 'Confirm Ownership'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        <div className="mt-6 text-xs text-slate-500">
          Already verified?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:underline">
            Go to Login
          </Link>
        </div>
      </motion.div>
    </div>
  );
};
