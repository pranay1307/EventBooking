import React, { useState, useEffect } from 'react';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import { Ticket, Printer, Download } from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const MyTicketsPage = () => {
  const [passes, setPasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  const fetchPasses = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/registrations/my-passes');
      setPasses(data.data || []);
    } catch (err) {
      console.error('Failed to load tickets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPasses();
  }, []);

  const handleCancelPass = async (eventId) => {
    if (!window.confirm('Are you sure you want to cancel your registration? Your seat will be made available to other students.')) {
      return;
    }

    setCancellingId(eventId);
    try {
      await api.delete(`/registrations/events/${eventId}`);
      await fetchPasses();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel registration.');
    } finally {
      setCancellingId(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadQrPng = (passId, ticketNumber) => {
    const canvas = document.getElementById(`qr-export-${passId}`);
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `${ticketNumber || 'eventnest-pass'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            My Digital Entry Passes
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Present these scannable QR ticket passes at the venue gate for admission.
          </p>
        </div>

        {passes.length > 0 && (
          <Button variant="outline" size="sm" icon={Printer} onClick={handlePrint} className="print:hidden">
            Print All Passes
          </Button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="h-64 bg-slate-100 animate-pulse rounded-2xl" />
          <div className="h-64 bg-slate-100 animate-pulse rounded-2xl" />
        </div>
      ) : passes.length > 0 ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 print:block print:space-y-6">
          {passes.map((pass) => {
            const effStatus = pass.effectiveStatus || pass.status;
            const isRegistered = effStatus === 'REGISTERED';
            const isAttended = effStatus === 'ATTENDED';
            const isCancelled = effStatus === 'CANCELLED';
            const isExpired = effStatus === 'EXPIRED' || Boolean(pass.isExpired);

            return (
              <div
                key={pass._id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between print:border-slate-800 print:shadow-none print:break-inside-avoid"
              >
                {/* Top Ticket Header */}
                <div className="p-5 bg-academic-navy text-white flex justify-between items-start">
                  <div className="min-w-0 pr-3">
                    <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider block">
                      {pass.eventId?.category || 'Campus Event'}
                    </span>
                    <h2 className="text-base font-bold text-white tracking-tight line-clamp-2">
                      {pass.eventId?.title}
                    </h2>
                  </div>
                  <div className="flex-shrink-0">
                    {isAttended ? (
                      <Badge variant="success">Attended</Badge>
                    ) : isCancelled ? (
                      <Badge variant="danger">Cancelled</Badge>
                    ) : isExpired ? (
                      <Badge variant="default">Expired</Badge>
                    ) : (
                      <Badge variant="warning">Valid Pass</Badge>
                    )}
                  </div>
                </div>

                {/* Ticket Body: Responsive QR Code and Metadata (EN-013) */}
                <div className="p-5 flex flex-col sm:flex-row items-center sm:items-start gap-5">
                  {/* QR Code Container with guaranteed quiet zone and aspect ratio */}
                  <div className="flex-shrink-0 flex flex-col items-center justify-center p-3 bg-slate-50 rounded-xl border border-slate-200">
                    {pass.qrPayload && !isCancelled && !isExpired ? (
                      <>
                        <div className="bg-white p-2 rounded-lg border border-slate-100 shadow-2xs">
                          <QRCodeSVG
                            value={JSON.stringify(pass.qrPayload)}
                            size={148}
                            level="M"
                            bgColor="#FFFFFF"
                            fgColor="#000000"
                            includeMargin={true}
                          />
                        </div>
                        <div className="hidden">
                          <QRCodeCanvas
                            id={`qr-export-${pass._id}`}
                            value={JSON.stringify(pass.qrPayload)}
                            size={512}
                            level="M"
                            bgColor="#FFFFFF"
                            fgColor="#000000"
                            includeMargin={true}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="w-[148px] h-[148px] flex items-center justify-center text-slate-400 text-xs text-center font-semibold bg-slate-100 rounded-lg px-2">
                        {isExpired ? 'Pass Expired (Event Ended)' : 'Pass Invalidated'}
                      </div>
                    )}
                    <span className="text-[11px] font-mono font-bold text-slate-700 mt-2 block break-all text-center tracking-wide">
                      {pass.ticketNumber}
                    </span>
                    {pass.qrPayload && !isCancelled && !isExpired && (
                      <button
                        type="button"
                        onClick={() => handleDownloadQrPng(pass._id, pass.ticketNumber)}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-academic-blue hover:underline print:hidden"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download QR PNG</span>
                      </button>
                    )}
                  </div>

                  {/* Metadata Info */}
                  <div className="flex-1 min-w-0 space-y-2.5 text-xs text-slate-600 w-full">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Venue</span>
                      <span className="font-semibold text-slate-800 block truncate">
                        {pass.eventId?.venueRef?.name || 'Campus Venue'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Event Timing</span>
                      <span className="font-semibold text-slate-800 block">
                        {new Date(pass.eventId?.startDate).toLocaleDateString('en-IN', {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric'
                        })} at {new Date(pass.eventId?.startDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Attendee ID / Roll No</span>
                      <span className="font-semibold text-slate-800 font-mono block">
                        {pass.qrPayload?.studentRoll || 'Student Pass'}
                      </span>
                    </div>

                    {isAttended && pass.checkedInAt && (
                      <div className="text-[11px] text-emerald-800 bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                        Verified check-in at {new Date(pass.checkedInAt).toLocaleTimeString()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-between items-center text-xs print:hidden">
                  <span className="text-[11px] text-slate-500">
                    Booked on {new Date(pass.registeredAt).toLocaleDateString('en-IN')}
                  </span>

                  {isRegistered && (
                    <button
                      disabled={cancellingId === pass.eventId?._id}
                      onClick={() => handleCancelPass(pass.eventId?._id)}
                      className="text-academic-error hover:underline font-semibold text-[11px] disabled:opacity-50"
                    >
                      {cancellingId === pass.eventId?._id ? 'Cancelling...' : 'Cancel Registration'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={Ticket}
          title="No passes found"
          description="You haven't registered for any events yet. Explore upcoming campus events to get digital passes."
        />
      )}
    </div>
  );
};
