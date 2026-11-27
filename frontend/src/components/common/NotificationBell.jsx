import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  RefreshCw,
  CheckCheck,
  Trash2,
  X,
  LogIn,
  ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function getTypeStyle(type) {
  switch (type) {
    case 'critical':
      return {
        icon: ShieldAlert,
        color: '#ef4444',
        bg: 'rgba(239, 68, 68, 0.12)'
      };
    case 'warning':
      return {
        icon: AlertTriangle,
        color: '#f59e0b',
        bg: 'rgba(245, 158, 11, 0.12)'
      };
    case 'success':
      return {
        icon: CheckCircle2,
        color: '#10b981',
        bg: 'rgba(16, 185, 129, 0.12)'
      };
    default:
      return {
        icon: Info,
        color: '#3b82f6',
        bg: 'rgba(59, 130, 246, 0.12)'
      };
  }
}

export default function NotificationBell({ setCurrentRoute, buttonStyle = {}, compact = false }) {
  const { user } = useAuth();
  const {
    notifications,
    unreadCount,
    loading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearRead
  } = useNotifications();

  const [open, setOpen] = useState(false);
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread'
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next && user?.id) {
      fetchNotifications({ silent: true });
    }
  };

  const handleNavigate = (notif) => {
    if (!notif.is_read) {
      markAsRead(notif.id);
    }
    setOpen(false);
    if (!setCurrentRoute || !notif.link) return;

    const link = String(notif.link);
    const complaintMatch = link.match(/\/complaints\/(\d+)/);
    if (complaintMatch) {
      setCurrentRoute('complaint-details', complaintMatch[1]);
      return;
    }
    if (link.includes('officer')) {
      setCurrentRoute('officer-dashboard');
      return;
    }
    if (link.includes('admin')) {
      setCurrentRoute('admin-dashboard');
      return;
    }
    if (link.includes('citizen')) {
      setCurrentRoute('citizen-dashboard');
      return;
    }
  };

  const roleHeader =
    user?.role === 'admin'
      ? 'Admin Command Alerts'
      : user?.role === 'officer'
      ? 'Officer Dispatch & SLA'
      : user
      ? 'My Complaint Updates'
      : 'Civic Notifications';

  const visibleList = filterTab === 'unread'
    ? notifications.filter(n => !n.is_read)
    : notifications;
  const hasReadItems = notifications.some(n => Boolean(n.is_read));

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        onClick={handleToggle}
        className={compact ? 'btn btn-sm btn-secondary' : 'btn btn-ghost btn-sm'}
        style={{
          position: 'relative',
          padding: compact ? '7px 9px' : '6px 8px',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--text-secondary)',
          ...buttonStyle
        }}
        title={roleHeader}
        aria-label="Open notifications"
      >
        <Bell size={compact ? 15 : 16} />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: compact ? '-4px' : '1px',
              right: compact ? '-4px' : '1px',
              minWidth: '16px',
              height: '16px',
              padding: '0 4px',
              borderRadius: '9999px',
              background: 'var(--color-danger, #ef4444)',
              color: '#ffffff',
              fontSize: '0.62rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 1,
              boxShadow: '0 0 0 2px var(--bg-surface)'
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="gov-card header-dropdown-menu"
            initial={{ opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            style={{
              position: 'absolute',
              top: '100%',
              right: 0,
              marginTop: '8px',
              width: 'min(92vw, 390px)',
              maxHeight: 'min(76vh, 520px)',
              display: 'flex',
              flexDirection: 'column',
              padding: '14px',
              zIndex: 1150,
              boxShadow: 'var(--shadow-xl, 0 20px 40px rgba(0,0,0,0.28))'
            }}
          >
            {/* Header Row */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              paddingBottom: '10px',
              borderBottom: '1px solid var(--border-subtle)',
              marginBottom: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                  {roleHeader}
                </strong>
                {user && (
                  <span style={{
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '2px 7px',
                    borderRadius: '9999px',
                    background: 'var(--color-accent-subtle, rgba(59,130,246,0.12))',
                    color: 'var(--color-accent, #3b82f6)'
                  }}>
                    {user.role}
                  </span>
                )}
              </div>

              {user && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => fetchNotifications()}
                    title="Refresh notifications"
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '4px',
                      cursor: 'pointer',
                      color: 'var(--text-muted)',
                      display: 'flex',
                      borderRadius: '6px'
                    }}
                  >
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                  </button>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllAsRead}
                      title="Mark all as read"
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: '3px 6px',
                        cursor: 'pointer',
                        color: 'var(--color-accent, #3b82f6)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <CheckCheck size={13} /> Read all
                    </button>
                  )}
                  {hasReadItems && (
                    <button
                      type="button"
                      onClick={clearRead}
                      title="Clear read alerts"
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: '3px 6px',
                        cursor: 'pointer',
                        color: 'var(--text-muted)',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px'
                      }}
                    >
                      <Trash2 size={12} /> Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Filter Tabs */}
            {user && (
              <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
                <button
                  type="button"
                  onClick={() => setFilterTab('all')}
                  style={{
                    flex: 1,
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: filterTab === 'all' ? 'var(--color-accent-subtle, rgba(59,130,246,0.12))' : 'transparent',
                    color: filterTab === 'all' ? 'var(--color-accent, #3b82f6)' : 'var(--text-secondary)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  All ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTab('unread')}
                  style={{
                    flex: 1,
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: filterTab === 'unread' ? 'var(--color-accent-subtle, rgba(59,130,246,0.12))' : 'transparent',
                    color: filterTab === 'unread' ? 'var(--color-accent, #3b82f6)' : 'var(--text-secondary)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Unread ({unreadCount})
                </button>
              </div>
            )}

            {/* Content List */}
            {!user ? (
              <div style={{
                padding: '18px 12px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px'
              }}>
                <Bell size={24} color="var(--text-muted)" />
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Sign in as a <strong>Citizen</strong>, <strong>Field Officer</strong>, or <strong>Administrator</strong> to receive real-time grievance status, dispatch, and SLA alerts.
                </div>
                {setCurrentRoute && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setCurrentRoute('login');
                    }}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <LogIn size={13} /> Sign In for Live Alerts
                  </button>
                )}
              </div>
            ) : visibleList.length === 0 ? (
              <div style={{ padding: '22px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                {filterTab === 'unread'
                  ? 'No unread notifications — you are all caught up.'
                  : 'No notifications yet. Grievance registrations, task dispatches, triage changes, transfers, and SLA alerts appear here automatically.'}
              </div>
            ) : (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                overflowY: 'auto',
                paddingRight: '2px'
              }}>
                {visibleList.map((n) => {
                  const styleInfo = getTypeStyle(n.type);
                  const IconComp = styleInfo.icon;
                  const unread = !n.is_read;

                  return (
                    <div
                      key={n.id}
                      onClick={() => handleNavigate(n)}
                      style={{
                        display: 'flex',
                        gap: '10px',
                        alignItems: 'flex-start',
                        padding: '10px',
                        borderRadius: '10px',
                        border: unread ? `1px solid ${styleInfo.color}44` : '1px solid var(--border-subtle)',
                        background: unread ? styleInfo.bg : 'var(--bg-surface-elevated, transparent)',
                        cursor: n.link ? 'pointer' : 'default',
                        transition: 'background 0.15s ease'
                      }}
                    >
                      <div style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        background: styleInfo.bg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '1px'
                      }}>
                        <IconComp size={15} color={styleInfo.color} />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <span style={{
                            fontSize: '0.8rem',
                            fontWeight: unread ? 700 : 600,
                            color: 'var(--text-primary)',
                            lineHeight: 1.3
                          }}>
                            {n.title}
                          </span>
                          <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                            {formatRelativeTime(n.created_at)}
                          </span>
                        </div>
                        <div style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-secondary)',
                          marginTop: '3px',
                          lineHeight: 1.35,
                          wordBreak: 'break-word'
                        }}>
                          {n.message}
                        </div>
                        {n.link && (
                          <div style={{
                            marginTop: '5px',
                            fontSize: '0.69rem',
                            fontWeight: 700,
                            color: 'var(--color-accent, #3b82f6)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '2px'
                          }}>
                            Open details <ChevronRight size={11} />
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNotification(n.id);
                        }}
                        title="Dismiss"
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: '2px',
                          cursor: 'pointer',
                          color: 'var(--text-muted)',
                          flexShrink: 0,
                          opacity: 0.75
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
