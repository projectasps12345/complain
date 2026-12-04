const path = require('path');
const db = require('../models/db');
const escalationService = require('../services/escalationService');
const notificationService = require('../services/notificationService');
const cloudinaryService = require('../services/cloudinaryService');

class AdminController {
  /**
   * Get all complaints with advanced administrative filtering and pagination
   */
  getAllComplaints(req, res) {
    try {
      const { 
        status, 
        category, 
        priority, 
        department_id, 
        ward, 
        district,
        municipality,
        block,
        gram_panchayat,
        police_station,
        is_escalated, 
        search, 
        clearance_tier
      } = req.query;
      let complaints = db.prepare('SELECT * FROM complaints').all();

      if (status && status !== 'all') {
        complaints = complaints.filter(c => c.status === status);
      }
      if (category && category !== 'all') {
        complaints = complaints.filter(c => c.category === category);
      }
      if (priority && priority !== 'all') {
        complaints = complaints.filter(c => c.priority === priority);
      }
      if (department_id && department_id !== 'all') {
        complaints = complaints.filter(c => c.department_id === Number(department_id));
      }
      if (ward && ward !== 'all') {
        complaints = complaints.filter(c => (c.ward || '').toLowerCase() === ward.toLowerCase());
      }
      if (district && district !== 'all') {
        complaints = complaints.filter(c => (c.district || '').toLowerCase() === district.toLowerCase());
      }
      if (municipality && municipality !== 'all') {
        complaints = complaints.filter(c => (c.municipality || '').toLowerCase().includes(municipality.toLowerCase()));
      }
      if (block && block !== 'all') {
        complaints = complaints.filter(c => (c.block || '').toLowerCase().includes(block.toLowerCase()));
      }
      if (gram_panchayat && gram_panchayat !== 'all') {
        complaints = complaints.filter(c => (c.gram_panchayat || '').toLowerCase().includes(gram_panchayat.toLowerCase()));
      }
      if (police_station && police_station !== 'all') {
        complaints = complaints.filter(c => (c.police_station || '').toLowerCase().includes(police_station.toLowerCase()));
      }
      if (is_escalated === 'true' || is_escalated === '1') {
        complaints = complaints.filter(c => c.is_escalated === 1 || c.escalation_level > 0);
      }
      if (search && search.trim()) {
        const s = search.toLowerCase().trim();
        complaints = complaints.filter(c =>
          (c.tracking_id || '').toLowerCase().includes(s) ||
          String(c.id || '') === s ||
          (c.title || '').toLowerCase().includes(s) ||
          (c.description || '').toLowerCase().includes(s) ||
          (c.district || '').toLowerCase().includes(s) ||
          (c.subdivision || '').toLowerCase().includes(s) ||
          (c.municipality || '').toLowerCase().includes(s) ||
          (c.ward || '').toLowerCase().includes(s) ||
          (c.block || '').toLowerCase().includes(s) ||
          (c.gram_panchayat || '').toLowerCase().includes(s) ||
          (c.village || '').toLowerCase().includes(s) ||
          (c.police_station || '').toLowerCase().includes(s) ||
          (c.postal_code || '').toLowerCase().includes(s) ||
          (c.category || '').toLowerCase().includes(s) ||
          (c.department_name || '').toLowerCase().includes(s) ||
          (c.address || '').toLowerCase().includes(s)
        );
      }

      complaints = complaints.map(c => {
        const evidence = db.getEvidenceByComplaintId(c.id);
        const visualAnalyses = db.getVisualAnalysisByComplaintId(c.id);
        return {
          ...c,
          evidence,
          visual_analyses: visualAnalyses
        };
      });

      if (clearance_tier && clearance_tier !== 'all') {
        complaints = complaints.filter(c => {
          const analyses = c.visual_analyses || [];
          return analyses.some(v => v.clearance_tier === clearance_tier);
        });
      }

      res.json({
        total: complaints.length,
        complaints
      });
    } catch (err) {
      console.error('Admin complaints fetch error:', err);
      res.status(500).json({ error: 'Failed to fetch complaints' });
    }
  }

