import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, CheckCircle2, ArrowRight, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import api from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../../components/common/Button.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';

export const NotificationsPage = () => {
  const { setUnreadCount: setGlobalUnreadCount } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalItems: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL'); // 'ALL' | 'UNREAD'
  const [page, setPage] = useState(1);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchNotifications = useCallback(async (targetPage = page, targetFilter = filter) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/notifications?page=${targetPage}&limit=15&filter=${targetFilter}`);
      setNotifications(data.data?.notifications || []);
      const nextUnread = data.data?.unreadCount ?? 0;
      setUnreadCount(nextUnread);
      setGlobalUnreadCount(nextUnread);
      setTotalCount(data.data?.totalCount ?? (data.data?.notifications?.length || 0));
      setPagination(data.data?.pagination || { currentPage: targetPage, totalPages: 1, totalItems: 0 });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load notifications right now.');
    } finally {
      setLoading(false);
    }
  }, [page, filter]);

  useEffect(() => {
    fetchNotifications(page, filter);
  }, [page, filter, fetchNotifications]);

  const handleFilterChange = (nextFilter) => {
    setFilter(nextFilter);
    setPage(1);
  };

  const handleMarkAsRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      if (filter === 'UNREAD') {
        setNotifications((prev) => prev.filter((n) => n._id !== id));
      } else {
        setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      }
      setUnreadCount((prev) => {
        const next = Math.max(0, prev - 1);
        setGlobalUnreadCount(next);
        return next;
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update notification status.');
    }
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError('');
    try {
      await api.patch('/notifications/read-all');
      setGlobalUnreadCount(0);
      await fetchNotifications(1, filter);
      setPage(1);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark all notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="p-6 sm:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Notifications</h1>
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-academic-navy text-white">
                {unreadCount} Unread
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Campus announcements, approval updates, team invitations, and event reminders.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <div className="flex space-x-1 text-xs">
            <button
              onClick={() => handleFilterChange('ALL')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                filter === 'ALL'
                  ? 'bg-academic-navy text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              All ({totalCount})
            </button>
            <button
              onClick={() => handleFilterChange('UNREAD')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                filter === 'UNREAD'
                  ? 'bg-academic-navy text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={CheckCheck}
            disabled={unreadCount === 0 || markingAll}
            loading={markingAll}
            onClick={handleMarkAllAsRead}
          >
            Mark All Read
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-academic-error text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : notifications.length > 0 ? (
        <div className="space-y-4">
          <div className="space-y-2.5">
            {notifications.map((notif) => {
              const isUnread = !notif.isRead;
              return (
                <div
                  key={notif._id}
                  className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row items-start justify-between gap-3 ${
                    isUnread
                      ? 'bg-blue-50/50 border-blue-200 shadow-xs'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start space-x-3 min-w-0 flex-grow">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${
                        isUnread
                          ? 'bg-academic-navy text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        <span className="font-bold text-xs text-slate-900">{notif.title}</span>
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                          {notif.type || 'ANNOUNCEMENT'}
                        </span>
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-academic-blue inline-block" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{notif.message}</p>
                      <div className="text-[10px] text-slate-400">
                        {new Date(notif.createdAt).toLocaleDateString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 self-end sm:self-center flex-shrink-0 pt-2 sm:pt-0">
                    {notif.redirectUrl && (
                      <Link
                        to={notif.redirectUrl}
                        onClick={() => !notif.isRead && handleMarkAsRead(notif._id)}
                        className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center space-x-1"
                      >
                        <span>View</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                    {isUnread && (
                      <button
                        onClick={() => handleMarkAsRead(notif._id)}
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className="p-1 rounded text-slate-400 hover:text-academic-navy hover:bg-slate-100"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-3 border-t border-slate-200 text-xs text-slate-500">
              <span>
                Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalItems} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={ChevronLeft}
                  disabled={pagination.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon={ChevronRight}
                  disabled={pagination.currentPage >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={Bell}
          title={filter === 'UNREAD' ? 'No unread notifications' : 'No notifications yet'}
          description={
            filter === 'UNREAD'
              ? 'You have caught up with all campus event announcements.'
              : 'Campus announcements and ticket updates will appear here.'
          }
        />
      )}
    </div>
  );
};
