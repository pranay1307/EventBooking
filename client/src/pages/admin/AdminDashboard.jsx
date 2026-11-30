import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Calendar,
  Clock,
  CheckCircle,
  FileText,
  Building,
  BarChart3,
  AlertTriangle,
  ArrowRight,
  Settings
} from 'lucide-react';
import api from '../../services/api.js';
import { useCampusConfig } from '../../context/ConfigContext.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { CampusSettingsModal } from '../../components/admin/CampusSettingsModal.jsx';

export const AdminDashboard = () => {
  const { campusConfig, refreshConfig } = useCampusConfig();
  const [stats, setStats] = useState(null);
  const [pendingProposals, setPendingProposals] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Campus Config Modal
  const [configModalOpen, setConfigModalOpen] = useState(false);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [statsRes, proposalsRes, logsRes] = await Promise.all([
          api.get('/admin/analytics/overview'),
          api.get('/admin/proposals?status=PENDING_APPROVAL&limit=5'),
          api.get('/admin/audit-logs?limit=5')
        ]);

        setStats(statsRes.data.data);
        setPendingProposals(proposalsRes.data.data);
        setRecentLogs(logsRes.data.data);
      } catch (err) {
        console.error('Failed to load admin dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const handleOpenConfigModal = () => setConfigModalOpen(true);

  if (loading) {
    return (
      <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-8 bg-slate-200 rounded w-1/4"></div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-200 rounded-xl"></div>
          ))}
        </div>
        <div className="h-64 bg-slate-200 rounded-xl"></div>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-academic-navy">Institutional Admin Console</h1>
          <p className="text-sm text-slate-500 mt-1">
            Campus event oversight, venue scheduling, role governance, and compliance audit trail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/admin/proposals">
            <Button variant="secondary" icon={Clock}>
              Review Queue ({stats?.pendingProposals || 0})
            </Button>
          </Link>
          <Link to="/admin/venues">
            <Button variant="outline" icon={Building}>
              Manage Venues
            </Button>
          </Link>
          <Button variant="outline" icon={Settings} onClick={handleOpenConfigModal}>
            Campus Settings
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Verified Students</span>
            <div className="p-2 bg-blue-50 text-academic-blue rounded-lg">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-academic-navy mt-3">{stats?.totalUsers || 0}</div>
          <div className="text-xs text-slate-500 mt-1">Registered student accounts</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending Proposals</span>
            <div className="p-2 bg-amber-50 text-academic-warning rounded-lg">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-academic-warning mt-3">{stats?.pendingProposals || 0}</div>
          <div className="text-xs text-slate-500 mt-1">Awaiting administrative decision</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Events</span>
            <div className="p-2 bg-emerald-50 text-academic-success rounded-lg">
              <Calendar className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-academic-navy mt-3">{stats?.activeEvents || 0}</div>
          <div className="text-xs text-slate-500 mt-1">Approved &amp; upcoming</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Avg Turnout Rate</span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
              <BarChart3 className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-academic-navy mt-3">{stats?.averageAttendanceRate || 0}%</div>
          <div className="text-xs text-slate-500 mt-1">{stats?.totalAttended || 0} attended of {stats?.totalRegistrations || 0} passes</div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-academic-navy flex items-center gap-2">
              <Clock className="w-5 h-5 text-academic-warning" />
              Proposals Awaiting Approval
            </h2>
            <Link to="/admin/proposals" className="text-xs font-semibold text-academic-blue hover:underline flex items-center gap-1">
              View all proposals <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {pendingProposals.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle className="w-10 h-10 text-academic-success mx-auto mb-2 opacity-80" />
                <p className="text-sm font-semibold text-slate-800">Review Queue is Clear</p>
                <p className="text-xs text-slate-500 mt-0.5">No pending event proposals requiring immediate clearance.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingProposals.map((proposal) => (
                  <div key={proposal._id} className="p-4 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{proposal.title}</span>
                        <Badge variant="warning">Pending</Badge>
                        {proposal.hasConflict && (
                          <Badge variant="danger" className="flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Conflict
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                        <span>Organizer: <strong className="text-slate-700">{proposal.organizerRef?.fullName}</strong></span>
                        <span>Venue: <strong className="text-slate-700">{proposal.venueRef?.name}</strong></span>
                        <span>Dates: {new Date(proposal.startDate).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div className="flex-shrink-0">
                      <Link to="/admin/proposals">
                        <Button size="sm" variant="outline">
                          Review
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-academic-navy flex items-center gap-2">
              <FileText className="w-5 h-5 text-academic-navy" />
              Recent Audit Trail
            </h2>
            <Link to="/admin/audit-logs" className="text-xs font-semibold text-academic-blue hover:underline flex items-center gap-1">
              All logs <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 divide-y divide-slate-100">
            {recentLogs.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No administrative audit records logged yet.</p>
            ) : (
              recentLogs.map((log) => (
                <div key={log._id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-xs">
                    <Badge variant={log.action === 'APPROVED' ? 'success' : 'danger'}>
                      {log.action}
                    </Badge>
                    <span className="text-slate-400">
                      {new Date(log.reviewedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-800 mt-1 line-clamp-1">
                    {log.eventId?.title || 'Unknown Event'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    By: {log.adminId?.fullName || 'Administrator'}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Campus Settings Modal — tabbed CampusSettingsModal */}
      <CampusSettingsModal
        isOpen={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        campusConfig={campusConfig}
        onConfigUpdated={refreshConfig}
      />
    </div>
  );
};