  /**
   * Manual override of Department
   */
  overrideDepartment(req, res) {
    try {
      const { id } = req.params;
      const { department_id, reason } = req.body;

      const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
      if (!complaint) {
        return res.status(404).json({ error: 'Complaint not found' });
      }

      const dept = db.prepare('SELECT * FROM departments WHERE id = ?').get(department_id);
      if (!dept) {
        return res.status(400).json({ error: 'Department does not exist' });
      }

      db.prepare(`
        UPDATE complaints
        SET department_id = ?,
            officer_id = NULL,
            status = 'Assigned',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(dept.id, complaint.id);

      db.prepare(`
        INSERT INTO complaint_timeline (complaint_id, status, notes, updated_by_name, updated_by_user_id)
        VALUES (?, 'Assigned', ?, ?, ?)
      `).run(
        complaint.id,
        `Admin department override: Reassigned to ${dept.name}. Reason: ${reason || 'Administrative routing adjustment'}.`,
        req.user.name || 'Admin',
        req.user.id
      );

      if (complaint.citizen_id) {
        notificationService.notifyUser(complaint.citizen_id, {
          title: 'Department Updated',
          message: `Your complaint #${complaint.tracking_id} was reassigned to ${dept.name} by Admin.`,
          link: `/complaints/${complaint.id}`,
          type: 'info'
        });
      }
      notificationService.notifyDepartmentOfficers(dept.id, {
        title: 'New Departmental Case Routed',
        message: `Admin routed #${complaint.tracking_id} (${complaint.category}) to ${dept.name}.`,
        link: `/officer-dashboard`,
        type: complaint.priority === 'CRITICAL' ? 'critical' : 'info'
      });

