import React from 'react';
import { Calendar, Heart } from 'lucide-react';

export const Footer = () => {
  return (
    <footer className="bg-white border-t border-slate-200 mt-auto py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
        <div className="flex items-center space-x-2">
          <Calendar className="w-4 h-4 text-brand-600" />
          <span className="font-semibold text-slate-700">EventNext</span>
          <span>&copy; {new Date().getFullYear()} KIET Campus Events. Configurable Demo Environment.</span>
        </div>
        <div className="flex items-center space-x-1">
          <span>Engineered with MERN, Tailwind CSS & Motion</span>
        </div>
      </div>
    </footer>
  );
};
