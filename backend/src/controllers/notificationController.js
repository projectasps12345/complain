const db = require('../models/db');

class NotificationController {
  /**
   * GET /api/notifications
   * Fetch notifications for the authenticated user (citizen, officer, or admin).
   */
  getMyNotifications(req, res) {
    try {
      const userId = req.user.id;
      const unreadOnly = req.query.unreadOnly === 'true';
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '40', 10)));
      const result = db.getNotificationsByUser(userId, { unreadOnly, limit });
      res.json(result);
    } catch (err) {
      console.error('Fetch notifications error:', err);
      res.status(500).json({ error: 'Failed to load notifications' });
    }
  }

  /**
   * PATCH /api/notifications/read-all
   * Mark all notifications for the current user as read.
   */
  markAllAsRead(req, res) {
    try {
      const userId = req.user.id;
      const updated = db.markAllNotificationsRead(userId);
      res.json({ message: 'All notifications marked as read', updated });
    } catch (err) {
      console.error('Mark all notifications read error:', err);
      res.status(500).json({ error: 'Failed to mark notifications as read' });
    }
  }

  /**
   * PATCH /api/notifications/:id/read
   * Mark a single notification as read.
   */
  markAsRead(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const notif = db.markNotificationRead(id, userId);
      if (!notif) {
        return res.status(404).json({ error: 'Notification not found' });
      }
      res.json({ message: 'Notification marked as read', notification: notif });
    } catch (err) {
      console.error('Mark notification read error:', err);
      res.status(500).json({ error: 'Failed to mark notification as read' });
    }
  }

  /**
   * DELETE /api/notifications/:id
   * Delete a single notification.
   */
  deleteOne(req, res) {
    try {
      const userId = req.user.id;
      const { id } = req.params;
      const deleted = db.deleteNotification(id, userId);
      if (!deleted) {
        return res.status(404).json({ error: 'Notification not found' });
      }
      res.json({ message: 'Notification removed' });
    } catch (err) {
      console.error('Delete notification error:', err);
      res.status(500).json({ error: 'Failed to delete notification' });
    }
  }

  /**
   * DELETE /api/notifications
   * Clear all read notifications for the current user.
   */
  clearRead(req, res) {
    try {
      const userId = req.user.id;
      const cleared = db.clearReadNotifications(userId);
      res.json({ message: 'Read notifications cleared', cleared });
    } catch (err) {
      console.error('Clear notifications error:', err);
      res.status(500).json({ error: 'Failed to clear read notifications' });
    }
  }
}

module.exports = new NotificationController();
