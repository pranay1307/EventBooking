import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import api from '../../services/api.js';
import { useCampusConfig } from '../../context/ConfigContext.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ImageUpload } from '../../components/common/ImageUpload.jsx';
import { GalleryUpload } from '../../components/common/GalleryUpload.jsx';

export const CreateEventPage = () => {
  const navigate = useNavigate();
  const { campusConfig } = useCampusConfig();
  const [venues, setVenues] = useState([]);
  const [loadingVenues, setLoadingVenues] = useState(true);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: '',
    department: '',
    clubId: '',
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

  const [userClubs, setUserClubs] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [venueConflict, setVenueConflict] = useState(null);

  useEffect(() => {
    const fetchPrerequisites = async () => {
      try {
        const [venuesRes, clubsRes] = await Promise.all([
          api.get('/venues'),
          api.get('/clubs/my').catch(() => ({ data: { data: [] } }))
        ]);
        const operational = (venuesRes.data?.data || []).filter((v) => v.isAvailable !== false);
        setVenues(operational);
        setUserClubs(clubsRes.data?.data || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load campus venues.');
      } finally {
        setLoadingVenues(false);
      }
    };

    fetchPrerequisites();
  }, []);

  useEffect(() => {
    const checkConflict = async () => {
      if (!formData.venueId || !formData.startDate || !formData.endDate) {
        setVenueConflict(null);
        return;
      }

      if (new Date(formData.endDate) <= new Date(formData.startDate)) {
        return;
      }

      try {
        const { data } = await api.get(
          `/venues/${formData.venueId}/availability?startDate=${formData.startDate}&endDate=${formData.endDate}`
        );
        if (!data.data?.isAvailable) {
          setVenueConflict(data.data.conflictingEvent);
        } else {
          setVenueConflict(null);
        }
      } catch {
        // Non-blocking conflict check
      }
    };

    const debounceTimer = setTimeout(checkConflict, 350);
    return () => clearTimeout(debounceTimer);
  }, [formData.venueId, formData.startDate, formData.endDate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const selectedVenue = venues.find((v) => v._id === formData.venueId);

  const toggleEligibilityItem = (key, val) => {
    setFormData((prev) => {
      const current = prev.eligibilityCriteria?.[key] || [];
      const exists = current.includes(val);
      const next = exists ? current.filter((item) => item !== val) : [...current, val];
      return {
        ...prev,
        eligibilityCriteria: {
          ...prev.eligibilityCriteria,
          [key]: next
        }
      };
    });
  };

  const handleSubmit = async (isDraftMode = false) => {
    setError('');

    if (!formData.title.trim() || !formData.description.trim() || !formData.category || !formData.department || !formData.venueId) {
      setError('Please complete Title, Description, Category, Department, and Venue.');
      return;
    }

    if (selectedVenue && formData.maxCapacity && Number(formData.maxCapacity) > selectedVenue.capacity) {
      setError(`Max capacity (${formData.maxCapacity}) cannot exceed ${selectedVenue.name} capacity (${selectedVenue.capacity}).`);
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...formData,
        title: formData.title.trim(),
        description: formData.description.trim(),
        bannerUrl: (formData.posterUrl || formData.bannerUrl).trim(),
        posterUrl: (formData.posterUrl || formData.bannerUrl).trim(),
        posterPublicId: formData.posterPublicId || undefined,
        logoUrl: formData.logoUrl.trim() || undefined,
        logoPublicId: formData.logoPublicId || undefined,
        gallery: formData.gallery || [],
        maxCapacity: formData.maxCapacity ? Number(formData.maxCapacity) : undefined,
        tags: formData.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        isDraft: isDraftMode
      };

      await api.post('/events', payload);
      navigate('/organizer/events');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save proposal.');
    } finally {
      setSubmitting(false);
    }
  };

  const categoryOptions = campusConfig.eventCategories || ['Technical', 'Hackathon', 'Cultural', 'Sports', 'Workshop', 'Seminar'];
  const departmentOptions = (campusConfig.departments || []).filter((d) => d !== 'Administration');

  return (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Create Event Proposal</h1>
        <p className="text-xs text-slate-500 mt-1">
          Submit a new campus activity proposal for administrative review or save as draft.
        </p>
      </div>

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
            <strong>Venue Scheduling Collision Alert:</strong> This venue is already booked for &ldquo;
            {venueConflict.title}&rdquo; between{' '}
            {new Date(venueConflict.startDate).toLocaleTimeString()} and{' '}
            {new Date(venueConflict.endDate).toLocaleTimeString()}.
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(false);
        }}
        className="space-y-6 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm text-xs"
      >
        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 mb-4">
            1. Basic Information
          </h2>

          <div className="space-y-3.5">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Event Title *</label>
              <input
                type="text"
                name="title"
                required
                value={formData.title}
                onChange={handleChange}
                placeholder="e.g. Annual Tech Symposium 2026"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Organizing Club / Society</label>
                <select
                  name="clubId"
                  value={formData.clubId}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Independent Campus Event</option>
                  {userClubs.map((uc) => (
                    <option key={uc.club._id} value={uc.club._id}>
                      {uc.club.name} ({uc.role?.replace('_', ' ') || 'Member'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Category *</label>
                <select
                  name="category"
                  required
                  value={formData.category}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Select Category</option>
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Department / Body *</label>
                <select
                  name="department"
                  required
                  value={formData.department}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Select Department</option>
                  {departmentOptions.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Detailed Description (Min 30 characters) *</label>
              <textarea
                name="description"
                required
                minLength={30}
                rows={4}
                value={formData.description}
                onChange={handleChange}
                placeholder="Outline the agenda, prerequisites, team requirements, and guest speakers..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ImageUpload
                label="Event Poster / Cover Image (Optional)"
                value={formData.posterUrl || formData.bannerUrl}
                publicId={formData.posterPublicId}
                uploadContext={{ clubId: formData.clubId || undefined }}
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
                helperText="Recommended portrait or landscape event poster (Max 5 MB)."
              />

              <ImageUpload
                label="Event Logo / Emblem (Optional)"
                value={formData.logoUrl}
                publicId={formData.logoPublicId}
                uploadContext={{ clubId: formData.clubId || undefined }}
                onChange={(url, publicId) =>
                  setFormData((prev) => ({
                    ...prev,
                    logoUrl: url,
                    logoPublicId: publicId || ''
                  }))
                }
                type="event-logo"
                maxSizeMB={2}
                helperText="Square logo or crest for event branding (Max 2 MB)."
              />
            </div>

            <div>
              <GalleryUpload
                value={formData.gallery}
                uploadContext={{ clubId: formData.clubId || undefined }}
                onChange={(nextGallery) => setFormData((prev) => ({ ...prev, gallery: nextGallery }))}
              />
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 mb-4">
            2. Campus Venue &amp; Schedule
          </h2>

          <div className="space-y-3.5">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Campus Venue *</label>
              <select
                name="venueId"
                required
                disabled={loadingVenues}
                value={formData.venueId}
                onChange={handleChange}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
              >
                <option value="">{loadingVenues ? 'Loading venues...' : 'Select Campus Venue'}</option>
                {venues.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.name} ({v.block}) — Capacity: {v.capacity}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Start Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  name="startDate"
                  required
                  value={formData.startDate}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">End Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  name="endDate"
                  required
                  value={formData.endDate}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Registration Cutoff Deadline *</label>
                <input
                  type="datetime-local"
                  name="registrationDeadline"
                  required
                  value={formData.registrationDeadline}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Max Participant Capacity * {selectedVenue ? `(Max ${selectedVenue.capacity})` : ''}
                </label>
                <input
                  type="number"
                  name="maxCapacity"
                  required
                  min={1}
                  max={selectedVenue?.capacity || 5000}
                  value={formData.maxCapacity}
                  onChange={handleChange}
                  placeholder="Enter seat count"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 mb-4">
            3. Faculty Coordination &amp; Criteria
          </h2>

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Faculty Coordinator Name (Optional)</label>
                <input
                  type="text"
                  name="facultyCoordinatorName"
                  value={formData.facultyCoordinatorName}
                  onChange={handleChange}
                  placeholder="Enter faculty coordinator name"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Faculty Contact Phone (Optional)</label>
                <input
                  type="tel"
                  name="facultyCoordinatorPhone"
                  value={formData.facultyCoordinatorPhone}
                  onChange={handleChange}
                  placeholder="10-digit contact number"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Eligibility Summary (Public Display)</label>
              <input
                type="text"
                name="eligibility"
                value={formData.eligibility}
                onChange={handleChange}
                placeholder="Open to all enrolled students"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
            </div>

            {/* Structured Eligibility Criteria (QA-015) */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold text-slate-800 text-xs">
                  Structured Academic Eligibility Restrictions (Optional)
                </span>
                <span className="text-[11px] text-slate-500">Leave unselected to allow all students</span>
              </div>

              <div className="space-y-2">
                <div>
                  <span className="text-[11px] font-semibold text-slate-600 block mb-1">Allowed Programs / Courses</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(campusConfig.courses || []).map((course) => {
                      const active = formData.eligibilityCriteria.allowedCourses.includes(course);
                      return (
                        <button
                          key={course}
                          type="button"
                          onClick={() => toggleEligibilityItem('allowedCourses', course)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-academic-navy text-white border-academic-navy'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {course}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-600 block mb-1">Allowed Departments</span>
                  <div className="flex flex-wrap gap-1.5">
                    {departmentOptions.map((dept) => {
                      const active = formData.eligibilityCriteria.allowedDepartments.includes(dept);
                      return (
                        <button
                          key={dept}
                          type="button"
                          onClick={() => toggleEligibilityItem('allowedDepartments', dept)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-academic-navy text-white border-academic-navy'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {dept}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-600 block mb-1">Allowed Academic Years</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(campusConfig.academicYears || [1, 2, 3, 4]).map((yr) => {
                      const active = formData.eligibilityCriteria.allowedYears.includes(yr);
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => toggleEligibilityItem('allowedYears', yr)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-academic-navy text-white border-academic-navy'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          Year {yr}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Search Tags (Comma separated)</label>
              <input
                type="text"
                name="tags"
                value={formData.tags}
                onChange={handleChange}
                placeholder="Hackathon, Coding, Robotics"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row justify-end items-center gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit(true)}
            className="w-full sm:w-auto px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-semibold disabled:opacity-50"
          >
            Save as Draft
          </button>

          <Button type="submit" variant="primary" loading={submitting} className="w-full sm:w-auto">
            Submit Proposal for Approval
          </Button>
        </div>
      </form>
    </div>
  );
};
