import React, { useState, useEffect } from 'react';
import {
  FileText,
  Calendar,
  User,
  Shield,
  CheckCircle,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Clock
} from 'lucide-react';
import api from '../../services/api.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';

export const AuditLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });

  const fetchLogs = async (page = 1) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/admin/audit-logs?page=${page}&limit=15`);
      setLogs(data.data);
      setPagination(data.pagination);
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
      {/* Header */}
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-academic-navy flex items-center gap-2">
          <FileText className="w-6 h-6 text-academic-blue" />
          Administrative Compliance & Supervisory Audit Trail
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Immutable historical log of all event proposal approvals, rejections, and administrative interventions.
        </p>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <Clock className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            No administrative audit actions recorded yet.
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
                        "{log.remarks || 'No remarks provided.'}"
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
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
    </div>
  );
};
