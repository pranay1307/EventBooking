import React, { useState, useEffect } from 'react';
import {
  FileText,
  ChevronLeft,
  ChevronRight,
  Clock,
  Users,
  Mail
} from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';

export const AuditLogsPage = () => {
  const [activeTab, setActiveTab] = useState('APPROVALS'); // 'APPROVALS' | 'TEAM_SECURITY' | 'EMAILS'
  const [logs, setLogs] = useState([]);
  const [teamAuditLogs, setTeamAuditLogs] = useState([]);
  const [emailDeliveryLogs, setEmailDeliveryLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });

  const fetchLogs = async (page = 1) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/admin/audit-logs?page=${page}&limit=15`);
      setLogs(data.data || []);
      setTeamAuditLogs(data.teamAuditLogs || []);
      setEmailDeliveryLogs(data.emailDeliveryLogs || []);
      setPagination(data.pagination || { currentPage: 1, totalPages: 1, totalItems: 0 });
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(1);
  }, []);

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-academic-navy flex items-center gap-2">
          <FileText className="w-6 h-6 text-academic-indigo" />
          Administrative Compliance &amp; Audit Trail
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Historical record of event proposal decisions, team/invitation governance, account restrictions, and email delivery logs.
        </p>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 text-xs">
        <button
          onClick={() => setActiveTab('APPROVALS')}
          className={`pb-3 px-3 font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'APPROVALS'
              ? 'border-academic-navy text-academic-navy'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Proposal Approvals ({pagination.totalItems})</span>
        </button>
        <button
          onClick={() => setActiveTab('TEAM_SECURITY')}
          className={`pb-3 px-3 font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'TEAM_SECURITY'
              ? 'border-academic-navy text-academic-navy'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Team &amp; Governance Logs ({teamAuditLogs.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('EMAILS')}
          className={`pb-3 px-3 font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'EMAILS'
              ? 'border-academic-navy text-academic-navy'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>Account Email Delivery ({emailDeliveryLogs.length})</span>
        </button>
      </div>

      {/* Tab 1: Event Approvals */}
      {activeTab === 'APPROVALS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              <Clock className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              No proposal approval actions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Reviewing Administrator</th>
                    <th className="py-3 px-4">Target Event Proposal</th>
                    <th className="py-3 px-4">Administrative Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log._id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 text-slate-500 font-mono">
                        {new Date(log.reviewedAt).toLocaleString([], {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={log.action === 'APPROVED' ? 'success' : 'danger'}>
                          {log.action}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{log.adminId?.fullName || 'Admin'}</div>
                        <div className="text-[11px] text-slate-500">{log.adminId?.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{log.eventId?.title || 'Unknown Event'}</div>
                        {log.eventId?.category && (
                          <div className="text-[11px] text-slate-500">Category: {log.eventId.category}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <span className="text-slate-700 italic">
                          &ldquo;{log.remarks || 'No remarks provided.'}&rdquo;
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination.totalPages > 1 && (
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalItems} total entries)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.currentPage <= 1}
                  onClick={() => fetchLogs(pagination.currentPage - 1)}
                  icon={ChevronLeft}
                >
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.currentPage >= pagination.totalPages}
                  onClick={() => fetchLogs(pagination.currentPage + 1)}
                  icon={ChevronRight}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Team, Invitation, Membership & Account Audit Logs */}
      {activeTab === 'TEAM_SECURITY' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {teamAuditLogs.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              <Clock className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              No team, invitation, or governance events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Target / Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamAuditLogs.map((entry) => (
                    <tr key={entry._id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="navy">{entry.category}</Badge>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{entry.action}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{entry.actorId?.fullName || 'System'}</div>
                        <div className="text-[11px] text-slate-400">{entry.actorId?.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">
                          {entry.targetClubId?.name || entry.targetEventId?.title || entry.targetUserId?.email || entry.scope}
                        </div>
                        {entry.metadata?.invitedEmail && (
                          <div className="text-[11px] text-slate-500">Invitee: {entry.metadata.invitedEmail}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Suspension & Reactivation Email Delivery Logs */}
      {activeTab === 'EMAILS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {emailDeliveryLogs.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              <Mail className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              No account notification deliveries recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Recipient</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Attempts / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {emailDeliveryLogs.map((item) => (
                    <tr key={item._id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{item.emailType}</td>
                      <td className="py-3 px-4">{item.recipientEmail}</td>
                      <td className="py-3 px-4">
                        <Badge variant={item.status === 'SENT' ? 'success' : item.status === 'FAILED' ? 'danger' : 'warning'}>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <span>{item.attempts} attempt{item.attempts === 1 ? '' : 's'}</span>
                        {item.errorMessage && (
                          <div className="text-[11px] text-rose-600 mt-0.5">{item.errorMessage}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
