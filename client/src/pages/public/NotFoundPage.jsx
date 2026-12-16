import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, ArrowLeft } from 'lucide-react';

export const NotFoundPage = () => {
  return (
    <div className="min-h-[calc(100vh-10rem)] flex items-center justify-center bg-slate-50 px-4 py-16">
      <div className="max-w-md w-full bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-slate-100 text-academic-navy flex items-center justify-center">
          <FileQuestion className="w-6 h-6" />
        </div>
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-academic-blue">Error 404</span>
          <h1 className="text-2xl font-black text-academic-navy mt-1">Page Not Found</h1>
          <p className="text-xs text-slate-500 mt-2">
            The campus portal page you requested does not exist or may have been moved.
          </p>
        </div>
        <div className="pt-2 flex justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-academic-navy text-white text-xs font-semibold hover:bg-slate-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
          <Link
            to="/events"
            className="inline-flex items-center px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            Explore Events
          </Link>
        </div>
      </div>
    </div>
  );
};
