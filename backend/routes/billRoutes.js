const express = require('express');
const { body } = require('express-validator');
const billController = require('../controllers/billController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

router.get('/', asyncHandler(billController.listBills));
router.get('/:id', asyncHandler(billController.getBillById));
router.post(
  '/',
  [
    body('billingPeriod')
      .optional()
      .isIn(['DAILY', 'TEN_DAY', 'MONTHLY'])
      .withMessage('Billing period must be DAILY, TEN_DAY, or MONTHLY'),
  ],
  handleValidationErrors,
  asyncHandler(billController.generateBills)
);

module.exports = router;
