import React, { useState, useRef } from 'react';
import { UploadCloud, CheckCircle2, AlertCircle, Link as LinkIcon } from 'lucide-react';
import api from '../../services/api.js';

export const ImageUpload = ({
  label = 'Image Upload',
  value = '',
  publicId = '',
  onChange,
  type = 'poster',
  maxSizeMB = 5,
  disabled = false,
  helperText = '',
  uploadContext = {} // optional { eventId, clubId }
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isManualUrl, setIsManualUrl] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = async (file) => {
    if (!file) return;

    setErrorMsg('');
    setSuccessMsg('');
    setUploadProgress(0);

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setErrorMsg('Please upload a valid image file (JPEG, PNG, or WebP).');
      return;
    }

    const maxSizeBytes = maxSizeMB * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setErrorMsg(`File size exceeds maximum allowed limit of ${maxSizeMB} MB.`);
      return;
    }

    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('image', file);

      const params = new URLSearchParams({ type });
      if (uploadContext?.eventId) params.set('eventId', uploadContext.eventId);
      if (uploadContext?.clubId) params.set('clubId', uploadContext.clubId);

      const response = await api.post(`/media/upload?${params.toString()}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        }
      });

      const uploadedUrl = response.data?.data?.url || response.data?.data?.secureUrl;
      const uploadedPublicId = response.data?.data?.publicId || '';

      if (response.data?.success && uploadedUrl) {
        onChange(uploadedUrl, uploadedPublicId);
        setSuccessMsg('Image uploaded successfully via Cloudinary CDN.');
      } else {
        setErrorMsg('Upload failed. Server did not return a valid image URL.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to upload image.';
      setErrorMsg(msg);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || isUploading) return;
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled && !isUploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleRemove = (e) => {
    e.stopPropagation();
    setSuccessMsg('');
    setErrorMsg('');
    onChange('', '');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-slate-700">{label}</label>
        {!disabled && (
          <button
            type="button"
            onClick={() => {
              setIsManualUrl(!isManualUrl);
              setErrorMsg('');
            }}
            className="text-xs text-academic-navy hover:text-academic-indigo font-medium flex items-center gap-1 transition-colors"
          >
            {isManualUrl ? (
              <>
                <UploadCloud className="w-3.5 h-3.5" />
                Switch to File Upload
              </>
            ) : (
              <>
                <LinkIcon className="w-3.5 h-3.5" />
                Enter Direct URL Instead
              </>
            )}
          </button>
        )}
      </div>

      {isManualUrl ? (
        <div className="relative">
          <input
            type="url"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value, '')}
            placeholder="https://res.cloudinary.com/... or HTTPS image URL"
            className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-indigo/25 focus:border-academic-indigo transition-colors font-mono"
          />
        </div>
      ) : (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`border-2 border-dashed rounded-xl p-4 transition-all text-center ${
            isDragging
              ? 'border-academic-indigo bg-indigo-50/50'
              : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
          } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          onClick={() => {
            if (!disabled && !isUploading && fileInputRef.current) {
              fileInputRef.current.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled || isUploading}
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFileChange(e.target.files[0]);
              }
            }}
            className="hidden"
          />

          {value ? (
            <div className="flex items-center gap-4 text-left">
              <div className="w-20 h-20 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200">
                <img
                  src={value}
                  alt="Uploaded preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate">{value}</p>
                <p className="text-xs text-emerald-600 flex items-center gap-1 mt-0.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {publicId ? 'Stored on Cloudinary CDN' : 'Image Attached'}
                </p>
                {!disabled && (
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (fileInputRef.current) fileInputRef.current.click();
                      }}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                    >
                      Replace Image
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={handleRemove}
                      className="text-xs font-medium text-rose-600 hover:text-rose-800"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-3 flex flex-col items-center justify-center">
              {isUploading ? (
                <div className="flex flex-col items-center w-full max-w-xs">
                  <div className="w-8 h-8 border-4 border-academic-navy border-t-transparent rounded-full animate-spin mb-2" />
                  <p className="text-xs font-semibold text-slate-700">
                    Uploading to Cloudinary... {uploadProgress > 0 ? `${uploadProgress}%` : ''}
                  </p>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-academic-indigo transition-all duration-200"
                      style={{ width: `${Math.max(15, uploadProgress)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-2">
                    <UploadCloud className="w-5 h-5 text-academic-navy" />
                  </div>
                  <p className="text-xs font-semibold text-slate-700">
                    Click to browse or drag and drop image here
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Supports JPEG, PNG, WebP (Max {maxSizeMB} MB)
                  </p>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-rose-600 flex items-center gap-1 mt-1 font-medium">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          {errorMsg}
        </p>
      )}
      {successMsg && !errorMsg && (
        <p className="text-xs text-emerald-600 flex items-center gap-1 mt-1 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
          {successMsg}
        </p>
      )}
      {helperText && !errorMsg && !successMsg && (
        <p className="text-xs text-slate-400 mt-0.5">{helperText}</p>
      )}
    </div>
  );
};
