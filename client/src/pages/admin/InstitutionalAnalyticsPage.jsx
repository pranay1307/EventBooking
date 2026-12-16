import React, { useState, useEffect } from 'react';
import { BarChart3, Award, Layers } from 'lucide-react';
import api from '../../services/api.js';

export const InstitutionalAnalyticsPage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await api.get('/admin/analytics/overview');
        setData(res.data.data);
      } catch (err) {
        console.error('Failed to load institutional analytics:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAnalytics();
  }, []);

  if (loading) {
    return (
      <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-8 bg-slate-200 rounded w-1/3" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-slate-200 rounded-xl" />
          <div className="h-64 bg-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  const categoryTotal = data?.categoryDistribution?.reduce((acc, curr) => acc + curr.count, 0) || 0;
  const maxDeptTurnout = Math.max(...(data?.departmentTurnout?.map((d) => d.attendedCount) || [1]), 1);
  const eligibleCount = data?.eligibleRegistrations ?? data?.totalRegistrations ?? 0;
  const attendedCount = data?.totalAttended ?? 0;

  return (
    <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-8">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-academic-navy flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-academic-indigo" />
          Institutional Event Analytics &amp; Attendance Insights
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Campus-wide participation metrics, departmental attendance rates, and event category distribution.
        </p>
      </div>

      {/* Top Level Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Campus Reach</span>
          <div className="text-2xl font-bold text-academic-navy mt-2">{data?.totalUsers || 0}</div>
          <p className="text-xs text-slate-500 mt-1">
            {data?.uniqueParticipants || 0} unique participating {(data?.uniqueParticipants || 0) === 1 ? 'student' : 'students'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Event Portfolio</span>
          <div className="text-2xl font-bold text-academic-navy mt-2">{data?.totalEvents || 0}</div>
          <p className="text-xs text-slate-500 mt-1">
            {data?.activeEvents || 0} active · {data?.completedEvents || 0} completed
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Registrations</span>
          <div className="text-2xl font-bold text-academic-navy mt-2">{eligibleCount}</div>
          <p className="text-xs text-slate-500 mt-1">
            {attendedCount} verified {attendedCount === 1 ? 'check-in' : 'check-ins'}
            {data?.totalCancelled ? ` · ${data.totalCancelled} cancelled` : ''}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Attendance Rate</span>
          <div className="text-2xl font-bold text-academic-navy mt-2">{Number(data?.averageAttendanceRate || 0).toFixed(1)}%</div>
          <p className="text-xs text-slate-500 mt-1">
            {(data?.completedEvents || 0) > 0
              ? 'Completed-event Attendance Rate'
              : 'Current check-in progress'}
          </p>
        </div>
      </div>

      {/* Visual Analytics Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Category Breakdown */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-academic-navy flex items-center gap-2">
              <Layers className="w-5 h-5 text-academic-indigo" />
              Event Distribution by Category
            </h2>
            <span className="text-xs text-slate-400">
              Total: {categoryTotal} {categoryTotal === 1 ? 'Event' : 'Events'}
            </span>
          </div>

          {!data?.categoryDistribution?.length || categoryTotal === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No event categories recorded yet.</p>
          ) : (
            <div className="space-y-3.5">
              {data.categoryDistribution.map((cat) => {
                const percentage = categoryTotal > 0 ? Number(((cat.count / categoryTotal) * 100).toFixed(1)) : 0;
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{cat.category}</span>
                      <span className="text-slate-500 font-mono">
                        {cat.count} {cat.count === 1 ? 'event' : 'events'} ({percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-academic-navy rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, percentage)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Department Turnout Ranking */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-academic-navy flex items-center gap-2">
              <Award className="w-5 h-5 text-academic-indigo" />
              Departmental Attendance Ranking
            </h2>
            <span className="text-xs text-slate-400">Verified Gate Check-ins</span>
          </div>

          {!data?.departmentTurnout?.length ? (
            <p className="text-xs text-slate-400 text-center py-8">No check-in data recorded yet.</p>
          ) : (
            <div className="space-y-3.5">
              {data.departmentTurnout.map((dept, index) => {
                const relativeWidth = maxDeptTurnout > 0 ? Number(((dept.attendedCount / maxDeptTurnout) * 100).toFixed(1)) : 0;
                return (
                  <div key={dept.department} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-[10px] font-bold">
                          {index + 1}
                        </span>
                        {dept.department}
                      </span>
                      <span className="text-slate-500 font-mono">
                        {dept.attendedCount} {dept.attendedCount === 1 ? 'Attendee' : 'Attendees'}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-academic-indigo rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, relativeWidth)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
