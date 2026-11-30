import React, { useState, useEffect } from 'react';
import {
  Settings,
  Building,
  GraduationCap,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  Plus,
  Trash2
} from 'lucide-react';
import api from '../../services/api.js';
import { Modal } from '../common/Modal.jsx';
import { Button } from '../common/Button.jsx';

export const CampusSettingsModal = ({ isOpen, onClose, campusConfig, onConfigUpdated }) => {
  const [activeTab, setActiveTab] = useState('general');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form State
  const [form, setForm] = useState({
    campusName: '',
    campusTagline: '',
    locationLabel: '',
    supportEmail: '',
    helpline: '',
    officeName: '',
    officeLocation: '',
    allowedEmailDomains: '',
    ticketPrefix: 'EVN',
    departments: [],
    academicYears: [],
    sections: [],
    eventCategories: [],
    openMinutesBefore: 60,
    closeMinutesAfter: 120
  });

  // Tag inputs
  const [newDept, setNewDept] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newSection, setNewSection] = useState('');

  useEffect(() => {
    if (campusConfig && isOpen) {
      setForm({
        campusName: campusConfig.campusName || '',
        campusTagline: campusConfig.campusTagline || '',
        locationLabel: campusConfig.locationLabel || '',
        supportEmail: campusConfig.contactInfo?.supportEmail || '',
        helpline: campusConfig.contactInfo?.helpline || '',
        officeName: campusConfig.contactInfo?.officeName || '',
        officeLocation: campusConfig.contactInfo?.officeLocation || '',
        allowedEmailDomains: (campusConfig.allowedEmailDomains || []).join(', '),
        ticketPrefix: campusConfig.ticketPrefix || 'EVN',
        departments: Array.isArray(campusConfig.departments) ? [...campusConfig.departments] : [],
        academicYears: Array.isArray(campusConfig.academicYears) ? [...campusConfig.academicYears] : [1, 2, 3, 4],
        sections: Array.isArray(campusConfig.sections) ? [...campusConfig.sections] : ['A', 'B', 'C', 'D'],
        eventCategories: Array.isArray(campusConfig.eventCategories) ? [...campusConfig.eventCategories] : [],
        openMinutesBefore: campusConfig.checkInSettings?.openMinutesBefore ?? 60,
        closeMinutesAfter: campusConfig.checkInSettings?.closeMinutesAfter ?? 120
      });
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [campusConfig, isOpen]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const allowedDomains = form.allowedEmailDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);

      const payload = {
        campusName: form.campusName.trim(),
        campusTagline: form.campusTagline.trim(),
        locationLabel: form.locationLabel.trim(),
        allowedEmailDomains: allowedDomains,
        ticketPrefix: form.ticketPrefix.trim().toUpperCase(),
        departments: form.departments.filter(Boolean),
        academicYears: form.academicYears.map(Number).filter((y) => !Number.isNaN(y) && y > 0),
        sections: form.sections.map((s) => s.trim().toUpperCase()).filter(Boolean),
        eventCategories: form.eventCategories.filter(Boolean),
        checkInSettings: {
          openMinutesBefore: Number(form.openMinutesBefore) || 60,
          closeMinutesAfter: Number(form.closeMinutesAfter) || 120
        },
        contactInfo: {
          supportEmail: form.supportEmail.trim(),
          helpline: form.helpline.trim(),
          officeName: form.officeName.trim(),
          officeLocation: form.officeLocation.trim()
        }
      };

      await api.put('/admin/config', payload);
      setSuccessMsg('Campus configuration saved successfully.');
      if (onConfigUpdated) {
        await onConfigUpdated();
      }
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update campus configuration.');
    } finally {
      setSaving(false);
    }
  };

  const addDepartment = () => {
    const trimmed = newDept.trim();
    if (trimmed && !form.departments.includes(trimmed)) {
      setForm((prev) => ({ ...prev, departments: [...prev.departments, trimmed] }));
      setNewDept('');
    }
  };

  const removeDepartment = (dept) => {
    setForm((prev) => ({
      ...prev,
      departments: prev.departments.filter((d) => d !== dept)
    }));
  };

  const addCategory = () => {
    const trimmed = newCategory.trim();
    if (trimmed && !form.eventCategories.includes(trimmed)) {
      setForm((prev) => ({ ...prev, eventCategories: [...prev.eventCategories, trimmed] }));
      setNewCategory('');
    }
  };

  const removeCategory = (cat) => {
    setForm((prev) => ({
      ...prev,
      eventCategories: prev.eventCategories.filter((c) => c !== cat)
    }));
  };

  const addSection = () => {
    const trimmed = newSection.trim().toUpperCase();
    if (trimmed && !form.sections.includes(trimmed)) {
      setForm((prev) => ({ ...prev, sections: [...prev.sections, trimmed] }));
      setNewSection('');
    }
  };

  const removeSection = (sec) => {
    setForm((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s !== sec)
    }));
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Institutional & Campus Configuration" size="lg">
      <div className="space-y-4">
        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'general'
                ? 'border-academic-navy text-academic-navy'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            General & Identity
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('academic')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'academic'
                ? 'border-academic-navy text-academic-navy'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Academic Structure
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'events'
                ? 'border-academic-navy text-academic-navy'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            Events & Tickets
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'attendance'
                ? 'border-academic-navy text-academic-navy'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Gate Check-in
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          {/* TAB 1: GENERAL & IDENTITY */}
          {activeTab === 'general' && (
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Campus / Institution Name *</label>
                <input
                  type="text"
                  required
                  value={form.campusName}
                  onChange={(e) => setForm({ ...form, campusName: e.target.value })}
                  placeholder="e.g. KIET Group of Institutions"
                  className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-navy/20 focus:border-academic-navy"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Portal Tagline</label>
                  <input
                    type="text"
                    value={form.campusTagline}
                    onChange={(e) => setForm({ ...form, campusTagline: e.target.value })}
                    placeholder="Centralized Campus Event Management Portal"
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Campus Location Label</label>
                  <input
                    type="text"
                    value={form.locationLabel}
                    onChange={(e) => setForm({ ...form, locationLabel: e.target.value })}
                    placeholder="e.g. Delhi-NCR Campus"
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Support Email</label>
                  <input
                    type="email"
                    value={form.supportEmail}
                    onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                    placeholder="support@institution.edu"
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Helpline / Phone</label>
                  <input
                    type="text"
                    value={form.helpline}
                    onChange={(e) => setForm({ ...form, helpline: e.target.value })}
                    placeholder="+91 (0120) 000-0000"
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Administrative Office Name</label>
                  <input
                    type="text"
                    value={form.officeName}
                    onChange={(e) => setForm({ ...form, officeName: e.target.value })}
                    placeholder="Dean of Student Welfare (DSW)"
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Office Location</label>
                  <input
                    type="text"
                    value={form.officeLocation}
                    onChange={(e) => setForm({ ...form, officeLocation: e.target.value })}
                    placeholder="Administrative Wing, Main Block"
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ACADEMIC STRUCTURE */}
          {activeTab === 'academic' && (
            <div className="space-y-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Academic Departments ({form.departments.length})
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addDepartment();
                      }
                    }}
                    placeholder="Enter department (e.g. Computer Science and Engineering)"
                    className="flex-1 p-2 border border-slate-300 rounded-lg text-xs"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={addDepartment}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-lg">
                  {form.departments.map((dept) => (
                    <span
                      key={dept}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 rounded-md text-xs text-slate-700 shadow-sm"
                    >
                      {dept}
                      <button
                        type="button"
                        onClick={() => removeDepartment(dept)}
                        className="text-slate-400 hover:text-rose-600 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Years</label>
                  <p className="text-slate-400 text-xs mb-1">Standard undergraduate/postgraduate tiers</p>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((year) => {
                      const isSelected = form.academicYears.includes(year);
                      return (
                        <button
                          key={year}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setForm({ ...form, academicYears: form.academicYears.filter((y) => y !== year) });
                            } else {
                              setForm({ ...form, academicYears: [...form.academicYears, year].sort() });
                            }
                          }}
                          className={`w-9 h-9 rounded-lg font-bold text-xs transition-colors border ${
                            isSelected
                              ? 'bg-academic-navy text-white border-academic-navy'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {year}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Campus Class Sections</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      maxLength={4}
                      value={newSection}
                      onChange={(e) => setNewSection(e.target.value)}
                      placeholder="e.g. E"
                      className="w-20 p-2 border border-slate-300 rounded-lg text-xs uppercase"
                    />
                    <Button type="button" size="sm" variant="outline" onClick={addSection}>
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    {form.sections.map((sec) => (
                      <span
                        key={sec}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 rounded-md font-mono font-bold text-xs"
                      >
                        {sec}
                        <button
                          type="button"
                          onClick={() => removeSection(sec)}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EVENTS & TICKETS */}
          {activeTab === 'events' && (
            <div className="space-y-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Event Categories ({form.eventCategories.length})
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCategory();
                      }
                    }}
                    placeholder="e.g. Placement, Orientation, Robotics"
                    className="flex-1 p-2 border border-slate-300 rounded-lg text-xs"
                  />
                  <Button type="button" size="sm" variant="outline" onClick={addCategory}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-lg">
                  {form.eventCategories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 rounded-md text-xs text-slate-700 shadow-sm"
                    >
                      {cat}
                      <button
                        type="button"
                        onClick={() => removeCategory(cat)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unique Ticket Prefix *</label>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    value={form.ticketPrefix}
                    onChange={(e) => setForm({ ...form, ticketPrefix: e.target.value.toUpperCase() })}
                    placeholder="EVN or NEST"
                    className="w-full p-2.5 border border-slate-300 rounded-lg font-mono uppercase"
                  />
                  <p className="text-slate-400 text-xs mt-1">E.g. NEST-26-HACK-AB12</p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Allowed Email Domains *</label>
                  <input
                    type="text"
                    required
                    value={form.allowedEmailDomains}
                    onChange={(e) => setForm({ ...form, allowedEmailDomains: e.target.value })}
                    placeholder="kiet.edu, gmail.com"
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                  <p className="text-slate-400 text-xs mt-1">Comma-separated student email domains</p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: GATE ATTENDANCE CHECK-IN WINDOWS */}
          {activeTab === 'attendance' && (
            <div className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs">
                Configure when student QR tickets can be scanned at entry gates relative to scheduled event start and end times.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Open Check-in Before Start Time (Minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    required
                    value={form.openMinutesBefore}
                    onChange={(e) => setForm({ ...form, openMinutesBefore: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                  <p className="text-slate-400 text-xs mt-1">Default: 60 minutes (1 hour before event kicks off)</p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Close Check-in After End Time (Minutes)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    required
                    value={form.closeMinutesAfter}
                    onChange={(e) => setForm({ ...form, closeMinutesAfter: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                  <p className="text-slate-400 text-xs mt-1">Default: 120 minutes (allow late entries up to 2 hours after conclusion)</p>
                </div>
              </div>
            </div>
          )}

          {/* Form Actions */}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              Save Campus Configuration
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
