const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { requireRoles } = require('../middleware/roleMiddleware');

router.use(authMiddleware);
router.use(requireRoles('admin'));

router.get('/complaints', (req, res) => adminController.getAllComplaints(req, res));
router.delete('/complaints/:id', (req, res) => adminController.deleteComplaint(req, res));
router.patch('/complaints/:id/department', (req, res) => adminController.overrideDepartment(req, res));
router.patch('/complaints/:id/priority', (req, res) => adminController.overridePriority(req, res));
router.patch('/complaints/:id/category', (req, res) => adminController.overrideCategory(req, res));
router.patch('/complaints/:id/officer', (req, res) => adminController.assignOfficer(req, res));
router.get('/departments', (req, res) => adminController.getDepartments(req, res));
router.get('/officers', (req, res) => adminController.getOfficers(req, res));
router.get('/citizens', (req, res) => adminController.getCitizens(req, res));
router.delete('/users/:id', (req, res) => adminController.deleteUser(req, res));
router.post('/sla/evaluate', (req, res) => adminController.triggerSLAEvaluation(req, res));

module.exports = router;
