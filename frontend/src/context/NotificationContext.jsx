import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from '../components/ui/Toast';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const knownIdsRef = useRef(new Set());
  const initializedUserRef = useRef(null);

  const fetchNotifications = useCallback(async ({ silent = false } = {}) => {
    if (!user?.id) {
      setNotifications([]);
      setUnreadCount(0);
      knownIdsRef.current.clear();
      initializedUserRef.current = null;
      return;
    }

    if (!silent) setLoading(true);
    try {
      const res = await api.get('/notifications?limit=40');
      const list = Array.isArray(res.data?.notifications) ? res.data.notifications : [];
      const count = typeof res.data?.unreadCount === 'number'
        ? res.data.unreadCount
        : list.filter(n => !n.is_read).length;

      // Surface real-time toast only for newly arrived unread notifications after initial hydration
      if (initializedUserRef.current === user.id) {
        const freshUnread = list.filter(n => !n.is_read && !knownIdsRef.current.has(n.id));
        if (freshUnread.length > 0) {
          const newest = freshUnread[0];
          const toastType =
            newest.type === 'critical' ? 'error' :
            newest.type === 'warning' ? 'warning' :
            'success';
          addToast(`${newest.title}: ${newest.message}`, toastType, 5000);
        }
      }

      knownIdsRef.current = new Set(list.map(n => n.id));
      initializedUserRef.current = user.id;
      setNotifications(list);
      setUnreadCount(count);
    } catch (err) {
      // Keep existing state gracefully on transient network glitch
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id, addToast]);

  // Initial fetch + 15s polling + instant refresh on tab focus
  useEffect(() => {
    if (!user?.id) {
      setNotifications([]);
      setUnreadCount(0);
      knownIdsRef.current.clear();
      initializedUserRef.current = null;
      return;
    }

    fetchNotifications();

    const intervalId = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchNotifications({ silent: true });
      }
    }, 15000);

    const handleFocusOrVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchNotifications({ silent: true });
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    const handleMutationRefresh = () => fetchNotifications({ silent: true });
    window.addEventListener('civicpulse:notifications-refresh', handleMutationRefresh);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      window.removeEventListener('civicpulse:notifications-refresh', handleMutationRefresh);
    };
  }, [user?.id, fetchNotifications]);

  const markAsRead = useCallback(async (id) => {
    setNotifications(prev => {
      const target = prev.find(n => n.id === id);
      if (target && !target.is_read) {
        setUnreadCount(c => Math.max(0, c - 1));
      }
      return prev.map(n => (n.id === id ? { ...n, is_read: 1 } : n));
    });
    try {
      await api.patch(`/notifications/${id}/read`);
    } catch (err) {
      fetchNotifications({ silent: true });
    }
  }, [fetchNotifications]);

  const markAllAsRead = useCallback(async () => {
    setNotifications(prev => prev.map(n => ({ ...n, is_read: 1 })));
    setUnreadCount(0);
    try {
      await api.patch('/notifications/read-all');
    } catch (err) {
      fetchNotifications({ silent: true });
    }
  }, [fetchNotifications]);

  const deleteNotification = useCallback(async (id) => {
    setNotifications(prev => {
      const target = prev.find(n => n.id === id);
      if (target && !target.is_read) {
        setUnreadCount(c => Math.max(0, c - 1));
      }
      return prev.filter(n => n.id !== id);
    });
    try {
      await api.delete(`/notifications/${id}`);
    } catch (err) {
      fetchNotifications({ silent: true });
    }
  }, [fetchNotifications]);

  const clearRead = useCallback(async () => {
    setNotifications(prev => prev.filter(n => !n.is_read));
    try {
      await api.delete('/notifications');
    } catch (err) {
      fetchNotifications({ silent: true });
    }
  }, [fetchNotifications]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearRead
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    return {
      notifications: [],
      unreadCount: 0,
      loading: false,
      fetchNotifications: () => {},
      markAsRead: () => {},
      markAllAsRead: () => {},
      deleteNotification: () => {},
      clearRead: () => {}
    };
  }
  return ctx;
}
