import React, { useState, useEffect } from 'react';
import {
  Building,
  PlusCircle,
  Users,
  CheckCircle,
  XCircle,
  Edit2,
  Layers,
  Wrench,
  Search
} from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Modal } from '../../components/common/Modal.jsx';

export const VenueManagementPage = () => {
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVenue, setEditingVenue] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    block: '',
    capacity: 100,
    amenities: '',
    isAvailable: true
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const fetchVenues = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/venues');
      setVenues(data.data);
    } catch (err) {
      console.error('Failed to fetch venues:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVenues();
  }, []);

  const handleOpenCreateModal = () => {
    setEditingVenue(null);
    setFormData({
      name: '',
      block: 'Auditorium Complex',
      capacity: 150,
      amenities: 'Projector, Sound System, AC, Stage Lighting',
      isAvailable: true
    });
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (venue) => {
    setEditingVenue(venue);
    setFormData({
      name: venue.name,
      block: venue.block,
      capacity: venue.capacity,
      amenities: Array.isArray(venue.amenities) ? venue.amenities.join(', ') : '',
      isAvailable: venue.isAvailable
    });
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingVenue(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    const payload = {
      name: formData.name.trim(),
      block: formData.block.trim(),
      capacity: parseInt(formData.capacity, 10),
      amenities: formData.amenities
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      isAvailable: formData.isAvailable
    };

    try {
      if (editingVenue) {
        await api.put(`/venues/${editingVenue._id}`, payload);
        setSuccessMsg(`Venue "${payload.name}" updated successfully.`);
      } else {
        await api.post('/venues', payload);
        setSuccessMsg(`Venue "${payload.name}" created successfully.`);
      }

      handleCloseModal();
      fetchVenues();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save venue details.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredVenues = venues.filter((v) =>
    v.name.toLowerCase().includes(search.toLowerCase()) ||
    v.block.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-academic-navy flex items-center gap-2">
            <Building className="w-6 h-6 text-academic-blue" />
            Campus Venues & Facilities Console
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure campus auditoriums, seminar halls, and grounds. Optimistic Concurrency Control (OCC) protects against double-bookings.
          </p>
        </div>
        <Button variant="secondary" icon={PlusCircle} onClick={handleOpenCreateModal}>
          Add Campus Venue
        </Button>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-academic-success rounded-lg flex items-center justify-between text-sm">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-xs font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Search Input */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search venue name or campus block..."
            className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
          />
        </div>
        <div className="text-xs text-slate-500 font-medium hidden sm:block">
          Total Venues: <strong className="text-slate-800">{venues.length}</strong>
        </div>
      </div>

      {/* Venues Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filteredVenues.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-xl border border-slate-200 text-slate-500 text-sm">
          No campus venues match your search criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVenues.map((v) => (
            <div
              key={v._id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:border-slate-300 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{v.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{v.block}</p>
                  </div>
                  <Badge variant={v.isAvailable ? 'success' : 'danger'}>
                    {v.isAvailable ? 'Operational' : 'Maintenance'}
                  </Badge>
                </div>

                <div className="mt-4 space-y-2 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Users className="w-4 h-4" /> Seating Capacity:
                    </span>
                    <strong className="text-slate-800">{v.capacity} Seats</strong>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Layers className="w-4 h-4" /> OCC Booking Version:
                    </span>
                    <strong className="font-mono text-slate-800">v{v.bookingVersion || 1}</strong>
                  </div>

                  {v.amenities && v.amenities.length > 0 && (
                    <div className="pt-2">
                      <span className="text-slate-400 text-[11px] block mb-1">Amenities:</span>
                      <div className="flex flex-wrap gap-1">
                        {v.amenities.map((a, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  icon={Edit2}
                  onClick={() => handleOpenEditModal(v)}
                >
                  Edit Facility
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingVenue ? 'Edit Campus Venue' : 'Register New Campus Venue'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-academic-error text-xs rounded-lg">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Venue Name *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. Sir C.V. Raman Auditorium"
              className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Campus Block *</label>
              <input
                type="text"
                required
                value={formData.block}
                onChange={(e) => setFormData({ ...formData, block: e.target.value })}
                placeholder="e.g. Academic Block A"
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Capacity (Max Attendees) *</label>
              <input
                type="number"
                required
                min={10}
                max={5000}
                value={formData.capacity}
                onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Amenities (comma separated)
            </label>
            <input
              type="text"
              value={formData.amenities}
              onChange={(e) => setFormData({ ...formData, amenities: e.target.value })}
              placeholder="Projector, PA System, AC, Stage, High-Speed Wi-Fi"
              className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>

          <div className="pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isAvailable}
                onChange={(e) => setFormData({ ...formData, isAvailable: e.target.checked })}
                className="w-4 h-4 text-academic-blue rounded border-slate-300 focus:ring-academic-blue"
              />
              <span className="text-xs font-semibold text-slate-700">
                Venue is Operational & Available for Booking
              </span>
            </label>
            <p className="text-[11px] text-slate-400 ml-6">
              Uncheck if this venue is under maintenance, renovation, or decommissioned.
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={handleCloseModal}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary" size="sm" loading={submitting}>
              {editingVenue ? 'Save Changes' : 'Register Venue'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
