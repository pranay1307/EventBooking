import React from 'react';
import { FolderX } from 'lucide-react';

export const EmptyState = ({
  icon: Icon = FolderX,
  title = 'No items found',
  description = 'There are no records matching your criteria.',
  action = null
}) => {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center my-6">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 mb-4">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
};
