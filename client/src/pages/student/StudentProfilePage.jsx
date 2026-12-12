import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { User, Lock, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCampusConfig } from '../../context/ConfigContext.jsx';
import { Button } from '../../components/common/Button.jsx';

export const StudentProfilePage = () => {
  const { user, refreshUser, logout } = useAuth();
  const { campusConfig } = useCampusConfig();

  const [formData, setFormData] = useState({
    fullName: user?.fullName || '',
    phoneNumber: user?.phoneNumber || '',
    universityRollNo: user?.universityRollNo || '',
    department: user?.department || '',
    year: user?.year || '',
    section: user?.section || ''
  });

  useEffect(() => {
    if (user) {
      setFormData({
        fullName: user.fullName || '',
        phoneNumber: user.phoneNumber || '',
        universityRollNo: user.universityRollNo || '',
        department: user.department || '',
        year: user.year || '',
        section: user.section || ''
      });
    }
  }, [user]);

  const [profileStatus, setProfileStatus] = useState({ type: '', msg: '' });
  const [profileLoading, setProfileLoading] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState({ type: '', msg: '' });
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Pending Invitations (EN-F006, EN-F009)
  const [invitations, setInvitations] = useState([]);
  const [resolvingInvite, setResolvingInvite] = useState(null);

  useEffect(() => {
    const fetchInvitations = async () => {
      try {
        const { data } = await api.get('/invitations/my');
        setInvitations(data.data || []);
      } catch {
        // Non-critical
      }
    };
    fetchInvitations();
  }, []);

  const handleAcceptInvite = async (invId) => {
    setResolvingInvite(invId);
    try {
      await api.post(`/invitations/${invId}/accept`);
      setInvitations((prev) => prev.filter((i) => i._id !== invId));
      await refreshUser();
      alert('Invitation accepted! Organizing permissions have been activated on your account.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to accept invitation.');
    } finally {
      setResolvingInvite(null);
    }
  };

  const handleDeclineInvite = async (invId) => {
    setResolvingInvite(invId);
    try {
      await api.post(`/invitations/${invId}/decline`);
      setInvitations((prev) => prev.filter((i) => i._id !== invId));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to decline invitation.');
    } finally {
      setResolvingInvite(null);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileLoading(true);
    setProfileStatus({ type: '', msg: '' });

    try {
      await api.put('/users/profile', {
        fullName: formData.fullName.trim(),
        phoneNumber: formData.phoneNumber.replace(/\s+/g, '').trim(),
        year: formData.year ? Number(formData.year) : undefined,
        section: formData.section ? formData.section.trim().toUpperCase() : undefined,
        ...(!user?.universityRollNo && formData.universityRollNo
          ? { universityRollNo: formData.universityRollNo.trim().toUpperCase() }
          : {})
      });
      await refreshUser();
      setProfileStatus({ type: 'success', msg: 'Profile updated successfully.' });
    } catch (err) {
      setProfileStatus({ type: 'error', msg: err.response?.data?.message || 'Failed to update profile.' });
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordStatus({ type: 'error', msg: 'New passwords do not match.' });
      return;
    }

    setPasswordLoading(true);
    setPasswordStatus({ type: '', msg: '' });

    try {
      const { data } = await api.put('/auth/change-password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword
      });
      setPasswordStatus({ type: 'success', msg: data.message || 'Password changed. Logging out active sessions...' });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => logout(), 2000);
    } catch (err) {
      setPasswordStatus({ type: 'error', msg: err.response?.data?.message || 'Failed to change password.' });
    } finally {
      setPasswordLoading(false);
    }
  };

  const yearOptions = campusConfig.academicYears || [1, 2, 3, 4];
  const sectionOptions = campusConfig.sections || ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <div className="p-6 sm:p-8 max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Account &amp; Profile Settings</h1>
        <p className="text-xs text-slate-500 mt-1">Manage personal contact details and account security.</p>
      </div>

      {user && !user.universityRollNo && user.role === 'Student' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center space-x-2.5">
          <AlertTriangle className="w-5 h-5 text-academic-warning flex-shrink-0" />
          <span>
            Please complete your University Roll Number below to unlock event registration. Once saved, roll number becomes immutable.
          </span>
        </div>
      )}

      {/* Team Membership Invitations (EN-F006, EN-F009) */}
      {invitations.length > 0 && (
        <div className="p-5 rounded-2xl bg-blue-50 border border-blue-200 space-y-3">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-academic-blue animate-pulse" />
            <h2 className="text-sm font-bold text-slate-900">
              Pending Team Membership Invitations ({invitations.length})
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            You have been invited to join the following organizing committees or volunteer teams:
          </p>
          <div className="space-y-2.5 pt-1">
            {invitations.map((inv) => (
              <div
                key={inv._id}
                className="p-3.5 bg-white rounded-xl border border-blue-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-2xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-xs text-slate-900">{inv.clubId?.name}</span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-900">
                      {inv.role?.replace('_', ' ')}{inv.designation ? ` · ${inv.designation}` : ''}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Invited by {inv.invitedBy?.fullName} • Invite expires{' '}
                    {inv.expiresAt ? new Date(inv.expiresAt).toLocaleDateString('en-IN') : 'in 48 hours'}
                    {inv.membershipExpiresAt && ` • Membership valid until ${new Date(inv.membershipExpiresAt).toLocaleDateString('en-IN')}`}
                  </div>
                </div>

                <div className="flex items-center space-x-2 self-end sm:self-auto">
                  <button
                    disabled={resolvingInvite === inv._id}
                    onClick={() => handleDeclineInvite(inv._id)}
                    className="px-2.5 py-1 rounded text-slate-500 hover:text-slate-800 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50"
                  >
                    Decline
                  </button>
                  <Button
                    size="sm"
                    loading={resolvingInvite === inv._id}
                    onClick={() => handleAcceptInvite(inv._id)}
                  >
                    Accept &amp; Join
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Club & Organizing Team Memberships (QA-017) */}
      {(user?.capabilities?.clubMemberships?.length || 0) > 0 && (
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              My Clubs &amp; Organizing Roles ({user.capabilities.clubMemberships.length})
            </h2>
            <span className="text-[11px] text-slate-500">Student capabilities remain active</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {user.capabilities.clubMemberships.map((m) => (
              <div
                key={`${m.clubId}-${m.role}`}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-3"
              >
                {m.clubLogoUrl ? (
                  <img
                    src={m.clubLogoUrl}
                    alt={m.clubName}
                    className="w-9 h-9 rounded-lg object-cover border border-slate-200 bg-white flex-shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-academic-navy text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                    {m.clubName?.charAt(0)?.toUpperCase() || 'C'}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs text-slate-900 truncate">{m.clubName}</div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {m.role?.replace('_', ' ')}{m.designation ? ` · ${m.designation}` : ''}
                  </div>
                  {m.expiresAt && (
                    <div className="text-[10px] text-amber-800 mt-0.5">
                      Valid until {new Date(m.expiresAt).toLocaleDateString('en-IN')}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Profile Details Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center space-x-2">
            <User className="w-4 h-4 text-academic-blue" />
            <span>Academic Identity</span>
          </h2>

          {profileStatus.msg && (
            <div
              className={`p-3 rounded-lg text-xs ${
                profileStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-academic-error border border-red-200'
              }`}
            >
              {profileStatus.msg}
            </div>
          )}

          <form onSubmit={handleProfileSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Full Name</label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Registered Email (Immutable)</label>
              <input
                type="text"
                disabled
                value={user?.email || ''}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Roll Number {!user?.universityRollNo && user?.role === 'Student' ? '*' : '(Immutable)'}
                </label>
                <input
                  type="text"
                  disabled={Boolean(user?.universityRollNo) || user?.role === 'Admin'}
                  required={!user?.universityRollNo && user?.role === 'Student'}
                  value={formData.universityRollNo}
                  onChange={(e) => setFormData({ ...formData, universityRollNo: e.target.value })}
                  placeholder="6-20 alphanumeric"
                  className={`w-full px-3 py-2 rounded-lg border font-mono uppercase ${
                    user?.universityRollNo || user?.role === 'Admin'
                      ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                      : 'border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue'
                  }`}
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Department</label>
                <input
                  type="text"
                  disabled
                  value={user?.department || ''}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Phone (10 digits)</label>
                <input
                  type="tel"
                  required
                  value={formData.phoneNumber}
                  onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Academic Year</label>
                <select
                  value={formData.year}
                  onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                  className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue"
                >
                  <option value="">Select Year</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>Year {y}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Section</label>
                <select
                  value={formData.section}
                  onChange={(e) => setFormData({ ...formData, section: e.target.value })}
                  className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-academic-blue"
                >
                  <option value="">Select</option>
                  {sectionOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <Button type="submit" variant="primary" loading={profileLoading} className="w-full mt-2">
              Save Profile Changes
            </Button>
          </form>
        </div>

        {/* Change Password Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
              <Lock className="w-4 h-4 text-academic-blue" />
              <span>Change Account Password</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowPasswords((p) => !p)}
              className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center space-x-1"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showPasswords ? 'Hide' : 'Show'}</span>
            </button>
          </div>

          {passwordStatus.msg && (
            <div
              className={`p-3 rounded-lg text-xs ${
                passwordStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-academic-error border border-red-200'
              }`}
            >
              {passwordStatus.msg}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Current Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">New Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                placeholder="Min 8 chars, mixed case, digit & symbol"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Confirm New Password</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                value={passwords.confirmPassword}
                onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-academic-blue"
              />
            </div>

            <Button type="submit" variant="secondary" loading={passwordLoading} className="w-full mt-2">
              Update Password
            </Button>

            <div className="pt-2 text-center border-t border-slate-100">
              <span className="text-slate-500 text-[11px]">Forgot your current password? </span>
              <Link to="/forgot-password" className="text-academic-blue hover:underline font-semibold text-[11px]">
                Reset via 6-Digit OTP
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
