import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Shield,
  Search,
  Building,
  Trash2,
  Edit2,
  Power
} from 'lucide-react';
import api from '../../services/api.js';
import { Button } from '../../components/common/Button.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ImageUpload } from '../../components/common/ImageUpload.jsx';

export const ClubManagementPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const rawType = searchParams.get('type') || 'ALL';
  const typeFilter = ['ALL', 'CLUB', 'SOCIETY', 'DEPARTMENT_CELL', 'TEMPORARY_TEAM'].includes(rawType) ? rawType : 'ALL';
  const searchTerm = searchParams.get('q') || '';
  const setTypeFilter = (nextType) => {
    const next = new URLSearchParams(searchParams);
    if (!nextType || nextType === 'ALL') next.delete('type');
    else next.set('type', nextType);
    setSearchParams(next, { replace: true });
  };
  const setSearchTerm = (nextQ) => {
    const next = new URLSearchParams(searchParams);
    if (!nextQ) next.delete('q');
    else next.set('q', nextQ);
    setSearchParams(next, { replace: true });
  };

  // Create / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClub, setEditingClub] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    logoUrl: '',
    logoPublicId: '',
    description: '',
    organizationType: 'CLUB',
    scope: 'CAMPUS',
    department: '',
    facultyName: '',
    facultyEmail: '',
    facultyPhone: '',
    validUntil: ''
  });
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  // Club Heads Modal
  const [headModalClub, setHeadModalClub] = useState(null);
  const [appointEmail, setAppointEmail] = useState('');
  const [headLoading, setHeadLoading] = useState(false);
  const [headMessage, setHeadMessage] = useState({ type: '', text: '' });

  const fetchClubs = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/clubs?includeInactive=true');
      setClubs(data.data || []);
    } catch (err) {
      console.error('Failed to load clubs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClubs();
  }, []);

  const handleOpenCreate = () => {
    setEditingClub(null);
    setFormData({
      name: '',
      logoUrl: '',
      logoPublicId: '',
      description: '',
      organizationType: 'CLUB',
      scope: 'CAMPUS',
      department: '',
      facultyName: '',
      facultyEmail: '',
      facultyPhone: '',
      validUntil: ''
    });
    setModalError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (club) => {
    setEditingClub(club);
    setFormData({
      name: club.name,
      logoUrl: club.logoUrl || '',
      logoPublicId: club.logoPublicId || '',
      description: club.description,
      organizationType: club.organizationType,
      scope: club.scope,
      department: club.department || '',
      facultyName: club.facultyCoordinator?.name || '',
      facultyEmail: club.facultyCoordinator?.email || '',
      facultyPhone: club.facultyCoordinator?.phone || '',
      validUntil: club.validUntil ? new Date(club.validUntil).toISOString().split('T')[0] : ''
    });
    setModalError('');
    setIsModalOpen(true);
  };

  const handleSaveClub = async (e) => {
    e.preventDefault();
    setModalLoading(true);
    setModalError('');

    const payload = {
      name: formData.name.trim(),
      logoUrl: formData.logoUrl.trim(),
      logoPublicId: formData.logoPublicId || '',
      description: formData.description.trim(),
      organizationType: formData.organizationType,
      scope: formData.scope,
      department: formData.scope === 'DEPARTMENT' ? formData.department.trim() : undefined,
      facultyCoordinator: {
        name: formData.facultyName.trim(),
        email: formData.facultyEmail.trim(),
        phone: formData.facultyPhone.trim()
      },
      validUntil: formData.validUntil ? formData.validUntil : undefined
    };

    try {
      if (editingClub) {
        await api.put(`/clubs/${editingClub._id}`, payload);
      } else {
        await api.post('/clubs', payload);
      }
      setIsModalOpen(false);
      await fetchClubs();
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to save club.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleToggleStatus = async (club) => {
    try {
      await api.patch(`/clubs/${club._id}/status`);
      await fetchClubs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update club status.');
    }
  };

  const handleOpenHeadsModal = (club) => {
    setHeadModalClub(club);
    setAppointEmail('');
    setHeadMessage({ type: '', text: '' });
  };

  const handleAppointHead = async (e) => {
    e.preventDefault();
    if (!appointEmail || headLoading) return;

    setHeadLoading(true);
    setHeadMessage({ type: '', text: '' });

    try {
      const { data } = await api.post(`/clubs/${headModalClub._id}/heads`, {
        email: appointEmail.trim().toLowerCase()
      });
      setHeadMessage({ type: 'success', text: data.message });
      setAppointEmail('');
      setHeadModalClub(data.data);
      await fetchClubs();
    } catch (err) {
      setHeadMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to appoint Club Head.'
      });
    } finally {
      setHeadLoading(false);
    }
  };

  const handleRevokeHead = async (userId) => {
    if (!window.confirm('Revoke Club Head privileges for this user?')) return;
    setHeadLoading(true);
    try {
      const { data } = await api.delete(`/clubs/${headModalClub._id}/heads/${userId}`);
      setHeadMessage({ type: 'success', text: 'Club Head privileges revoked.' });
      setHeadModalClub(data.data);
      await fetchClubs();
    } catch (err) {
      setHeadMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to revoke Club Head.'
      });
    } finally {
      setHeadLoading(false);
    }
  };

  const filteredClubs = clubs.filter((c) => {
    const matchesType = typeFilter === 'ALL' || c.organizationType === typeFilter;
    const matchesSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.description?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Clubs, Societies & Teams
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Dynamic database-driven management of campus organizations and appointed student leads.
          </p>
        </div>

        <Button variant="primary" size="sm" icon={Plus} onClick={handleOpenCreate}>
          Create New Club / Team
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
        <div className="flex flex-wrap gap-1 text-xs">
          {['ALL', 'CLUB', 'SOCIETY', 'DEPARTMENT_CELL', 'TEMPORARY_TEAM'].map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                typeFilter === t
                  ? 'bg-academic-navy text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {t === 'ALL' ? 'All Organizations' : t.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search clubs & teams..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
          />
        </div>
      </div>

      {/* Grid of Clubs */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filteredClubs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredClubs.map((club) => {
            const isInactive = club.status === 'INACTIVE';
            const isTemp = club.organizationType === 'TEMPORARY_TEAM';

            return (
              <div
                key={club._id}
                className={`bg-white rounded-2xl border p-5 flex flex-col justify-between transition-shadow shadow-xs hover:shadow-sm ${
                  isInactive ? 'opacity-65 border-dashed border-slate-300' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {club.logoUrl ? (
                        <img
                          src={club.logoUrl}
                          alt={`${club.name} logo`}
                          className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-slate-50 flex-shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-academic-navy text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                          {club.name?.charAt(0)?.toUpperCase() || 'C'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-academic-blue border border-blue-200 inline-block">
                          {club.organizationType.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                    <Badge variant={club.status === 'ACTIVE' ? 'success' : 'danger'}>
                      {club.status}
                    </Badge>
                  </div>

                  <h2 className="text-base font-bold text-slate-900 tracking-tight truncate">{club.name}</h2>
                  <p className="text-xs text-slate-500 line-clamp-2 mt-1 leading-relaxed">
                    {club.description}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Scope:</span>
                      <span className="font-semibold text-slate-800">
                        {club.scope} {club.department ? `(${club.department})` : ''}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">Club Heads:</span>
                      <span className="font-semibold text-slate-800">
                        {club.heads?.length || 0} Appointed
                      </span>
                    </div>

                    {isTemp && club.validUntil && (
                      <div className="flex justify-between text-amber-900">
                        <span className="text-slate-400">Valid Until:</span>
                        <span className="font-semibold">
                          {new Date(club.validUntil).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <button
                    onClick={() => handleOpenHeadsModal(club)}
                    className="inline-flex items-center space-x-1 font-semibold text-academic-blue hover:underline"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Appoint Heads ({club.heads?.length || 0})</span>
                  </button>

                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => handleOpenEdit(club)}
                      title="Edit club"
                      className="p-1.5 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleToggleStatus(club)}
                      title={club.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      className={`p-1.5 rounded hover:bg-slate-100 ${
                        club.status === 'ACTIVE' ? 'text-slate-400 hover:text-amber-600' : 'text-emerald-600'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={Building}
          title="No campus organizations found"
          description="Create your first permanent club or temporary organizing team to delegate event management."
        />
      )}

      {/* Create / Edit Club Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingClub ? `Edit Organization — ${editingClub.name}` : 'Create Campus Organization'}
      >
        <form onSubmit={handleSaveClub} className="space-y-4 text-xs">
          {modalError && (
            <div className="p-3 bg-red-50 border border-red-200 text-academic-error rounded-lg">
              {modalError}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Organization Name *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g., Computer Society of India (CSI)"
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>

          <div>
            <ImageUpload
              label="Club / Society Logo (Optional)"
              value={formData.logoUrl}
              publicId={formData.logoPublicId}
              uploadContext={editingClub ? { clubId: editingClub._id } : {}}
              onChange={(url, publicId) =>
                setFormData((prev) => ({ ...prev, logoUrl: url, logoPublicId: publicId || '' }))
              }
              type="club-logo"
              maxSizeMB={2}
              helperText="Upload official club emblem/logo. Max 2 MB."
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Organization Type *</label>
            <select
              value={formData.organizationType}
              onChange={(e) => setFormData({ ...formData, organizationType: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none bg-white"
            >
              <option value="CLUB">Permanent Student Club</option>
              <option value="SOCIETY">Professional Technical Society</option>
              <option value="DEPARTMENT_CELL">Department Student Cell</option>
              <option value="TEMPORARY_TEAM">Temporary Organizing Team (Fest / Hackathon)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Scope</label>
              <select
                value={formData.scope}
                onChange={(e) => setFormData({ ...formData, scope: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none bg-white"
              >
                <option value="CAMPUS">Campus-Wide</option>
                <option value="DEPARTMENT">Department-Specific</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <input
                type="text"
                disabled={formData.scope !== 'DEPARTMENT'}
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                placeholder="e.g. Computer Science"
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description *</label>
            <textarea
              rows={3}
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Describe the club's objectives, focus areas, and activities..."
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <span className="font-bold text-slate-700 block">Faculty Coordinator Details</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Faculty Name"
                value={formData.facultyName}
                onChange={(e) => setFormData({ ...formData, facultyName: e.target.value })}
                className="p-2 border border-slate-300 rounded-md bg-white text-xs"
              />
              <input
                type="email"
                placeholder="Faculty Email"
                value={formData.facultyEmail}
                onChange={(e) => setFormData({ ...formData, facultyEmail: e.target.value })}
                className="p-2 border border-slate-300 rounded-md bg-white text-xs"
              />
              <input
                type="text"
                placeholder="Faculty Phone"
                value={formData.facultyPhone}
                onChange={(e) => setFormData({ ...formData, facultyPhone: e.target.value })}
                className="p-2 border border-slate-300 rounded-md bg-white text-xs"
              />
            </div>
          </div>

          {formData.organizationType === 'TEMPORARY_TEAM' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Validity Expiration Date (for temporary committees)
              </label>
              <input
                type="date"
                value={formData.validUntil}
                onChange={(e) => setFormData({ ...formData, validUntil: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
              />
            </div>
          )}

          <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={modalLoading}>
              {editingClub ? 'Update Organization' : 'Create Organization'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manage Club Heads Modal (EN-F002) */}
      <Modal
        isOpen={!!headModalClub}
        onClose={() => setHeadModalClub(null)}
        title={`Appoint Club Heads — ${headModalClub?.name || 'Club'}`}
      >
        <div className="space-y-4 text-xs">
          {headMessage.text && (
            <div
              className={`p-3 rounded-lg border font-medium ${
                headMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-academic-error'
              }`}
            >
              {headMessage.text}
            </div>
          )}

          <p className="text-slate-500 leading-relaxed">
            Appointed Club Heads can create event proposals for this organization, invite organizing team members, and manage events without full institutional admin access.
          </p>

          {/* Appoint Form */}
          <form onSubmit={handleAppointHead} className="flex gap-2">
            <input
              type="email"
              required
              placeholder="Verified Student Email (e.g. lead@kiet.edu)"
              value={appointEmail}
              onChange={(e) => setAppointEmail(e.target.value)}
              className="flex-grow p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
            <Button type="submit" size="sm" loading={headLoading}>
              Appoint
            </Button>
          </form>

          {/* Current Heads List */}
          <div>
            <span className="font-bold text-slate-800 block mb-2">Current Club Heads</span>
            {headModalClub?.heads && headModalClub.heads.length > 0 ? (
              <div className="space-y-2">
                {headModalClub.heads.map((head) => (
                  <div
                    key={head._id}
                    className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{head.fullName}</div>
                      <div className="text-[11px] text-slate-500">{head.email} • {head.department}</div>
                    </div>
                    <button
                      onClick={() => handleRevokeHead(head._id)}
                      disabled={headLoading}
                      className="p-1.5 text-slate-400 hover:text-academic-error rounded hover:bg-slate-200"
                      title="Revoke Club Head role"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400 italic">No Club Heads currently appointed for this organization.</p>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
