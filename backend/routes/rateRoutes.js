const express = require('express');
const { body } = require('express-validator');
const rateController = require('../controllers/rateController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

router.get('/', asyncHandler(rateController.getRateCharts));
router.get('/preview', asyncHandler(rateController.previewRateCalculation));

router.post(
  '/',
  [
    body('chartName').trim().notEmpty().withMessage('Rate chart name is required'),
    body('baseRate').isFloat({ gt: 0 }).withMessage('Base rate must be greater than 0'),
    body('calculationMethod')
      .optional()
      .isIn(['RATE_FAT_QTY_DIV_10', 'PER_LITRE_STEP'])
      .withMessage('Invalid calculation method'),
  ],
  handleValidationErrors,
  asyncHandler(rateController.createRateChart)
);

router.put(
  '/:id',
  [
    body('baseRate').optional().isFloat({ gt: 0 }).withMessage('Base rate must be greater than 0'),
    body('calculationMethod')
      .optional()
      .isIn(['RATE_FAT_QTY_DIV_10', 'PER_LITRE_STEP'])
      .withMessage('Invalid calculation method'),
  ],
  handleValidationErrors,
  asyncHandler(rateController.updateRateChart)
);

module.exports = router;
