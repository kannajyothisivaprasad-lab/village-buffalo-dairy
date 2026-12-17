const express = require('express');
const { body } = require('express-validator');
const receiptController = require('../controllers/receiptController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

router.get('/', asyncHandler(receiptController.listReceipts));
router.get('/:id', asyncHandler(receiptController.getReceiptById));
router.post(
  '/',
  [
    body('receiptType').optional().isIn(['DAILY', 'TEN_DAY', 'daily', 'ten_day']).withMessage('Invalid receipt type'),
    body('layoutFormat').optional().isIn(['80MM', 'A5', '80mm', 'a5']).withMessage('Invalid layout format'),
  ],
  handleValidationErrors,
  asyncHandler(receiptController.createReceipt)
);
router.post('/:id/reprint', asyncHandler(receiptController.reprintReceipt));

module.exports = router;
