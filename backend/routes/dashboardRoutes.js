const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorMiddleware');

const router = express.Router();

router.use(authenticateManager);
router.get('/summary', asyncHandler(dashboardController.getDashboardSummary));

module.exports = router;
