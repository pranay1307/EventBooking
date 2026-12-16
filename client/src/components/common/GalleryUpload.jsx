import React, { useState, useRef } from 'react';
import { Images, UploadCloud, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import api from '../../services/api.js';

export const GalleryUpload = ({
  value = [],
  onChange,
  disabled = false,
  maxPhotos = 5,
  maxSizeMB = 5,
  uploadContext = {}
}) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const inputRef = useRef(null);

  const handleFilesSelected = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setErrorMsg('');
    setSuccessMsg('');

    const remainingSlots = maxPhotos - value.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`Maximum of ${maxPhotos} gallery photographs reached.`);
      return;
    }

    if (files.length > remainingSlots) {
      setErrorMsg(`You can only add ${remainingSlots} more photograph${remainingSlots === 1 ? '' : 's'} (max ${maxPhotos} total).`);
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    for (const file of files) {
      if (!allowed.includes(file.type)) {
        setErrorMsg(`"${file.name}" is unsupported. Only JPEG, PNG, and WebP are allowed.`);
        return;
      }
      if (file.size > maxSizeMB * 1024 * 1024) {
        setErrorMsg(`"${file.name}" exceeds the ${maxSizeMB} MB size limit.`);
        return;
      }
    }

    try {
      setUploading(true);
      setProgress(0);
      const formData = new FormData();
      files.forEach((f) => formData.append('gallery', f));

      const params = new URLSearchParams();
      if (uploadContext?.eventId) params.set('eventId', uploadContext.eventId);
      if (uploadContext?.clubId) params.set('clubId', uploadContext.clubId);

      const queryStr = params.toString() ? `?${params.toString()}` : '';
      const res = await api.post(`/media/gallery${queryStr}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) setProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      });

      const uploaded = (res.data?.data || []).map((item) => ({
        url: item.url || item.secureUrl,
        publicId: item.publicId || ''
      }));

      onChange([...value, ...uploaded]);
      setSuccessMsg(`${uploaded.length} photograph${uploaded.length === 1 ? '' : 's'} added to gallery.`);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Gallery upload failed.');
    } finally {
      setUploading(false);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = (index) => {
    setErrorMsg('');
    setSuccessMsg('');
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-slate-700">
          Event Photo Gallery ({value.length} / {maxPhotos})
        </label>
        {!disabled && value.length < maxPhotos && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="text-xs font-semibold text-academic-indigo hover:underline inline-flex items-center gap-1"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Add Photos</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || uploading}
        onChange={(e) => handleFilesSelected(e.target.files)}
        className="hidden"
      />

      {value.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {value.map((item, idx) => (
            <div key={item.publicId || item.url || idx} className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-square">
              <img src={item.url} alt={`Event gallery ${idx + 1}`} className="w-full h-full object-cover" />
              {!disabled && (
                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  aria-label="Remove gallery photo"
                  className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-900/75 text-white hover:bg-rose-600 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          className={`border-2 border-dashed border-slate-200 rounded-xl p-5 text-center bg-slate-50/50 ${
            disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-slate-300'
          }`}
        >
          <Images className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
          <p className="text-xs font-medium text-slate-600">
            Upload up to {maxPhotos} event photographs (JPEG, PNG, WebP · Max {maxSizeMB} MB each)
          </p>
        </div>
      )}

      {uploading && (
        <div className="space-y-1">
          <p className="text-xs text-slate-600 font-medium">Uploading gallery photos... {progress}%</p>
          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full bg-academic-indigo transition-all" style={{ width: `${Math.max(15, progress)}%` }} />
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-rose-600 flex items-center gap-1 font-medium">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          {errorMsg}
        </p>
      )}
      {successMsg && !errorMsg && (
        <p className="text-xs text-emerald-600 flex items-center gap-1 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
          {successMsg}
        </p>
      )}
    </div>
  );
};
