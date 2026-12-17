const express = require('express');
const { body } = require('express-validator');
const paymentController = require('../controllers/paymentController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

router.get('/', asyncHandler(paymentController.listPayments));
router.get('/balances', asyncHandler(paymentController.getFarmerBalances));
router.get('/:id', asyncHandler(paymentController.getPaymentById));
router.post(
  '/',
  [
    body('farmerId').isInt({ gt: 0 }).withMessage('Valid farmer is required'),
    body('paymentMethod').isIn(['CASH', 'UPI', 'BANK_TRANSFER']).withMessage('Method must be CASH, UPI, or BANK_TRANSFER'),
    body('amount').isFloat({ gt: 0 }).withMessage('Payment amount must be greater than 0'),
    body('otherCharges').optional().isNumeric().withMessage('Other charges must be numeric'),
  ],
  handleValidationErrors,
  asyncHandler(paymentController.createPayment)
);

module.exports = router;
