import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Shield,
  Mail,
  UserPlus,
  Calendar,
  Trash2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Building,
  PlusCircle,
  BarChart3
} from 'lucide-react';
import api from '../../services/api.js';
import { Button } from '../../components/common/Button.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const ClubHeadDashboard = () => {
  const [myClubs, setMyClubs] = useState([]);
  const [selectedClub, setSelectedClub] = useState(null);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [clubEvents, setClubEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('MEMBERS'); // 'MEMBERS' | 'INVITATIONS' | 'EVENTS'

  // Invite Modal State (EN-F006)
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('ORGANIZER');
  const [inviteDesignation, setInviteDesignation] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteMessage, setInviteMessage] = useState({ type: '', text: '' });

  const fetchMyClubs = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/clubs/my');
      setMyClubs(data.data || []);
      if (data.data?.length > 0 && !selectedClub) {
        setSelectedClub(data.data[0].club);
      }
    } catch (err) {
      console.error('Failed to load user clubs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyClubs();
  }, []);

  useEffect(() => {
    if (!selectedClub) return;

    const fetchClubData = async () => {
      try {
        const [membersRes, invitesRes, eventsRes] = await Promise.all([
          api.get(`/clubs/${selectedClub._id}/members`),
          api.get(`/invitations/club/${selectedClub._id}`),
          api.get(`/events?limit=50`)
        ]);
        setMembers(membersRes.data?.data || []);
        setInvitations(invitesRes.data?.data || []);
        // Filter events belonging to this club
        const evts = (eventsRes.data?.data || []).filter(
          (e) => e.clubRef?._id === selectedClub._id || e.clubRef === selectedClub._id
        );
        setClubEvents(evts);
      } catch (err) {
        console.error('Failed to load club details:', err);
      }
    };

    fetchClubData();
  }, [selectedClub]);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail || inviteLoading) return;

    setInviteLoading(true);
    setInviteMessage({ type: '', text: '' });

    try {
      const { data } = await api.post('/invitations', {
        clubId: selectedClub._id,
        email: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
        designation: inviteDesignation.trim() || undefined
      });
      setInviteMessage({ type: 'success', text: data.message });
      setInviteEmail('');
      setInviteDesignation('');

      // Refresh invitations
      const res = await api.get(`/invitations/club/${selectedClub._id}`);
      setInvitations(res.data?.data || []);
    } catch (err) {
      setInviteMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to issue invitation.'
      });
    } finally {
      setInviteLoading(false);
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    if (!window.confirm('Cancel this pending invitation?')) return;
    try {
      await api.delete(`/invitations/${invitationId}`);
      setInvitations((prev) => prev.filter((i) => i._id !== invitationId));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel invitation.');
    }
  };

  if (loading) {
    return (
      <div className="p-8 max-w-7xl mx-auto space-y-4">
        <div className="h-10 bg-slate-200 rounded-xl w-1/3 animate-pulse" />
        <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (myClubs.length === 0) {
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <EmptyState
          icon={Building}
          title="No Club Head assignments"
          description="You are not currently appointed as a Club Head or Core Lead for any campus organization. Please contact your college administrator to be assigned leadership privileges."
        />
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Bar with Club Selector (EN-F003) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Club Leadership & Team Hub
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-900 uppercase">
              Club Head
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Delegate event responsibilities, recruit organizing team members, and oversee club events.
          </p>
        </div>

        <div className="flex items-center space-x-3 w-full sm:w-auto">
          {/* Club Context Selector */}
          {myClubs.length > 1 && (
            <select
              value={selectedClub?._id}
              onChange={(e) => {
                const found = myClubs.find((c) => c.club._id === e.target.value);
                if (found) setSelectedClub(found.club);
              }}
              className="text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white text-slate-800"
            >
              {myClubs.map((mc) => (
                <option key={mc.club._id} value={mc.club._id}>
                  {mc.club.name} ({mc.role.replace('_', ' ')})
                </option>
              ))}
            </select>
          )}

          <Button
            variant="primary"
            size="sm"
            icon={UserPlus}
            onClick={() => {
              setIsInviteOpen(true);
              setInviteMessage({ type: '', text: '' });
            }}
          >
            Invite Member
          </Button>
        </div>
      </div>

      {/* Selected Club Identity Card (EN-F003) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 rounded-2xl bg-academic-navy text-white flex items-center justify-center font-black text-xl flex-shrink-0 shadow-xs">
            {selectedClub?.name?.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-lg font-bold text-slate-900">{selectedClub?.name}</h2>
              <Badge variant="success">{selectedClub?.organizationType?.replace('_', ' ')}</Badge>
            </div>
            <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{selectedClub?.description}</p>
            <div className="text-[11px] text-slate-400 mt-1">
              Scope: {selectedClub?.scope} {selectedClub?.department && `• ${selectedClub?.department}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-center border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-6 w-full md:w-auto justify-around">
          <div>
            <div className="text-lg font-black text-slate-900">{members.length}</div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Active Team</div>
          </div>
          <div>
            <div className="text-lg font-black text-slate-900">
              {invitations.filter((i) => i.status === 'PENDING').length}
            </div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Pending Invites</div>
          </div>
          <div>
            <div className="text-lg font-black text-slate-900">{clubEvents.length}</div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Club Events</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-slate-200 text-xs">
        {[
          { id: 'MEMBERS', label: `Active Team (${members.length})`, icon: Users },
          {
            id: 'INVITATIONS',
            label: `Pending Invitations (${invitations.filter((i) => i.status === 'PENDING').length})`,
            icon: Mail
          },
          { id: 'EVENTS', label: `Club Events (${clubEvents.length})`, icon: Calendar }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 px-3 font-bold border-b-2 transition-colors flex items-center space-x-1.5 ${
                isActive
                  ? 'border-academic-navy text-academic-navy'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Active Team Members */}
      {activeTab === 'MEMBERS' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {members.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                  <tr>
                    <th className="px-5 py-3">Member</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Role / Responsibility</th>
                    <th className="px-5 py-3">Designation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => (
                    <tr key={m._id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3.5 font-bold text-slate-900">{m.userId?.fullName}</td>
                      <td className="px-5 py-3.5">{m.userId?.email}</td>
                      <td className="px-5 py-3.5">{m.userId?.department || 'General'}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            m.role === 'CLUB_HEAD'
                              ? 'bg-amber-100 text-amber-900'
                              : m.role === 'VOLUNTEER'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-blue-100 text-blue-900'
                          }`}
                        >
                          {m.role?.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-slate-800">{m.designation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Users}
              title="No active team members"
              description="Use the Invite Member button above to recruit students to this organizing team."
            />
          )}
        </div>
      )}

      {/* Tab 2: Pending Invitations */}
      {activeTab === 'INVITATIONS' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {invitations.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                  <tr>
                    <th className="px-5 py-3">Invited Email</th>
                    <th className="px-5 py-3">Assigned Role</th>
                    <th className="px-5 py-3">Designation</th>
                    <th className="px-5 py-3">Sent On</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invitations.map((inv) => (
                    <tr key={inv._id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-slate-900">{inv.invitedEmail}</td>
                      <td className="px-5 py-3.5">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                          {inv.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">{inv.designation}</td>
                      <td className="px-5 py-3.5">
                        {new Date(inv.createdAt).toLocaleDateString('en-IN', {
                          month: 'short',
                          day: 'numeric'
                        })}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge
                          variant={
                            inv.status === 'ACCEPTED'
                              ? 'success'
                              : inv.status === 'PENDING'
                              ? 'warning'
                              : 'danger'
                          }
                        >
                          {inv.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {inv.status === 'PENDING' && (
                          <button
                            onClick={() => handleRevokeInvite(inv._id)}
                            className="text-academic-error hover:underline font-semibold text-[11px]"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Mail}
              title="No invitations issued"
              description="Pending student invitations to join this team will appear here."
            />
          )}
        </div>
      )}

      {/* Tab 3: Club Events */}
      {activeTab === 'EVENTS' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500">Events organized by {selectedClub?.name}</span>
            <Link
              to="/organizer/events/new"
              className="inline-flex items-center space-x-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-academic-navy text-white hover:bg-slate-800"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Submit Event Proposal</span>
            </Link>
          </div>

          {clubEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {clubEvents.map((evt) => (
                <div
                  key={evt._id}
                  className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex justify-between items-start"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                      {evt.category} • {evt.venueRef?.name}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">{evt.title}</h3>
                    <p className="text-xs text-slate-500">
                      {new Date(evt.startDate).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })}
                    </p>
                  </div>
                  <Badge
                    variant={
                      evt.status === 'APPROVED'
                        ? 'success'
                        : evt.status === 'PENDING_APPROVAL'
                        ? 'warning'
                        : evt.status === 'REJECTED'
                        ? 'danger'
                        : 'neutral'
                    }
                  >
                    {evt.status?.replace('_', ' ')}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Calendar}
              title="No events submitted"
              description="This organizing team hasn't proposed any campus events yet."
            />
          )}
        </div>
      )}

      {/* Invite Member Modal (EN-F006) */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title={`Invite Team Member — ${selectedClub?.name || 'Club'}`}
      >
        <form onSubmit={handleSendInvite} className="space-y-4 text-xs">
          {inviteMessage.text && (
            <div
              className={`p-3 rounded-lg border font-medium ${
                inviteMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-academic-error'
              }`}
            >
              {inviteMessage.text}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Student College Email *</label>
            <input
              type="email"
              required
              placeholder="student.roll@kiet.edu"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Responsibility / Permission Scope *</label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none bg-white"
            >
              <option value="ORGANIZER">Organizing Lead (Can create proposals & manage club events)</option>
              <option value="VOLUNTEER">Attendance Volunteer (Gate QR scanner & manual check-in only)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Designation Title (Optional)</label>
            <input
              type="text"
              placeholder={inviteRole === 'VOLUNTEER' ? 'e.g., Gate 1 Scanner Lead' : 'e.g., Technical Coordinator'}
              value={inviteDesignation}
              onChange={(e) => setInviteDesignation(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>

          <p className="text-[11px] text-slate-400">
            A single-use invitation will be emailed to the student and delivered to their dashboard. Invitations expire in 48 hours.
          </p>

          <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={() => setIsInviteOpen(false)}>
              Close
            </Button>
            <Button type="submit" size="sm" loading={inviteLoading}>
              Dispatch Invitation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
