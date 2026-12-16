import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import api from '../../services/api.js';
import { useCampusConfig } from '../../context/ConfigContext.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ImageUpload } from '../../components/common/ImageUpload.jsx';
import { GalleryUpload } from '../../components/common/GalleryUpload.jsx';
import { EligibilityCriteriaEditor } from '../../components/events/EligibilityCriteriaEditor.jsx';

const toLocalDatetimeInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
};

export const EditEventPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { campusConfig } = useCampusConfig();

  const [venues, setVenues] = useState([]);
  const [eventStatus, setEventStatus] = useState('');
  const [rejectionRemarks, setRejectionRemarks] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [venueConflict, setVenueConflict] = useState(null);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: '',
    department: '',
    venueId: '',
    bannerUrl: '',
    posterUrl: '',
    posterPublicId: '',
    logoUrl: '',
    logoPublicId: '',
    gallery: [],
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    maxCapacity: '',
    tags: '',
    eligibility: '',
    eligibilityCriteria: {
      allowedCourses: [],
      allowedDepartments: [],
      allowedYears: []
    },
    facultyCoordinatorName: '',
    facultyCoordinatorPhone: ''
  });

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [evtRes, venuesRes] = await Promise.all([api.get(`/events/${id}`), api.get('/venues')]);
        const evt = evtRes.data.data;
        setEventStatus(evt.status);
        setRejectionRemarks(evt.rejectionRemarks || '');
        setVenues((venuesRes.data.data || []).filter((v) => v.isAvailable !== false));

        setFormData({
          title: evt.title || '',
          description: evt.description || '',
          category: evt.category || '',
          department: evt.department || '',
          venueId: evt.venueRef?._id || evt.venueRef || '',
          bannerUrl: evt.posterUrl || evt.bannerUrl || '',
          posterUrl: evt.posterUrl || evt.bannerUrl || '',
          posterPublicId: evt.posterPublicId || '',
          logoUrl: evt.logoUrl || '',
          logoPublicId: evt.logoPublicId || '',
          gallery: Array.isArray(evt.gallery) ? evt.gallery : [],
          startDate: toLocalDatetimeInput(evt.startDate),
          endDate: toLocalDatetimeInput(evt.endDate),
          registrationDeadline: toLocalDatetimeInput(evt.registrationDeadline),
          maxCapacity: evt.maxCapacity || '',
          tags: Array.isArray(evt.tags) ? evt.tags.join(', ') : '',
          eligibility: evt.eligibility || '',
          eligibilityCriteria: {
            allowedCourses: Array.isArray(evt.eligibilityCriteria?.allowedCourses) ? evt.eligibilityCriteria.allowedCourses : [],
            allowedDepartments: Array.isArray(evt.eligibilityCriteria?.allowedDepartments) ? evt.eligibilityCriteria.allowedDepartments : [],
            allowedYears: Array.isArray(evt.eligibilityCriteria?.allowedYears) ? evt.eligibilityCriteria.allowedYears : []
          },
          facultyCoordinatorName: evt.facultyCoordinatorName || '',
          facultyCoordinatorPhone: evt.facultyCoordinatorPhone || ''
        });
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load proposal details.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id]);

  useEffect(() => {
    const checkConflict = async () => {
      if (!formData.venueId || !formData.startDate || !formData.endDate) {
        setVenueConflict(null);
        return;
      }
      if (new Date(formData.endDate) <= new Date(formData.startDate)) return;

      try {
        const { data } = await api.get(
          `/venues/${formData.venueId}/availability?startDate=${formData.startDate}&endDate=${formData.endDate}&excludeEventId=${id}`
        );
        setVenueConflict(data.data?.isAvailable ? null : data.data?.conflictingEvent);
      } catch {
        // Non-blocking
      }
    };

    const timer = setTimeout(checkConflict, 350);
    return () => clearTimeout(timer);
  }, [formData.venueId, formData.startDate, formData.endDate, id]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const selectedVenue = venues.find((v) => v._id === formData.venueId);

  const handleSave = async (submitAfterSave = false) => {
    setError('');
    if (selectedVenue && formData.maxCapacity && Number(formData.maxCapacity) > selectedVenue.capacity) {
      setError(`Max capacity (${formData.maxCapacity}) cannot exceed ${selectedVenue.name} capacity (${selectedVenue.capacity}).`);
      return;
    }

    setSubmitting(true);
    try {
      const canEditCore = ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(eventStatus);

      if (!canEditCore) {
        // Post-approval: update media & gallery safely via dedicated media endpoint
        await api.patch(`/events/${id}/media`, {
          bannerUrl: (formData.posterUrl || formData.bannerUrl).trim(),
          posterUrl: (formData.posterUrl || formData.bannerUrl).trim(),
          posterPublicId: formData.posterPublicId || '',
          logoUrl: formData.logoUrl.trim(),
          logoPublicId: formData.logoPublicId || '',
          gallery: formData.gallery || []
        });
        navigate('/organizer/events');
        return;
      }

      const payload = {
        ...formData,
        title: formData.title.trim(),
        description: formData.description.trim(),
        bannerUrl: (formData.posterUrl || formData.bannerUrl).trim(),
        posterUrl: (formData.posterUrl || formData.bannerUrl).trim(),
        posterPublicId: formData.posterPublicId || '',
        logoUrl: formData.logoUrl.trim(),
        logoPublicId: formData.logoPublicId || '',
        gallery: formData.gallery || [],
        maxCapacity: Number(formData.maxCapacity),
        tags: formData.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      };

      if (eventStatus === 'REJECTED') {
        await api.put(`/events/${id}/resubmit`, payload);
      } else {
        await api.put(`/events/${id}`, payload);
        if (submitAfterSave && eventStatus === 'DRAFT') {
          await api.patch(`/events/${id}/submit`);
        }
      }

      navigate('/organizer/events');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update event proposal.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <div className="h-64 bg-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  const isEditable = ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(eventStatus);
  const categoryOptions = campusConfig.eventCategories || ['Technical', 'Hackathon', 'Cultural', 'Sports', 'Workshop', 'Seminar'];
  const departmentOptions = (campusConfig.departments || []).filter((d) => d !== 'Administration');

  return (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <Link
          to="/organizer/events"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-academic-blue mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Manage Events</span>
        </Link>

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              {eventStatus === 'REJECTED' ? 'Revise & Resubmit Proposal' : 'Edit Event Proposal'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Update proposal parameters or submit drafts for administrative approval.
            </p>
          </div>
          <Badge variant={eventStatus === 'REJECTED' ? 'danger' : eventStatus === 'DRAFT' ? 'default' : 'warning'}>
            {eventStatus}
          </Badge>
        </div>
      </div>

      {eventStatus === 'REJECTED' && rejectionRemarks && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
          <strong className="block mb-1">Administrative Rejection Feedback:</strong>
          <span>{rejectionRemarks}</span>
        </div>
      )}

      {!isEditable && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Events in <strong>{eventStatus}</strong> status cannot be modified directly.
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-academic-error text-xs flex items-start space-x-2.5">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {venueConflict && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-academic-warning text-xs flex items-start space-x-2.5">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <strong>Venue Collision Detected:</strong> Overlaps with &ldquo;{venueConflict.title}&rdquo; (
            {new Date(venueConflict.startDate).toLocaleTimeString()} -{' '}
            {new Date(venueConflict.endDate).toLocaleTimeString()}).
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave(false);
        }}
        className="space-y-5 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm text-xs"
      >
        <div>
          <label className="block text-slate-700 font-semibold mb-1">Event Title *</label>
          <input
            type="text"
            name="title"
            required
            disabled={!isEditable}
            value={formData.title}
            onChange={handleChange}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Category *</label>
            <select
              name="category"
              required
              disabled={!isEditable}
              value={formData.category}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
            >
              <option value="">Select Category</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Department *</label>
            <select
              name="department"
              required
              disabled={!isEditable}
              value={formData.department}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
            >
              <option value="">Select Department</option>
              {departmentOptions.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-slate-700 font-semibold mb-1">Description *</label>
          <textarea
            name="description"
            required
            minLength={30}
            disabled={!isEditable}
            rows={4}
            value={formData.description}
            onChange={handleChange}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ImageUpload
            label="Poster Image (Optional)"
            value={formData.posterUrl || formData.bannerUrl}
            publicId={formData.posterPublicId}
            disabled={eventStatus === 'CANCELLED'}
            uploadContext={{ eventId: id }}
            onChange={(url, publicId) =>
              setFormData((prev) => ({
                ...prev,
                bannerUrl: url,
                posterUrl: url,
                posterPublicId: publicId || ''
              }))
            }
            type="poster"
            maxSizeMB={5}
            helperText="Upload event poster to Cloudinary or specify external image URL."
          />

          <ImageUpload
            label="Event Logo (Optional)"
            value={formData.logoUrl}
            publicId={formData.logoPublicId}
            disabled={eventStatus === 'CANCELLED'}
            uploadContext={{ eventId: id }}
            onChange={(url, publicId) =>
              setFormData((prev) => ({
                ...prev,
                logoUrl: url,
                logoPublicId: publicId || ''
              }))
            }
            type="event-logo"
            maxSizeMB={2}
            helperText="Square logo for event branding (Max 2 MB)."
          />
        </div>

        <div>
          <GalleryUpload
            value={formData.gallery}
            disabled={eventStatus === 'CANCELLED'}
            uploadContext={{ eventId: id }}
            onChange={(nextGallery) => setFormData((prev) => ({ ...prev, gallery: nextGallery }))}
          />
        </div>

        <div>
          <label className="block text-slate-700 font-semibold mb-1">Campus Venue *</label>
          <select
            name="venueId"
            required
            disabled={!isEditable}
            value={formData.venueId}
            onChange={handleChange}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-100"
          >
            <option value="">Select Campus Venue</option>
            {venues.map((v) => (
              <option key={v._id} value={v._id}>
                {v.name} ({v.block}) — Capacity: {v.capacity}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Start Date &amp; Time *</label>
            <input
              type="datetime-local"
              name="startDate"
              required
              disabled={!isEditable}
              value={formData.startDate}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">End Date &amp; Time *</label>
            <input
              type="datetime-local"
              name="endDate"
              required
              disabled={!isEditable}
              value={formData.endDate}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Registration Deadline *</label>
            <input
              type="datetime-local"
              name="registrationDeadline"
              required
              disabled={!isEditable}
              value={formData.registrationDeadline}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">
              Max Capacity * {selectedVenue ? `(Max ${selectedVenue.capacity})` : ''}
            </label>
            <input
              type="number"
              name="maxCapacity"
              required
              min={1}
              max={selectedVenue?.capacity || 5000}
              disabled={!isEditable}
              value={formData.maxCapacity}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-700 font-semibold mb-1">Faculty Coordinator (Optional)</label>
            <input
              type="text"
              name="facultyCoordinatorName"
              disabled={!isEditable}
              value={formData.facultyCoordinatorName}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-700 font-semibold mb-1">Coordinator Phone (Optional)</label>
            <input
              type="tel"
              name="facultyCoordinatorPhone"
              disabled={!isEditable}
              value={formData.facultyCoordinatorPhone}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
            />
          </div>
        </div>

        <EligibilityCriteriaEditor
          eligibility={formData.eligibility}
          eligibilityCriteria={formData.eligibilityCriteria}
          onEligibilityChange={(val) => setFormData((prev) => ({ ...prev, eligibility: val }))}
          onCriteriaChange={(criteria) => setFormData((prev) => ({ ...prev, eligibilityCriteria: criteria }))}
          campusConfig={campusConfig}
          disabled={!isEditable}
        />

        {isEditable ? (
          <div className="pt-4 border-t border-slate-100 flex flex-wrap justify-end gap-3">
            {eventStatus === 'DRAFT' ? (
              <>
                <Button type="submit" variant="outline" loading={submitting}>
                  Save Draft Changes
                </Button>
                <Button type="button" variant="primary" loading={submitting} onClick={() => handleSave(true)}>
                  Save &amp; Submit for Approval
                </Button>
              </>
            ) : (
              <Button type="submit" variant="primary" loading={submitting}>
                {eventStatus === 'REJECTED' ? 'Revise & Resubmit Proposal' : 'Save Proposal Updates'}
              </Button>
            )}
          </div>
        ) : eventStatus !== 'CANCELLED' ? (
          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <Button type="submit" variant="primary" loading={submitting}>
              Save Event Media &amp; Gallery
            </Button>
          </div>
        ) : null}
      </form>
    </div>
  );
};
