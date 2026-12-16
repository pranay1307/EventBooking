import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Calendar,
  Building,
  User,
  Clock,
  ChevronLeft,
  ChevronRight,
  Eye
} from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Modal } from '../../components/common/Modal.jsx';

export const ProposalReviewPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const rawStatus = searchParams.get('status') || 'PENDING_APPROVAL';
  const statusFilter = ['PENDING_APPROVAL', 'AMENDMENTS', 'APPROVED', 'REJECTED', 'ALL'].includes(rawStatus)
    ? rawStatus
    : 'PENDING_APPROVAL';
  const setStatusFilter = (nextStatus) => {
    const next = new URLSearchParams(searchParams);
    if (!nextStatus || nextStatus === 'PENDING_APPROVAL') next.delete('status');
    else next.set('status', nextStatus);
    setSearchParams(next, { replace: true });
  };
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });

  // Modal states
  const [selectedProposal, setSelectedProposal] = useState(null);
  const [inspectingProposal, setInspectingProposal] = useState(null);
  const [actionType, setActionType] = useState(null); // 'APPROVED' or 'REJECTED'
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [feedbackMessage, setFeedbackMessage] = useState(null);

  const fetchProposals = async (page = 1, status = statusFilter) => {
    setLoading(true);
    setActionError(null);
    try {
      if (status === 'AMENDMENTS') {
        const { data } = await api.get('/admin/amendments');
        setProposals(data.data || []);
        setPagination({ currentPage: 1, totalPages: 1, totalItems: (data.data || []).length });
      } else {
        const { data } = await api.get(`/admin/proposals?status=${status}&page=${page}&limit=10`);
        setProposals(data.data);
        setPagination(data.pagination);
      }
    } catch (err) {
      console.error('Failed to fetch proposals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProposals(1, statusFilter);
  }, [statusFilter]);

  const handleOpenActionModal = (proposal, action) => {
    setSelectedProposal(proposal);
    setActionType(action);
    setRemarks(action === 'APPROVED' ? 'Approved by College Administration.' : '');
    setActionError(null);
  };

  const handleCloseModal = () => {
    setSelectedProposal(null);
    setActionType(null);
    setRemarks('');
    setActionError(null);
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (actionType === 'REJECTED' && !remarks.trim()) {
      setActionError('Mandatory remarks are required when rejecting an event proposal.');
      return;
    }

    setSubmitting(true);
    setActionError(null);

    try {
      if (statusFilter === 'AMENDMENTS') {
        await api.patch(`/admin/events/${selectedProposal._id}/amendment`, {
          decision: actionType === 'APPROVED' ? 'APPROVE' : 'REJECT',
          remarks: remarks.trim()
        });
      } else {
        await api.patch(`/admin/proposals/${selectedProposal._id}/review`, {
          action: actionType,
          remarks: remarks.trim()
        });
      }

      setFeedbackMessage({
        type: 'success',
        text: `${statusFilter === 'AMENDMENTS' ? 'Amendment for' : 'Proposal'} "${selectedProposal.title}" has been successfully ${actionType.toLowerCase()}.`
      });

      handleCloseModal();
      fetchProposals(pagination.currentPage, statusFilter);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Administrative review failed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-academic-navy flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-academic-blue" />
          Event Proposal Governance Desk
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Review, approve, or reject student club and faculty event proposals. Concurrency-safe venue scheduling enforced.
        </p>
      </div>

      {feedbackMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-academic-success rounded-lg flex items-center justify-between text-sm">
          <span>{feedbackMessage.text}</span>
          <button onClick={() => setFeedbackMessage(null)} className="text-xs font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 gap-2">
        {[
          { label: 'Pending Approval', value: 'PENDING_APPROVAL' },
          { label: 'Pending Amendments', value: 'AMENDMENTS' },
          { label: 'Approved', value: 'APPROVED' },
          { label: 'Rejected', value: 'REJECTED' },
          { label: 'All Proposals', value: 'ALL' }
        ].map((tab) => (
          <button
            key={tab.value}
            onClick={() => setStatusFilter(tab.value)}
            className={`pb-3 px-3 text-sm font-semibold border-b-2 transition-colors ${
              statusFilter === tab.value
                ? 'border-academic-blue text-academic-blue'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Proposals List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : proposals.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-xl border border-slate-200">
          <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Proposals Found</h3>
          <p className="text-xs text-slate-500 mt-1">
            There are currently no proposals matching the "{statusFilter.replace('_', ' ')}" criteria.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {proposals.map((proposal) => (
            <div
              key={proposal._id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-slate-300 transition-colors"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-2 flex-grow">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{proposal.title}</h3>
                    <Badge variant={proposal.status === 'APPROVED' ? 'success' : proposal.status === 'REJECTED' ? 'danger' : 'warning'}>
                      {proposal.status.replace('_', ' ')}
                    </Badge>
                    <Badge variant="navy">{proposal.category}</Badge>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">{proposal.description}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <User className="w-4 h-4 text-slate-400" />
                      <span>Organizer: <strong className="text-slate-800">{proposal.organizerRef?.fullName}</strong> ({proposal.organizerRef?.department})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Building className="w-4 h-4 text-slate-400" />
                      <span>Venue: <strong className="text-slate-800">{proposal.venueRef?.name}</strong> ({proposal.venueRef?.block})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-slate-400" />
                      <span>
                        {new Date(proposal.startDate).toLocaleDateString()} {new Date(proposal.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {new Date(proposal.endDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>

                  {/* Conflict Alert Banner */}
                  {proposal.hasConflict && (
                    <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-800">
                      <AlertTriangle className="w-4 h-4 text-academic-error flex-shrink-0 mt-0.5" />
                      <div>
                        <strong className="font-bold">Schedule Overlap Detected:</strong> Another active event is scheduled in {proposal.venueRef?.name} during this requested time slot. Please choose another time or venue before approving.
                      </div>
                    </div>
                  )}

                  {proposal.rejectionRemarks && (
                    <div className="mt-2 p-2 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                      <strong className="text-slate-700">Rejection Remarks:</strong> {proposal.rejectionRemarks}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap sm:flex-col gap-2 flex-shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    icon={Eye}
                    onClick={() => setInspectingProposal(proposal)}
                  >
                    Inspect Details
                  </Button>
                  {(proposal.status === 'PENDING_APPROVAL' || statusFilter === 'AMENDMENTS') && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={CheckCircle}
                        onClick={() => handleOpenActionModal(proposal, 'APPROVED')}
                      >
                        {statusFilter === 'AMENDMENTS' ? 'Approve Amendment' : 'Approve'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        icon={XCircle}
                        onClick={() => handleOpenActionModal(proposal, 'REJECTED')}
                      >
                        {statusFilter === 'AMENDMENTS' ? 'Reject Amendment' : 'Reject'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-slate-200">
          <span className="text-xs text-slate-500">
            Showing Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalItems} total proposals)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={pagination.currentPage <= 1}
              onClick={() => fetchProposals(pagination.currentPage - 1)}
              icon={ChevronLeft}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pagination.currentPage >= pagination.totalPages}
              onClick={() => fetchProposals(pagination.currentPage + 1)}
              icon={ChevronRight}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Review Confirmation Modal */}
      <Modal
        isOpen={!!selectedProposal}
        onClose={handleCloseModal}
        title={actionType === 'APPROVED' ? 'Approve Event Proposal' : 'Reject Event Proposal'}
      >
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          {actionError && (
            <div className="p-3 bg-red-50 border border-red-200 text-academic-error text-xs rounded-lg">
              {actionError}
            </div>
          )}

          <div className="text-sm text-slate-700">
            You are about to{' '}
            <strong className={actionType === 'APPROVED' ? 'text-academic-success' : 'text-academic-error'}>
              {actionType === 'APPROVED' ? 'approve' : 'reject'}
            </strong>{' '}
            this event proposal:
            <div className="font-semibold text-slate-900 mt-1 p-2 bg-slate-50 rounded border border-slate-100">
              "{selectedProposal?.title}"
            </div>
          </div>

          {actionType === 'APPROVED' && selectedProposal?.hasConflict && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-academic-warning flex-shrink-0" />
              <span>This venue is already booked during the selected time. Please choose another time or venue.</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Administrative Remarks {actionType === 'REJECTED' && <span className="text-academic-error">* (Mandatory)</span>}
            </label>
            <textarea
              rows={3}
              required={actionType === 'REJECTED'}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={actionType === 'REJECTED' ? 'Explain reasons for proposal rejection and required adjustments...' : 'Optional approval notes...'}
              className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" size="sm" onClick={handleCloseModal} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              variant={actionType === 'APPROVED' ? 'secondary' : 'danger'}
              loading={submitting}
            >
              Confirm {actionType === 'APPROVED' ? 'Approval' : 'Rejection'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Full Proposal Inspection Modal (QA-027, QA-033) */}
      <Modal
        isOpen={Boolean(inspectingProposal)}
        onClose={() => setInspectingProposal(null)}
        title={inspectingProposal?.title || 'Proposal Inspection'}
        size="lg"
      >
        {inspectingProposal && (
          <div className="space-y-4 text-xs text-slate-700">
            {(inspectingProposal.posterUrl || inspectingProposal.bannerUrl || inspectingProposal.logoUrl) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-center gap-4">
                {(inspectingProposal.posterUrl || inspectingProposal.bannerUrl) && (
                  <img
                    src={inspectingProposal.posterUrl || inspectingProposal.bannerUrl}
                    alt={inspectingProposal.title}
                    className="max-h-60 w-auto object-contain rounded-lg"
                  />
                )}
                {inspectingProposal.logoUrl && (
                  <img
                    src={inspectingProposal.logoUrl}
                    alt={`${inspectingProposal.title} logo`}
                    className="w-20 h-20 object-contain rounded-xl border border-slate-200 bg-white p-1"
                  />
                )}
              </div>
            )}

            {inspectingProposal.hasConflict && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-800">
                <AlertTriangle className="w-4 h-4 text-academic-error flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Schedule Overlap Detected:</strong> Another active event is scheduled in{' '}
                  {inspectingProposal.venueRef?.name}.
                </span>
              </div>
            )}

            {inspectingProposal.clubRef && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-indigo-50/60 border border-indigo-200">
                {inspectingProposal.clubRef.logoUrl && (
                  <img
                    src={inspectingProposal.clubRef.logoUrl}
                    alt={inspectingProposal.clubRef.name}
                    className="w-9 h-9 rounded-lg object-cover border border-indigo-200 bg-white flex-shrink-0"
                  />
                )}
                <div>
                  <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                    Organizing {inspectingProposal.clubRef.organizationType?.replace('_', ' ') || 'Organization'}
                  </span>
                  <span className="font-bold text-slate-900">{inspectingProposal.clubRef.name}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-400 font-semibold block">Organizer &amp; Department</span>
                <span className="font-bold text-slate-900">
                  {inspectingProposal.organizerRef?.fullName} ({inspectingProposal.organizerRef?.department || inspectingProposal.department})
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block">Venue &amp; Event Capacity</span>
                <span className="font-bold text-slate-900">
                  {inspectingProposal.venueRef?.name} · {inspectingProposal.maxCapacity} / {inspectingProposal.venueRef?.capacity || '?'} seats
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block">Event Schedule (IST)</span>
                <span className="font-bold text-slate-900">
                  {new Date(inspectingProposal.startDate).toLocaleString('en-IN')} – {new Date(inspectingProposal.endDate).toLocaleString('en-IN')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block">Registration Cutoff</span>
                <span className="font-bold text-slate-900">
                  {new Date(inspectingProposal.registrationDeadline).toLocaleString('en-IN')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-semibold block">Eligibility</span>
                <span className="font-bold text-slate-900">{inspectingProposal.eligibility || 'Open to all students'}</span>
                {(inspectingProposal.eligibilityCriteria?.allowedCourses?.length > 0 ||
                  inspectingProposal.eligibilityCriteria?.allowedDepartments?.length > 0 ||
                  inspectingProposal.eligibilityCriteria?.allowedYears?.length > 0) && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {inspectingProposal.eligibilityCriteria.allowedCourses?.map((c) => (
                      <span key={c} className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-semibold">
                        Program: {c}
                      </span>
                    ))}
                    {inspectingProposal.eligibilityCriteria.allowedDepartments?.map((d) => (
                      <span key={d} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                        Department: {d}
                      </span>
                    ))}
                    {inspectingProposal.eligibilityCriteria.allowedYears?.map((y) => (
                      <span key={y} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                        Year: {y}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {inspectingProposal.facultyCoordinatorName && (
                <div>
                  <span className="text-slate-400 font-semibold block">Faculty Coordinator</span>
                  <span className="font-bold text-slate-900">
                    {inspectingProposal.facultyCoordinatorName} {inspectingProposal.facultyCoordinatorPhone ? `(${inspectingProposal.facultyCoordinatorPhone})` : ''}
                  </span>
                </div>
              )}
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-1">Full Event Description</h4>
              <p className="whitespace-pre-wrap leading-relaxed text-slate-600 bg-white p-3 rounded-lg border border-slate-200">
                {inspectingProposal.description}
              </p>
            </div>

            {Array.isArray(inspectingProposal.gallery) && inspectingProposal.gallery.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-900 mb-1.5">Event Gallery ({inspectingProposal.gallery.length})</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {inspectingProposal.gallery.map((img, idx) => (
                    <img
                      key={img.publicId || idx}
                      src={img.url}
                      alt={`Gallery ${idx + 1}`}
                      className="h-20 w-full object-cover rounded-lg border border-slate-200"
                    />
                  ))}
                </div>
              </div>
            )}

            {inspectingProposal.pendingAmendment?.status === 'PENDING' && inspectingProposal.pendingAmendment?.data && (() => {
              const FIELD_LABELS = {
                title: 'Event Title',
                description: 'Description',
                category: 'Category',
                startDate: 'Start Date & Time (IST)',
                endDate: 'End Date & Time (IST)',
                registrationDeadline: 'Registration Cutoff (IST)',
                venueRef: 'Venue',
                maxCapacity: 'Maximum Capacity',
                eligibility: 'Eligibility Summary',
                eligibilityCriteria: 'Structured Academic Eligibility',
                tags: 'Tags',
                facultyCoordinatorName: 'Faculty Coordinator',
                facultyCoordinatorPhone: 'Faculty Phone'
              };
              const formatIST = (val) => {
                const d = new Date(val);
                if (Number.isNaN(d.getTime())) return String(val ?? '—');
                return `${d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST`;
              };
              const formatCriteria = (c) => {
                if (!c || typeof c !== 'object') return 'Open to all';
                const parts = [];
                if (c.allowedCourses?.length) parts.push(`Programs: ${c.allowedCourses.join(', ')}`);
                if (c.allowedDepartments?.length) parts.push(`Departments: ${c.allowedDepartments.join(', ')}`);
                if (c.allowedYears?.length) parts.push(`Years: ${c.allowedYears.join(', ')}`);
                return parts.length ? parts.join(' | ') : 'Open to all';
              };
              const normalizeField = (field, val, isProposed = false) => {
                if (field === 'venueRef') {
                  if (isProposed) return inspectingProposal.pendingAmendment?.proposedVenueName || String(val?._id || val || '—');
                  return val?.name ? `${val.name}${val.block ? ` (${val.block})` : ''}` : String(val?._id || val || '—');
                }
                if (['startDate', 'endDate', 'registrationDeadline'].includes(field)) return formatIST(val);
                if (field === 'eligibilityCriteria') return formatCriteria(val);
                if (Array.isArray(val)) return val.join(', ') || '—';
                return String(val ?? '—');
              };
              const changedEntries = Object.entries(inspectingProposal.pendingAmendment.data).filter(([field, val]) => {
                if (field === 'venueRef') {
                  const origId = String(inspectingProposal.venueRef?._id || inspectingProposal.venueRef || '');
                  const propId = String(val?._id || val || '');
                  return origId !== propId;
                }
                if (['startDate', 'endDate', 'registrationDeadline'].includes(field)) {
                  return new Date(inspectingProposal[field]).getTime() !== new Date(val).getTime();
                }
                if (field === 'eligibilityCriteria') {
                  return formatCriteria(inspectingProposal[field]) !== formatCriteria(val);
                }
                return String(inspectingProposal[field] ?? '') !== String(val ?? '');
              });

              return (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <div>
                    <h4 className="font-bold text-amber-900">Proposed Amendment (Original vs. Proposed)</h4>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      The original approved event remains published until you approve this amendment.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    {changedEntries.length === 0 ? (
                      <p className="text-xs text-slate-600 italic">No material field differences detected.</p>
                    ) : (
                      changedEntries.map(([field, val]) => (
                        <div key={field} className="text-[11px] bg-white/90 p-2.5 rounded-lg border border-amber-200/80 space-y-1">
                          <span className="font-bold text-slate-800 block">{FIELD_LABELS[field] || field}</span>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                            <span className="text-slate-500 line-through">
                              {normalizeField(field, inspectingProposal[field], false)}
                            </span>
                            <span className="text-emerald-800 font-semibold">
                              &rarr; {normalizeField(field, val, true)}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setInspectingProposal(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
