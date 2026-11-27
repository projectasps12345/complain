const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const { authMiddleware } = require('../middleware/authMiddleware');

router.get('/', authMiddleware, (req, res) => notificationController.getMyNotifications(req, res));
router.patch('/read-all', authMiddleware, (req, res) => notificationController.markAllAsRead(req, res));
router.patch('/:id/read', authMiddleware, (req, res) => notificationController.markAsRead(req, res));
router.delete('/:id', authMiddleware, (req, res) => notificationController.deleteOne(req, res));
router.delete('/', authMiddleware, (req, res) => notificationController.clearRead(req, res));

module.exports = router;
