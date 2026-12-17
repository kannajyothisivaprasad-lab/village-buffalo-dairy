const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

router.get('/daily', asyncHandler(reportController.getDailyReport));
router.get('/10-day/:farmerId', asyncHandler(reportController.getTenDaySummary));

module.exports = router;
