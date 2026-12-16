import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Mail,
  UserPlus,
  Calendar,
  Building,
  PlusCircle,
  RefreshCw,
  Edit2,
  UserX,
  Sliders
} from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ImageUpload } from '../../components/common/ImageUpload.jsx';

export const ClubHeadDashboard = () => {
  const { user } = useAuth();
  const clubStorageKey = user?._id ? `eventnest_selected_club_${user._id}` : null;
  const [myClubs, setMyClubs] = useState([]);
  const [selectedClub, setSelectedClub] = useState(null);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [clubEvents, setClubEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('MEMBERS');
  const [statusBanner, setStatusBanner] = useState({ type: '', text: '' });

  // Invite Modal State
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('ORGANIZER');
  const [inviteDesignation, setInviteDesignation] = useState('');
  const [inviteExpiry, setInviteExpiry] = useState('');
  const [inviteEventIds, setInviteEventIds] = useState([]);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteMessage, setInviteMessage] = useState({ type: '', text: '' });

  // Edit Member Scope Modal
  const [editingMember, setEditingMember] = useState(null);
  const [memberRole, setMemberRole] = useState('ORGANIZER');
  const [memberDesignation, setMemberDesignation] = useState('');
  const [memberExpiry, setMemberExpiry] = useState('');
  const [memberAssignedEvents, setMemberAssignedEvents] = useState([]);
  const [savingMember, setSavingMember] = useState(false);

  // Edit Club Profile Modal
  const [isEditClubOpen, setIsEditClubOpen] = useState(false);
  const [clubForm, setClubForm] = useState({ description: '', logoUrl: '', logoPublicId: '' });
  const [savingClub, setSavingClub] = useState(false);

  const fetchMyClubs = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/clubs/my');
      const clubList = (data.data || []).filter((item) => item.role === 'CLUB_HEAD');
      setMyClubs(clubList);
      if (clubList.length > 0) {
        const storedId = clubStorageKey ? localStorage.getItem(clubStorageKey) : null;
        setSelectedClub((prev) => {
          const preferredId = prev?._id || storedId;
          const match = preferredId ? clubList.find((c) => c.club._id === preferredId) : null;
          const nextClub = match ? match.club : clubList[0].club;
          if (clubStorageKey && nextClub?._id) {
            localStorage.setItem(clubStorageKey, nextClub._id);
          }
          return nextClub;
        });
      } else {
        setSelectedClub(null);
        if (clubStorageKey) localStorage.removeItem(clubStorageKey);
      }
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.response?.data?.message || 'Failed to load club assignments.' });
    } finally {
      setLoading(false);
    }
  }, [clubStorageKey]);

  useEffect(() => {
    fetchMyClubs();
  }, [fetchMyClubs]);

  const fetchClubData = useCallback(async (clubId) => {
    if (!clubId) return;
    try {
      const [membersRes, invitesRes, eventsRes] = await Promise.all([
        api.get(`/clubs/${clubId}/members`),
        api.get(`/invitations/club/${clubId}`),
        api.get(`/clubs/${clubId}/events`)
      ]);
      setMembers(membersRes.data?.data || []);
      setInvitations(invitesRes.data?.data || []);
      setClubEvents(eventsRes.data?.data || []);
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.response?.data?.message || 'Failed to load club details.' });
    }
  }, []);

  useEffect(() => {
    if (selectedClub?._id) {
      fetchClubData(selectedClub._id);
    }
  }, [selectedClub?._id, fetchClubData]);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail || inviteLoading) return;
    if (['TEMP_ORGANIZER', 'VOLUNTEER'].includes(inviteRole)) {
      if (inviteEventIds.length === 0) {
        setInviteMessage({
          type: 'error',
          text: `${inviteRole === 'VOLUNTEER' ? 'Attendance Volunteer' : 'Temporary Event Organizer'} invitations require at least one assigned event.`
        });
        return;
      }
      if (!inviteExpiry || new Date(inviteExpiry) <= new Date()) {
        setInviteMessage({
          type: 'error',
          text: 'Please provide a valid future membership expiration date.'
        });
        return;
      }
    }

    setInviteLoading(true);
    setInviteMessage({ type: '', text: '' });

    try {
      const { data } = await api.post('/invitations', {
        clubId: selectedClub._id,
        email: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
        designation: inviteDesignation.trim() || undefined,
        assignedEvents: inviteEventIds.length > 0 ? inviteEventIds : undefined,
        membershipExpiresAt: inviteExpiry || undefined
      });
      setInviteMessage({ type: 'success', text: data.message });
      setInviteEmail('');
      setInviteDesignation('');
      setInviteExpiry('');
      setInviteEventIds([]);
      await fetchClubData(selectedClub._id);
    } catch (err) {
      setInviteMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to issue invitation.'
      });
    } finally {
      setInviteLoading(false);
    }
  };

  const handleResendInvite = async (invitationId) => {
    try {
      const { data } = await api.post(`/invitations/${invitationId}/resend`);
      setStatusBanner({ type: 'success', text: data.message });
      await fetchClubData(selectedClub._id);
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.response?.data?.message || 'Failed to resend invitation.' });
    }
  };

  const handleRevokeInvite = async (invitationId) => {
    try {
      await api.delete(`/invitations/${invitationId}`);
      setInvitations((prev) => prev.map((i) => (i._id === invitationId ? { ...i, status: 'REVOKED' } : i)));
      setStatusBanner({ type: 'success', text: 'Invitation revoked.' });
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.response?.data?.message || 'Failed to revoke invitation.' });
    }
  };

  const handleOpenEditMember = (member) => {
    setEditingMember(member);
    setMemberRole(member.role || 'ORGANIZER');
    setMemberDesignation(member.designation || '');
    setMemberExpiry(member.expiresAt ? new Date(member.expiresAt).toISOString().split('T')[0] : '');
    setMemberAssignedEvents((member.assignedEvents || []).map((e) => e._id || e));
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    if (!editingMember) return;
    setSavingMember(true);
    try {
      await api.patch(`/clubs/${selectedClub._id}/members/${editingMember.userId?._id}`, {
        role: memberRole,
        designation: memberDesignation.trim(),
        expiresAt: memberExpiry || null,
        assignedEvents: memberAssignedEvents
      });
      setEditingMember(null);
      setStatusBanner({ type: 'success', text: 'Member scope & assignment updated.' });
      await fetchClubData(selectedClub._id);
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.response?.data?.message || 'Failed to update member.' });
    } finally {
      setSavingMember(false);
    }
  };

  const handleRevokeMember = async (member) => {
    const userId = member.userId?._id;
    if (!userId) return;
    try {
      await api.delete(`/clubs/${selectedClub._id}/members/${userId}`);
      setStatusBanner({ type: 'success', text: `Revoked ${member.userId?.fullName}'s club permissions.` });
      await fetchClubData(selectedClub._id);
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.response?.data?.message || 'Failed to revoke member.' });
    }
  };

  const handleOpenEditClub = () => {
    setClubForm({
      description: selectedClub?.description || '',
      logoUrl: selectedClub?.logoUrl || '',
      logoPublicId: selectedClub?.logoPublicId || ''
    });
    setIsEditClubOpen(true);
  };

  const handleSaveClub = async (e) => {
    e.preventDefault();
    setSavingClub(true);
    try {
      const { data } = await api.put(`/clubs/${selectedClub._id}`, {
        description: clubForm.description.trim(),
        logoUrl: clubForm.logoUrl.trim(),
        logoPublicId: clubForm.logoPublicId || ''
      });
      setSelectedClub(data.data);
      setIsEditClubOpen(false);
      setStatusBanner({ type: 'success', text: 'Club identity & logo updated.' });
      await fetchMyClubs();
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.response?.data?.message || 'Failed to update club.' });
    } finally {
      setSavingClub(false);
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
          description="You are not currently appointed as a Club Head for any active campus organization. Please contact your college administrator."
        />
      </div>
    );
  }

  const approvedCount = clubEvents.filter((e) => ['APPROVED', 'ONGOING', 'COMPLETED'].includes(e.status)).length;
  const totalClubRegistrations = clubEvents.reduce((sum, e) => sum + (e.registeredCount || 0), 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Club Leadership &amp; Team Hub
            </h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-900 uppercase">
              Club Head
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manage club identity, invite team members, assign event scopes, and oversee club proposals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {myClubs.length > 1 && (
            <select
              value={selectedClub?._id}
              onChange={(e) => {
                const found = myClubs.find((c) => c.club._id === e.target.value);
                if (found) {
                  setSelectedClub(found.club);
                  if (clubStorageKey) localStorage.setItem(clubStorageKey, found.club._id);
                }
              }}
              className="text-xs font-semibold p-2 rounded-lg border border-slate-300 bg-white text-slate-800 w-full sm:w-auto max-w-full min-w-0"
            >
              {myClubs.map((mc) => (
                <option key={mc.club._id} value={mc.club._id}>
                  {mc.club.name}
                </option>
              ))}
            </select>
          )}

          <Button variant="outline" size="sm" icon={Edit2} onClick={handleOpenEditClub}>
            Edit Club
          </Button>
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

      {statusBanner.text && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-academic-error'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button onClick={() => setStatusBanner({ type: '', text: '' })} className="font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Selected Club Identity Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          {selectedClub?.logoUrl ? (
            <img
              src={selectedClub.logoUrl}
              alt={selectedClub.name}
              className="w-14 h-14 rounded-2xl object-cover border border-slate-200 flex-shrink-0 bg-white"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-academic-navy text-white flex items-center justify-center font-black text-xl flex-shrink-0">
              {selectedClub?.name?.substring(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{selectedClub?.name}</h2>
              <Badge variant="success">{selectedClub?.organizationType?.replace('_', ' ')}</Badge>
              {selectedClub?.validUntil && (
                <Badge variant="warning">
                  Valid until {new Date(selectedClub.validUntil).toLocaleDateString('en-IN')}
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{selectedClub?.description}</p>
            <div className="text-[11px] text-slate-400 mt-1">
              Scope: {selectedClub?.scope} {selectedClub?.department && `• ${selectedClub?.department}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-5 text-center border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-6 w-full md:w-auto justify-around">
          <div>
            <div className="text-lg font-black text-slate-900">{members.length}</div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Active Team</div>
          </div>
          <div>
            <div className="text-lg font-black text-slate-900">{clubEvents.length}</div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Events ({approvedCount} Live)</div>
          </div>
          <div>
            <div className="text-lg font-black text-slate-900">{totalClubRegistrations}</div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase">Registrations</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-slate-200 text-xs">
        {[
          { id: 'MEMBERS', label: `Active Team (${members.length})`, icon: Users },
          {
            id: 'INVITATIONS',
            label: `Invitations (${invitations.filter((i) => i.status === 'PENDING').length} Pending)`,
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
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Role / Scope</th>
                    <th className="px-5 py-3">Designation &amp; Expiry</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => (
                    <tr key={m._id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{m.userId?.fullName}</div>
                        <div className="text-[11px] text-slate-400">{m.userId?.email}</div>
                      </td>
                      <td className="px-5 py-3.5">{m.userId?.department || 'General'}</td>
                      <td className="px-5 py-3.5 space-y-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            m.role === 'CLUB_HEAD'
                              ? 'bg-amber-100 text-amber-900'
                              : m.role === 'VOLUNTEER'
                              ? 'bg-emerald-100 text-emerald-900'
                              : m.role === 'TEMP_ORGANIZER'
                              ? 'bg-purple-100 text-purple-900'
                              : 'bg-blue-100 text-blue-900'
                          }`}
                        >
                          {m.role?.replace('_', ' ')}
                        </span>
                        {m.assignedEvents?.length > 0 && (
                          <div className="text-[10px] text-slate-500">
                            Scoped to {m.assignedEvents.length} event{m.assignedEvents.length === 1 ? '' : 's'}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-800">{m.designation}</div>
                        {m.expiresAt && (
                          <div className="text-[10px] text-amber-700">
                            Expires: {new Date(m.expiresAt).toLocaleDateString('en-IN')}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2">
                        {m.role !== 'CLUB_HEAD' && (
                          <>
                            <button
                              onClick={() => handleOpenEditMember(m)}
                              title="Edit scope & expiry"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold text-[11px]"
                            >
                              <Sliders className="w-3 h-3" />
                              <span>Scope</span>
                            </button>
                            <button
                              onClick={() => handleRevokeMember(m)}
                              title="Revoke access"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 text-academic-error hover:bg-red-50 font-semibold text-[11px]"
                            >
                              <UserX className="w-3 h-3" />
                              <span>Revoke</span>
                            </button>
                          </>
                        )}
                      </td>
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

      {/* Tab 2: Invitations */}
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
                    <th className="px-5 py-3 text-right">Actions</th>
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
                      <td className="px-5 py-3.5 text-right space-x-2">
                        {['PENDING', 'EXPIRED'].includes(inv.status) && (
                          <button
                            onClick={() => handleResendInvite(inv._id)}
                            className="inline-flex items-center gap-1 text-academic-blue hover:underline font-semibold text-[11px]"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Resend</span>
                          </button>
                        )}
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
              description="Pending and historical invitations for this team will appear here."
            />
          )}
        </div>
      )}

      {/* Tab 3: Club Events */}
      {activeTab === 'EVENTS' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500">All proposals &amp; live events organized by {selectedClub?.name}</span>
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
                  className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex justify-between items-start gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      {evt.category} • {evt.venueRef?.name}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 truncate">{evt.title}</h3>
                    <p className="text-xs text-slate-500">
                      {new Date(evt.startDate).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })} · {evt.registeredCount || 0} / {evt.maxCapacity} seats
                    </p>
                    <div className="pt-1 flex gap-3 text-[11px] font-semibold">
                      <Link to={`/organizer/events/${evt._id}/edit`} className="text-academic-blue hover:underline">
                        Edit / Media
                      </Link>
                      <Link to={`/organizer/events/${evt._id}/roster`} className="text-slate-700 hover:underline">
                        Roster
                      </Link>
                      <Link to={`/organizer/events/${evt._id}/scanner`} className="text-emerald-700 hover:underline">
                        Scanner
                      </Link>
                    </div>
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

      {/* Invite Member Modal */}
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
              placeholder="student@kiet.edu"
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
              <option value="ORGANIZER">Club Organizer (Create proposals &amp; manage club events)</option>
              <option value="TEMP_ORGANIZER">Temporary Event Organizer (Time-bound event scope)</option>
              <option value="VOLUNTEER">Attendance Volunteer (Gate QR scanner &amp; check-in only)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation Title (Optional)</label>
              <input
                type="text"
                placeholder={inviteRole === 'VOLUNTEER' ? 'e.g. Gate Scanner' : 'e.g. Event Coordinator'}
                value={inviteDesignation}
                onChange={(e) => setInviteDesignation(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {['TEMP_ORGANIZER', 'VOLUNTEER'].includes(inviteRole)
                  ? 'Membership Expiry * (Required)'
                  : 'Membership Expiry (Optional)'}
              </label>
              <input
                type="date"
                required={['TEMP_ORGANIZER', 'VOLUNTEER'].includes(inviteRole)}
                value={inviteExpiry}
                onChange={(e) => setInviteExpiry(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {['TEMP_ORGANIZER', 'VOLUNTEER'].includes(inviteRole) &&
            clubEvents.filter((e) => !['COMPLETED', 'CANCELLED'].includes(e.effectiveStatus || e.status) && (!e.endDate || new Date(e.endDate) >= new Date())).length === 0 && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
              This organization has no active or upcoming events available for operational assignment. Create or schedule an event first before inviting a{' '}
              {inviteRole === 'VOLUNTEER' ? 'Attendance Volunteer' : 'Temporary Event Organizer'}.
            </div>
          )}

          {clubEvents.filter((e) => !['COMPLETED', 'CANCELLED'].includes(e.effectiveStatus || e.status) && (!e.endDate || new Date(e.endDate) >= new Date())).length > 0 && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {['TEMP_ORGANIZER', 'VOLUNTEER'].includes(inviteRole)
                  ? 'Assigned Events * (Select at least 1 active/upcoming event)'
                  : 'Restrict to Specific Events (Optional — leave empty for all club events)'}
              </label>
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1.5 bg-slate-50">
                {clubEvents
                  .filter((e) => !['COMPLETED', 'CANCELLED'].includes(e.effectiveStatus || e.status) && (!e.endDate || new Date(e.endDate) >= new Date()))
                  .map((evt) => {
                    const eff = (evt.effectiveStatus || evt.status || 'UPCOMING').replace('_', ' ');
                    const dateStr = evt.startDate
                      ? new Date(evt.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                      : '';
                    return (
                      <label key={evt._id} className="flex items-center justify-between gap-2 cursor-pointer text-[11px]">
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={inviteEventIds.includes(evt._id)}
                            onChange={(e) => {
                              if (e.target.checked) setInviteEventIds((prev) => [...prev, evt._id]);
                              else setInviteEventIds((prev) => prev.filter((id) => id !== evt._id));
                            }}
                          />
                          <span className="truncate font-medium text-slate-800">{evt.title}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 whitespace-nowrap flex-shrink-0">
                          {dateStr} · {eff}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-400">
            Single-use invitation expires in 48 hours. Existing student capabilities remain preserved.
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

      {/* Edit Member Scope Modal */}
      <Modal
        isOpen={!!editingMember}
        onClose={() => setEditingMember(null)}
        title={`Manage Member Scope — ${editingMember?.userId?.fullName || ''}`}
      >
        <form onSubmit={handleSaveMember} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Role</label>
            <select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-lg bg-white"
            >
              <option value="ORGANIZER">Club Organizer</option>
              <option value="TEMP_ORGANIZER">Temporary Event Organizer</option>
              <option value="VOLUNTEER">Attendance Volunteer</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation</label>
              <input
                type="text"
                value={memberDesignation}
                onChange={(e) => setMemberDesignation(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Access Expires On</label>
              <input
                type="date"
                value={memberExpiry}
                onChange={(e) => setMemberExpiry(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {clubEvents.length > 0 && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Event-Specific Assignments (leave unchecked for club-wide)
              </label>
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1.5 bg-slate-50">
                {clubEvents
                  .filter((evt) => {
                    const isInactive = ['COMPLETED', 'CANCELLED'].includes(evt.effectiveStatus || evt.status) || (evt.endDate && new Date(evt.endDate) < new Date());
                    return !isInactive || memberAssignedEvents.includes(evt._id);
                  })
                  .map((evt) => {
                    const eff = (evt.effectiveStatus || evt.status || 'UPCOMING').replace('_', ' ');
                    const dateStr = evt.startDate
                      ? new Date(evt.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                      : '';
                    return (
                      <label key={evt._id} className="flex items-center justify-between gap-2 cursor-pointer text-[11px]">
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={memberAssignedEvents.includes(evt._id)}
                            onChange={(e) => {
                              if (e.target.checked) setMemberAssignedEvents((prev) => [...prev, evt._id]);
                              else setMemberAssignedEvents((prev) => prev.filter((id) => id !== evt._id));
                            }}
                          />
                          <span className="truncate font-medium text-slate-800">{evt.title}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 whitespace-nowrap flex-shrink-0">
                          {dateStr} · {eff}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={() => setEditingMember(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingMember}>
              Save Assignment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Club Profile Modal */}
      <Modal
        isOpen={isEditClubOpen}
        onClose={() => setIsEditClubOpen(false)}
        title={`Edit Club Profile — ${selectedClub?.name || ''}`}
      >
        <form onSubmit={handleSaveClub} className="space-y-4 text-xs">
          <ImageUpload
            label="Club Logo"
            value={clubForm.logoUrl}
            publicId={clubForm.logoPublicId}
            uploadContext={{ clubId: selectedClub?._id }}
            onChange={(url, publicId) =>
              setClubForm((prev) => ({ ...prev, logoUrl: url, logoPublicId: publicId || '' }))
            }
            type="club-logo"
            maxSizeMB={2}
          />
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Club Description</label>
            <textarea
              rows={4}
              required
              value={clubForm.description}
              onChange={(e) => setClubForm((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full p-2.5 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={() => setIsEditClubOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingClub}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
