import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  AlertCircle,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCampusConfig } from '../../context/ConfigContext.jsx';

export const UserManagementPage = () => {
  const { user: currentAdmin } = useAuth();
  const { campusConfig } = useCampusConfig();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [effectiveRoleFilter, setEffectiveRoleFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [incompleteAcademicOnly, setIncompleteAcademicOnly] = useState(false);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });

  // Modal actions
  const [targetUser, setTargetUser] = useState(null);
  const [actionType, setActionType] = useState(null); // 'ROLE_CHANGE', 'STATUS_TOGGLE', or 'ACADEMIC_EDIT'
  const [newRole, setNewRole] = useState('Organizer');
  const [suspensionReason, setSuspensionReason] = useState('');
  const [academicForm, setAcademicForm] = useState({
    course: '',
    department: '',
    year: '',
    section: '',
    universityRollNo: '',
    reason: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const fetchUsers = async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('page', page);
      params.append('limit', 12);
      if (search.trim()) params.append('search', search.trim());
      if (roleFilter !== 'ALL') params.append('role', roleFilter);
      if (effectiveRoleFilter !== 'ALL') params.append('effectiveRole', effectiveRoleFilter);
      if (departmentFilter !== 'ALL') params.append('department', departmentFilter);
      if (incompleteAcademicOnly) params.append('incompleteAcademic', 'true');

      const { data } = await api.get(`/admin/users?${params.toString()}`);
      setUsers(data.data);
      setPagination(data.pagination);
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers(1);
  }, [roleFilter, effectiveRoleFilter, departmentFilter, incompleteAcademicOnly]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchUsers(1);
  };

  const handleOpenRoleModal = (u) => {
    setTargetUser(u);
    setActionType('ROLE_CHANGE');
    setNewRole(u.role === 'Student' ? 'Organizer' : 'Student');
    setErrorMsg(null);
  };

  const handleOpenStatusModal = (u) => {
    setTargetUser(u);
    setActionType('STATUS_TOGGLE');
    setSuspensionReason('');
    setErrorMsg(null);
  };

  const handleOpenAcademicModal = (u) => {
    setTargetUser(u);
    setActionType('ACADEMIC_EDIT');
    setAcademicForm({
      course: u.course || '',
      department: u.department || '',
      year: u.year ? String(u.year) : '',
      section: u.section || '',
      universityRollNo: u.universityRollNo || '',
      reason: ''
    });
    setErrorMsg(null);
  };

  const handleCloseModal = () => {
    setTargetUser(null);
    setActionType(null);
    setSuspensionReason('');
    setErrorMsg(null);
  };

  const handleConfirmRoleChange = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.patch(`/admin/users/${targetUser._id}/role`, { role: newRole });
      setSuccessMsg(`Updated ${targetUser.fullName}'s role to ${newRole}.`);
      handleCloseModal();
      fetchUsers(pagination.currentPage);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update user role.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (targetUser.isActive && !suspensionReason.trim()) {
      setErrorMsg('A suspension reason is required before suspending an account.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payload = { isActive: !targetUser.isActive };
      if (targetUser.isActive) {
        payload.reason = suspensionReason.trim();
      }
      await api.patch(`/admin/users/${targetUser._id}/status`, payload);
      setSuccessMsg(`User ${targetUser.fullName} has been ${!targetUser.isActive ? 'reactivated' : 'suspended'}.`);
      handleCloseModal();
      fetchUsers(pagination.currentPage);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update account status.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAcademicUpdate = async () => {
    if (!academicForm.reason.trim()) {
      setErrorMsg('An administrative reason is required for academic profile updates.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.patch(`/admin/users/${targetUser._id}/academic`, {
        course: academicForm.course.trim() || undefined,
        department: academicForm.department.trim() || undefined,
        year: academicForm.year ? Number(academicForm.year) : undefined,
        section: academicForm.section.trim().toUpperCase() || undefined,
        universityRollNo: academicForm.universityRollNo.trim().toUpperCase() || undefined,
        reason: academicForm.reason.trim()
      });
      setSuccessMsg(`Updated academic profile for ${targetUser.fullName}.`);
      handleCloseModal();
      fetchUsers(pagination.currentPage);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update academic profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-academic-navy flex items-center gap-2">
          <Users className="w-6 h-6 text-academic-blue" />
          Campus Directory & Role Governance
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage student privileges, authorize event organizers, and suspend inactive accounts with immediate session revocation.
        </p>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-academic-success rounded-lg flex items-center justify-between text-sm">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-xs font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex gap-2 w-full md:w-96">
          <div className="relative flex-grow">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, roll no, or email..."
              className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-academic-blue focus:outline-none"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap gap-3 w-full md:w-auto">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="text-xs py-2 px-3 border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none"
          >
            <option value="ALL">All Base Roles</option>
            <option value="Student">Student</option>
            <option value="Organizer">Organizer</option>
            <option value="Admin">Admin</option>
          </select>

          <select
            value={effectiveRoleFilter}
            onChange={(e) => setEffectiveRoleFilter(e.target.value)}
            className="text-xs py-2 px-3 border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none"
          >
            <option value="ALL">All Club Roles</option>
            <option value="CLUB_HEAD">Club Head</option>
            <option value="ORGANIZER">Club Organizer</option>
            <option value="TEMP_ORGANIZER">Temp Event Organizer</option>
            <option value="VOLUNTEER">Attendance Volunteer</option>
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="text-xs py-2 px-3 border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none"
          >
            <option value="ALL">All Departments</option>
            {[...(campusConfig.departments || []), 'Administration']
              .filter((v, i, arr) => arr.indexOf(v) === i)
              .map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 px-3 py-2 border border-slate-300 rounded-lg bg-white cursor-pointer">
            <input
              type="checkbox"
              checked={incompleteAcademicOnly}
              onChange={(e) => setIncompleteAcademicOnly(e.target.checked)}
              className="rounded border-slate-300 text-academic-blue"
            />
            Incomplete Academic
          </label>
        </div>
      </div>

      {/* User Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No campus users matching the query were found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Member Identity</th>
                  <th className="py-3 px-4">College Roll No</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Administrative Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u._id === currentAdmin?._id;
                  const isTargetAdmin = u.role === 'Admin';

                  return (
                    <tr key={u._id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{u.fullName}</div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">{u.universityRollNo}</td>
                      <td className="py-3 px-4">{u.department}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1 items-center">
                          <Badge variant={u.role === 'Admin' ? 'navy' : u.role === 'Organizer' ? 'primary' : 'default'}>
                            {u.role}
                          </Badge>
                          {(u.clubMemberships || []).map((m) => (
                            <span
                              key={`${u._id}-${m.clubId}-${m.role}`}
                              title={m.designation ? `${m.clubName} (${m.designation})` : m.clubName}
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200"
                            >
                              {m.role.replace('_', ' ')} · {m.clubName}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {u.isEmailVerified ? (
                          <Badge variant="success">Verified</Badge>
                        ) : (
                          <Badge variant="warning">Unverified</Badge>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {u.isActive ? (
                          <span className="text-academic-success font-semibold flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-academic-success" /> Active
                          </span>
                        ) : (
                          <span className="text-academic-error font-semibold flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-academic-error" /> Suspended
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isSelf || isTargetAdmin ? (
                          <span className="text-[11px] text-slate-400 italic">Protected</span>
                        ) : (
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenAcademicModal(u)}
                            >
                              Edit Academic
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenRoleModal(u)}
                            >
                              Change Role
                            </Button>
                            <Button
                              size="sm"
                              variant={u.isActive ? 'danger' : 'secondary'}
                              onClick={() => handleOpenStatusModal(u)}
                            >
                              {u.isActive ? 'Suspend' : 'Activate'}
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {pagination.totalPages > 1 && (
          <div className="p-4 border-t border-slate-200 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalItems} total users)
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.currentPage <= 1}
                onClick={() => fetchUsers(pagination.currentPage - 1)}
                icon={ChevronLeft}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.currentPage >= pagination.totalPages}
                onClick={() => fetchUsers(pagination.currentPage + 1)}
                icon={ChevronRight}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Role Change Modal */}
      <Modal
        isOpen={actionType === 'ROLE_CHANGE'}
        onClose={handleCloseModal}
        title="Modify Campus User Role"
      >
        <div className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-academic-error text-xs rounded-lg">
              {errorMsg}
            </div>
          )}

          <div className="text-sm text-slate-700">
            Updating role privileges for <strong>{targetUser?.fullName}</strong> ({targetUser?.email}):
          </div>

          {!targetUser?.isEmailVerified && newRole === 'Organizer' && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-academic-warning flex-shrink-0" />
              <span>User has not verified their college email. Institutional policy requires verified ownership before granting Organizer privileges.</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Select New Role</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="w-full text-xs p-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-academic-blue focus:outline-none"
            >
              <option value="Student">Student (Standard attendee privileges)</option>
              <option value="Organizer">Organizer (Event proposal creation & gate scanner access)</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" size="sm" onClick={handleCloseModal}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={submitting}
              onClick={handleConfirmRoleChange}
            >
              Update Privilege
            </Button>
          </div>
        </div>
      </Modal>

      {/* Status Toggle Modal */}
      <Modal
        isOpen={actionType === 'STATUS_TOGGLE'}
        onClose={handleCloseModal}
        title={targetUser?.isActive ? 'Suspend User Account' : 'Reactivate User Account'}
      >
        <div className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-academic-error text-xs rounded-lg">
              {errorMsg}
            </div>
          )}

          <p className="text-sm text-slate-700">
            {targetUser?.isActive
              ? <>You are about to <strong className="text-red-700">suspend</strong> the account of <strong>{targetUser?.fullName}</strong>. All active sessions will be immediately revoked and the user will be notified by email.</>
              : <>You are about to <strong className="text-emerald-700">reactivate</strong> the account of <strong>{targetUser?.fullName}</strong>. The user will receive a reactivation confirmation email.</>
            }
          </p>

          {targetUser?.isActive && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Administrative Reason for Suspension <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={suspensionReason}
                onChange={(e) => setSuspensionReason(e.target.value)}
                placeholder="e.g. Violation of campus event code of conduct during the Spring Fest..."
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-300 focus:border-red-400"
              />
              <p className="text-xs text-slate-400 mt-1">This reason will be included in the suspension notification email sent to the user.</p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" size="sm" onClick={handleCloseModal}>
              Cancel
            </Button>
            <Button
              variant={targetUser?.isActive ? 'danger' : 'secondary'}
              size="sm"
              loading={submitting}
              onClick={handleConfirmStatusToggle}
            >
              Confirm {targetUser?.isActive ? 'Suspension' : 'Reactivation'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Academic Identity Edit Modal */}
      <Modal
        isOpen={actionType === 'ACADEMIC_EDIT'}
        onClose={handleCloseModal}
        title="Edit Academic Identity"
      >
        <div className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 text-academic-error text-xs rounded-lg border border-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" /> {errorMsg}
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Updating academic identity for <strong>{targetUser?.fullName}</strong> ({targetUser?.email}). All changes are recorded in the institutional audit log.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Program / Course</label>
              <select
                value={academicForm.course}
                onChange={(e) => setAcademicForm({ ...academicForm, course: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none"
              >
                <option value="">Select Program</option>
                {(campusConfig.courses || []).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={academicForm.department}
                onChange={(e) => setAcademicForm({ ...academicForm, department: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none"
              >
                <option value="">Select Department</option>
                {(campusConfig.departments || []).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Academic Year</label>
              <select
                value={academicForm.year}
                onChange={(e) => setAcademicForm({ ...academicForm, year: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none"
              >
                <option value="">Select Year</option>
                {(campusConfig.years || [1, 2, 3, 4]).map((y) => (
                  <option key={y} value={y}>Year {y}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Section</label>
              <select
                value={academicForm.section}
                onChange={(e) => setAcademicForm({ ...academicForm, section: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none"
              >
                <option value="">Select Section</option>
                {(campusConfig.sections || []).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700 mb-1">University Roll Number</label>
            <input
              type="text"
              value={academicForm.universityRollNo}
              onChange={(e) => setAcademicForm({ ...academicForm, universityRollNo: e.target.value.toUpperCase() })}
              placeholder="6-20 alphanumeric"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono uppercase focus:outline-none"
            />
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700 mb-1">Audit Reason *</label>
            <textarea
              rows={2}
              value={academicForm.reason}
              onChange={(e) => setAcademicForm({ ...academicForm, reason: e.target.value })}
              placeholder="Reason for academic profile update (e.g., Legacy course completion)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" size="sm" onClick={handleCloseModal}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={submitting}
              onClick={handleConfirmAcademicUpdate}
            >
              Save Academic Profile
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