      const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaint.id);
      res.json({
        message: `Department reassigned to ${dept.name}`,
        complaint: updated
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to override department' });
    }
  }

  /**
   * Manual override of Priority (e.g. following AI visual inspection)
   */
  overridePriority(req, res) {
    try {
      const { id } = req.params;
      const { priority, reason } = req.body;

      const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

      const validPriorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
      if (!validPriorities.includes(priority)) {
        return res.status(400).json({ error: 'Invalid priority level. Must be LOW, MEDIUM, HIGH, or CRITICAL.' });
      }

      const slaHours = priority === 'CRITICAL' ? 24 : (priority === 'HIGH' ? 48 : (priority === 'MEDIUM' ? 72 : 120));
      const slaDeadline = new Date(Date.now() + slaHours * 60 * 60 * 1000).toISOString();

      db.prepare(`
        UPDATE complaints
        SET priority = ?,
            final_priority = ?,
            admin_override = 1,
            admin_override_reason = ?,
            sla_deadline = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(priority, priority, reason || 'Manual administrative risk adjustment', slaDeadline, complaint.id);

      db.prepare(`
        INSERT INTO complaint_timeline (complaint_id, status, notes, updated_by_name, updated_by_user_id)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        complaint.id,
        complaint.status,
        `Admin priority override: Updated from ${complaint.priority} to ${priority}. Reason: ${reason || 'Manual administrative risk adjustment'}.`,
        req.user.name || 'Admin',
        req.user.id
      );

      const pType = priority === 'CRITICAL' ? 'critical' : priority === 'HIGH' ? 'warning' : 'info';
      if (complaint.citizen_id) {
        notificationService.notifyUser(complaint.citizen_id, {
          title: `Priority Updated to ${priority}`,
          message: `Admin updated #${complaint.tracking_id} priority to ${priority} (${slaHours}h SLA).`,
          link: `/complaints/${complaint.id}`,
          type: pType
        });
      }
      if (complaint.officer_id) {
        notificationService.notifyUser(complaint.officer_id, {
          title: `Admin Priority Override (${priority})`,
          message: `Admin changed #${complaint.tracking_id} priority to ${priority}.`,
          link: `/complaints/${complaint.id}`,
          type: pType
        });
      }

      const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaint.id);
      res.json({ message: `Priority overridden to ${priority}`, complaint: updated });
    } catch (err) {
      res.status(500).json({ error: 'Failed to override priority' });
    }
  }

  /**
   * Manual override of Category
   */
  overrideCategory(req, res) {
    try {
      const { id } = req.params;
      const { category, subcategory, reason } = req.body;

      const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

      db.prepare(`
        UPDATE complaints
        SET category = ?,
            final_department = ?,
            subcategory = ?,
            admin_override = 1,
            admin_override_reason = ?,
            reviewed_by = ?,
            reviewed_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(category, category, subcategory || null, reason || 'Manual administrative category adjustment', req.user?.name || 'Admin', complaint.id);

      db.prepare(`
        INSERT INTO complaint_timeline (complaint_id, status, notes, updated_by_name, updated_by_user_id)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        complaint.id,
        complaint.status,
        `Admin category override: Changed to ${category} (${subcategory || 'General'}). Reason: ${reason || 'Manual category correction'}.`,
        req.user.name || 'Admin',
        req.user.id
      );

      const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaint.id);
      res.json({ message: `Category updated to ${category}`, complaint: updated });
    } catch (err) {
      res.status(500).json({ error: 'Failed to override category' });
    }
  }

  /**
   * Assign or Reassign Field Officer
   */
  assignOfficer(req, res) {
    try {
      const { id } = req.params;
      const { officer_id } = req.body;

      const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

      const officer = db.prepare('SELECT * FROM users WHERE id = ? AND role = ?').get(officer_id, 'officer');
      if (!officer) return res.status(400).json({ error: 'Officer not found' });

      db.prepare(`
        UPDATE complaints
        SET officer_id = ?,
            status = 'Assigned',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(officer.id, complaint.id);

      db.prepare(`
        INSERT INTO complaint_timeline (complaint_id, status, notes, updated_by_name, updated_by_user_id)
        VALUES (?, 'Assigned', ?, ?, ?)
      `).run(
        complaint.id,
        `Assigned to Field Officer: ${officer.name}.`,
        req.user.name || 'Admin',
        req.user.id
      );

      notificationService.notifyUser(officer.id, {
        title: 'New Task Assigned',
        message: `You have been assigned to complaint #${complaint.tracking_id} (${complaint.category}).`,
        link: `/officer-dashboard`,
        type: complaint.priority === 'CRITICAL' ? 'critical' : 'info'
      });

      if (complaint.citizen_id) {
        notificationService.notifyUser(complaint.citizen_id, {
          title: 'Field Officer Assigned',
          message: `Officer ${officer.name} has been assigned to your complaint #${complaint.tracking_id}.`,
          link: `/complaints/${complaint.id}`,
          type: 'info'
        });
      }

      const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaint.id);
      res.json({ message: `Assigned to ${officer.name}`, complaint: updated });
    } catch (err) {
      res.status(500).json({ error: 'Failed to assign officer' });
    }
  }

  /**
   * Get all departments
   */
  getDepartments(req, res) {
    try {
      const departments = db.prepare('SELECT * FROM departments').all();
      res.json({ departments });
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch departments' });
    }
  }

  /**
   * Get all field officers
   */
  getOfficers(req, res) {
    try {
      const officers = db.prepare("SELECT id, name, email, role, phone, department_id, ward FROM users WHERE role IN ('officer', 'police_officer', 'cyber_crime_officer', 'field_officer', 'department_officer')").all();
      res.json({ officers });
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch officers' });
    }
  }

  /**
   * Manually trigger SLA watchdog
   */
  triggerSLAEvaluation(req, res) {
    try {
      const result = escalationService.checkAndEscalate();
      res.json({
        message: 'SLA evaluation executed',
        ...result
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to trigger SLA evaluation' });
    }
  }

  async cleanupEvidenceAssets(deletedEvidence = [], deletedComplaint = null) {
    const assetCleanups = (deletedEvidence || [])
      .filter(ev => ev && ev.cloudinary_public_id)
      .map(ev =>
        cloudinaryService
          .deleteEvidence(ev.cloudinary_public_id, ev.resource_type || 'image')
          .catch(() => {})
      );

    if (deletedComplaint) {
      for (const legacyUrl of [deletedComplaint.image_url, deletedComplaint.resolution_image_url]) {
        if (typeof legacyUrl === 'string' && legacyUrl.startsWith('/uploads/')) {
          const filename = path.basename(legacyUrl);
          assetCleanups.push(
            cloudinaryService.deleteEvidence(`local_civicpulse_${filename}`, 'image').catch(() => {})
          );
        }
      }
    }

    if (assetCleanups.length > 0) {
      await Promise.allSettled(assetCleanups);
    }
  }

  /**
   * List all registered citizens with full profile details and filed complaint summaries (Admin Only)
   */
  getCitizens(req, res) {
    try {
      const { search } = req.query;
      const users = db.prepare("SELECT id, name, email, role, phone, department_id, ward, created_at FROM users").all();
      const complaints = db.prepare('SELECT * FROM complaints').all();
      const feedback = db.prepare('SELECT * FROM feedback').all();

      const complaintsByCitizen = new Map();
      for (const c of complaints) {
        const cid = Number(c.citizen_id);
        if (!cid) continue;
        if (!complaintsByCitizen.has(cid)) complaintsByCitizen.set(cid, []);
        complaintsByCitizen.get(cid).push(c);
      }

      const feedbackCountByCitizen = new Map();
      for (const f of feedback) {
        const cid = Number(f.citizen_id);
        if (!cid) continue;
        feedbackCountByCitizen.set(cid, (feedbackCountByCitizen.get(cid) || 0) + 1);
      }

      let citizens = users
        .filter(u => String(u.role || '').toLowerCase() === 'citizen')
        .map(u => {
          const uid = Number(u.id);
          const userComplaints = (complaintsByCitizen.get(uid) || [])
            .slice()
            .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

          const resolvedCount = userComplaints.filter(c => c.status === 'Resolved').length;
          const criticalCount = userComplaints.filter(c => c.priority === 'CRITICAL').length;
          const escalatedCount = userComplaints.filter(c => c.is_escalated === 1 || c.escalation_level > 0).length;
          const activeCount = userComplaints.filter(c => !['Resolved', 'Rejected', 'Closed'].includes(c.status)).length;

          return {
            id: u.id,
            name: u.name || 'Citizen User',
            email: u.email || '',
            phone: u.phone || '',
            role: u.role,
            ward: u.ward || '',
            created_at: u.created_at || null,
            updated_at: u.updated_at || null,
            total_complaints: userComplaints.length,
            active_complaints: activeCount,
            resolved_complaints: resolvedCount,
            critical_complaints: criticalCount,
            escalated_complaints: escalatedCount,
            feedback_count: feedbackCountByCitizen.get(uid) || 0,
            complaints: userComplaints.map(c => ({
              id: c.id,
              tracking_id: c.tracking_id,
              title: c.title,
              category: c.category,
              subcategory: c.subcategory,
              status: c.status,
              priority: c.priority,
              district: c.district,
              ward: c.ward,
              created_at: c.created_at,
              resolved_at: c.resolved_at || null
            }))
          };
        })
        .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      if (search && search.trim()) {
        const q = search.toLowerCase().trim();
        citizens = citizens.filter(c =>
          String(c.id || '') === q ||
          (c.name || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.ward || '').toLowerCase().includes(q)
        );
      }

      res.json({ total: citizens.length, citizens });
    } catch (err) {
      console.error('Admin citizens fetch error:', err);
      res.status(500).json({ error: 'Failed to fetch citizens' });
    }
  }

  /**
   * Delete a citizen/user account and cascade-clean associated complaints & assets (Admin Only)
   */
  async deleteUser(req, res) {
    try {
      if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: Only administrators can delete users.' });
      }

      const targetId = Number(req.params.id);
      if (!Number.isFinite(targetId)) {
        return res.status(400).json({ error: 'Invalid user ID.' });
      }
      if (targetId === Number(req.user.id)) {
        return res.status(400).json({ error: 'Administrators cannot delete their own active account.' });
      }

      const existing = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(targetId);
      if (!existing) {
        return res.status(404).json({ error: 'User not found' });
      }
      if (String(existing.role || '').toLowerCase() === 'admin') {
        return res.status(403).json({ error: 'Forbidden: Cannot delete administrator accounts.' });
      }

      const result = db.deleteUserById(targetId);
      if (!result) {
        return res.status(404).json({ error: 'User not found' });
      }

      await this.cleanupEvidenceAssets(result.deletedEvidence);

      res.json({
        success: true,
        message: `User ${result.deletedUser.name || result.deletedUser.email || targetId} deleted permanently.`,
        deleted_id: result.deletedUser.id,
        deleted_complaints_count: result.deletedComplaintsCount
      });
    } catch (err) {
      console.error('Admin delete user error:', err);
      res.status(500).json({ error: 'Failed to delete user' });
    }
  }

  /**
   * Delete a complaint / case and cascade-clean associated records and evidence (Admin Only)
   */
  async deleteComplaint(req, res) {
    try {
      if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: Only administrators can delete complaints.' });
      }

      const { id } = req.params;
      const result = db.deleteComplaintById(id);
      if (!result) {
        return res.status(404).json({ error: 'Complaint not found' });
      }

      const { deletedComplaint, deletedEvidence, counts } = result;
      await this.cleanupEvidenceAssets(deletedEvidence, deletedComplaint);

      res.json({
        success: true,
        message: `Complaint #${deletedComplaint.tracking_id || deletedComplaint.id} deleted permanently.`,
        deleted_id: deletedComplaint.id,
        tracking_id: deletedComplaint.tracking_id || null,
        cleanup: counts
      });
    } catch (err) {
      console.error('Admin delete complaint error:', err);
      res.status(500).json({ error: 'Failed to delete complaint' });
    }
  }
}

module.exports = new AdminController();
