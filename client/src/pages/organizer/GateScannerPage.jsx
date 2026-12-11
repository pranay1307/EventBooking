import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Html5QrcodeScanner, Html5Qrcode } from 'html5-qrcode';
import {
  QrCode,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Camera,
  UserCheck,
  Upload
} from 'lucide-react';
import api from '../../services/api.js';
import { Button } from '../../components/common/Button.jsx';
import { Badge } from '../../components/common/Badge.jsx';

export const GateScannerPage = () => {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [scanResult, setScanResult] = useState(null); // { status: 'VALID'|'DUPLICATE'|'INVALID', message: '', attendee: {} }
  const [scanning, setScanning] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [manualRoll, setManualRoll] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [fileDecoding, setFileDecoding] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const { data } = await api.get(`/events/${id}`);
        setEvent(data.data);
      } catch (err) {
        console.error('Failed to load event:', err);
      }
    };

    fetchEvent();
  }, [id]);

  useEffect(() => {
    let html5QrcodeScanner = null;

    if (scanning) {
      setScannerError('');
      try {
        html5QrcodeScanner = new Html5QrcodeScanner(
          'qr-reader',
          { fps: 10, qrbox: { width: 250, height: 250 } },
          false
        );

        html5QrcodeScanner.render(
          async (decodedText) => {
            try {
              const parsedPayload = JSON.parse(decodedText);
              await handleVerification(parsedPayload);
            } catch (err) {
              setScanResult({
                status: 'INVALID',
                message: 'Unrecognized QR code format. Not an EventNest campus ticket.'
              });
            }
          },
          (errorMessage) => {
            // Minor scanning frame errors (ignored)
          }
        );
      } catch (err) {
        setScannerError('Camera access failed. Please ensure camera permissions are granted or use manual check-in.');
      }
    }

    return () => {
      if (html5QrcodeScanner) {
        html5QrcodeScanner.clear().catch(console.error);
      }
    };
  }, [scanning]);

  const handleVerification = async (payload) => {
    try {
      const { data } = await api.post(`/registrations/events/${id}/scan-qr`, {
        qrPayload: payload
      });
      setScanResult({
        status: data.status || 'VALID',
        message: data.message,
        attendee: data.attendee
      });
    } catch (err) {
      const res = err.response?.data;
      setScanResult({
        status: res?.status || 'INVALID',
        message: res?.message || 'Verification rejected.',
        attendee: res?.attendee
      });
    }
  };

  const handleQrFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileDecoding(true);
    setScannerError('');
    setScanResult(null);

    const html5Qr = new Html5Qrcode('qr-file-decoder');
    try {
      const decodedText = await html5Qr.scanFile(file, false);
      try {
        const parsedPayload = JSON.parse(decodedText);
        await handleVerification(parsedPayload);
      } catch {
        setScanResult({
          status: 'INVALID',
          message: 'QR code decoded, but it is not a valid EventNest JSON pass.'
        });
      }
    } catch {
      setScanResult({
        status: 'INVALID',
        message: 'Unable to detect a readable QR code in this image. Please upload a clear, uncropped PNG/JPEG ticket pass.'
      });
    } finally {
      try {
        html5Qr.clear();
      } catch {
        // Ignore cleanup errors
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setFileDecoding(false);
    }
  };

  const handleManualCheckIn = async (e) => {
    e.preventDefault();
    if (!manualRoll) return;

    setManualSubmitting(true);
    setScanResult(null);

    try {
      const { data } = await api.post(`/registrations/events/${id}/manual-checkin`, {
        universityRollNo: manualRoll
      });
      setScanResult({
        status: data.status || 'VALID',
        message: data.message,
        attendee: data.attendee
      });
      setManualRoll('');
    } catch (err) {
      const res = err.response?.data;
      setScanResult({
        status: res?.status || 'INVALID',
        message: res?.message || 'Manual check-in failed.',
        attendee: res?.attendee
      });
    } finally {
      setManualSubmitting(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <Link
          to="/organizer/events"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-academic-blue mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Events</span>
        </Link>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          Live Gate Attendance Scanner
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Event: <strong className="text-slate-800">{event?.title}</strong> • Venue: {event?.venueRef?.name}
        </p>
      </div>

      {/* Main Scanner Card & Feedback */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Left: Viewfinder & Camera */}
        <div className="md:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Camera className="w-4 h-4 text-academic-blue" />
              <span>Camera &amp; Image Scanner</span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleQrFileUpload}
                className="hidden"
                id="qr-image-upload-input"
              />
              <button
                type="button"
                disabled={fileDecoding}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{fileDecoding ? 'Decoding...' : 'Upload QR Image'}</span>
              </button>

              <button
                type="button"
                onClick={() => setScanning(!scanning)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  scanning
                    ? 'bg-red-50 text-academic-error border border-red-200 hover:bg-red-100'
                    : 'bg-academic-navy text-white hover:bg-slate-800'
                }`}
              >
                {scanning ? 'Stop Camera' : 'Start Camera Scanner'}
              </button>
            </div>
          </div>

          <div id="qr-file-decoder" className="hidden" />

          {scannerError && (
            <div className="p-3 bg-red-50 text-academic-error text-xs rounded-lg border border-red-200">
              {scannerError}
            </div>
          )}

          {scanning ? (
            <div id="qr-reader" className="overflow-hidden rounded-xl border border-slate-200" />
          ) : (
            <div className="py-16 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl">
              <QrCode className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">Camera scanner is currently paused.</p>
              <p className="text-[11px] text-slate-500 mt-1">Click "Start Camera Scanner" to begin scanning passes.</p>
            </div>
          )}
        </div>

        {/* Right: Scan Feedback Card & Manual Fallback */}
        <div className="md:col-span-5 space-y-6">
          {/* Real-time Verification Feedback Result */}
          {scanResult && (
            <div
              className={`p-5 rounded-2xl border shadow-sm space-y-3 ${
                scanResult.status === 'VALID'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : scanResult.status === 'DUPLICATE'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-red-50 border-red-200 text-red-950'
              }`}
            >
              <div className="flex items-center space-x-2 font-bold text-sm">
                {scanResult.status === 'VALID' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                {scanResult.status === 'DUPLICATE' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
                {scanResult.status === 'INVALID' && <XCircle className="w-5 h-5 text-academic-error" />}
                <span>
                  {scanResult.status === 'VALID' && 'Valid Ticket — Admission Granted'}
                  {scanResult.status === 'DUPLICATE' && 'Duplicate Entry Flagged'}
                  {scanResult.status === 'INVALID' && 'Entry Prohibited'}
                </span>
              </div>

              <p className="text-xs leading-relaxed">{scanResult.message}</p>

              {scanResult.attendee && (
                <div className="bg-white/80 p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                  <div><strong>Student Name:</strong> {scanResult.attendee.fullName}</div>
                  <div><strong>University Roll:</strong> {scanResult.attendee.universityRollNo || 'N/A'}</div>
                  <div><strong>Department:</strong> {scanResult.attendee.department} (Year {scanResult.attendee.year || 1})</div>
                </div>
              )}
            </div>
          )}

          {/* Manual Fallback by University Roll No */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center space-x-1.5">
              <UserCheck className="w-4 h-4 text-academic-blue" />
              <span>Manual Check-in Fallback</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Use if mobile camera scanning is unavailable or student's phone battery expired.
            </p>

            <form onSubmit={handleManualCheckIn} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Enter University Roll No (e.g. 210029...)"
                value={manualRoll}
                onChange={(e) => setManualRoll(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue font-mono uppercase"
              />

              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={manualSubmitting}
                className="w-full"
              >
                Verify & Check In
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
