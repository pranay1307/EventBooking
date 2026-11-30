import React from 'react';

export const Badge = ({ children, variant = 'default', className = '' }) => {
  const variants = {
    default: 'bg-slate-100 text-slate-700 border-slate-200',
    primary: 'bg-blue-50 text-academic-blue border-blue-200',
    navy: 'bg-slate-900 text-white border-slate-900',
    success: 'bg-emerald-50 text-academic-success border-emerald-200',
    warning: 'bg-amber-50 text-academic-warning border-amber-200',
    danger: 'bg-red-50 text-academic-error border-red-200'
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${variants[variant] || variants.default} ${className}`}
    >
      {children}
    </span>
  );
};
