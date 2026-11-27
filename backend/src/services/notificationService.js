const db = require('../models/db');

/**
 * Role-Aware Notification Orchestration Service
 * Dispatches real-time alerts to Citizens, Field Officers, and Administrators
 * across the entire complaint lifecycle (Submit -> Assign -> Triage -> Transfer -> Escalate -> Resolve -> Feedback -> Reopen).
 */
class NotificationService {
  /**
   * Send a notification to a specific user ID.
   */
  notifyUser(userId, { title, message, link = null, type = 'info' }) {
    if (!userId || !title || !message) return null;
    try {
      return db.insertNotification({ user_id: userId, title, message, link, type });
    } catch (err) {
      console.warn('[NotificationService] notifyUser failed:', err.message);
      return null;
    }
  }

  /**
   * Send notifications to all users matching a role (e.g., 'admin', 'officer').
   */
  notifyAdmins({ title, message, link = '/admin-dashboard', type = 'info', excludeUserId = null }) {
    try {
      db.load();
      const admins = (db.data.users || []).filter(
        u => u.role === 'admin' && (!excludeUserId || Number(u.id) !== Number(excludeUserId))
      );
      const sent = [];
      const seen = new Set();
      for (const admin of admins) {
        if (seen.has(Number(admin.id))) continue;
        seen.add(Number(admin.id));
        const res = this.notifyUser(admin.id, { title, message, link, type });
        if (res) sent.push(res);
      }
      return sent;
    } catch (err) {
      console.warn('[NotificationService] notifyAdmins failed:', err.message);
      return [];
    }
  }

  /**
   * Send notifications to officers belonging to a specific department.
   */
  notifyDepartmentOfficers(departmentId, { title, message, link = '/officer-dashboard', type = 'info', excludeUserId = null }) {
    if (!departmentId) return [];
    try {
      db.load();
      const officerRoles = new Set(['officer', 'police_officer', 'cyber_crime_officer', 'field_officer', 'department_officer']);
      const officers = (db.data.users || []).filter(
        u =>
          officerRoles.has(u.role) &&
          Number(u.department_id) === Number(departmentId) &&
          (!excludeUserId || Number(u.id) !== Number(excludeUserId))
      );
      const sent = [];
      const seen = new Set();
      for (const officer of officers) {
        if (seen.has(Number(officer.id))) continue;
        seen.add(Number(officer.id));
        const res = this.notifyUser(officer.id, { title, message, link, type });
        if (res) sent.push(res);
      }
      return sent;
    } catch (err) {
      console.warn('[NotificationService] notifyDepartmentOfficers failed:', err.message);
      return [];
    }
  }
}

module.exports = new NotificationService();
