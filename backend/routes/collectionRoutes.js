const express = require('express');
const { body } = require('express-validator');
const collectionController = require('../controllers/collectionController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

router.get('/', asyncHandler(collectionController.listCollections));
router.get('/:id', asyncHandler(collectionController.getCollectionById));

router.post(
  '/',
  [
    body('collectionDate').isISO8601().withMessage('Valid collection date (YYYY-MM-DD) is required'),
    body('shift').isIn(['MORNING', 'EVENING', 'morning', 'evening']).withMessage('Shift must be MORNING or EVENING'),
    body('quantityLitres').isFloat({ gt: 0, max: 10000 }).withMessage('Quantity in litres must be greater than 0'),
    body('fat').isFloat({ min: 1, max: 15 }).withMessage('Buffalo FAT % must be between 1.0 and 15.0'),
    body('snf').optional({ values: 'null' }).isFloat({ min: 4, max: 15 }).withMessage('Invalid SNF value'),
    body('cnf').optional({ values: 'null' }).isFloat({ min: 1, max: 15 }).withMessage('Invalid CNF value'),
    body('rate').optional({ values: 'null' }).isFloat({ gt: 0 }).withMessage('Rate must be greater than 0'),
  ],
  handleValidationErrors,
  asyncHandler(collectionController.createCollection)
);

router.put(
  '/:id',
  [
    body('correctionReason').trim().notEmpty().withMessage('Authorized correction reason is required'),
    body('quantityLitres').optional().isFloat({ gt: 0, max: 10000 }).withMessage('Quantity must be > 0'),
    body('fat').optional().isFloat({ min: 1, max: 15 }).withMessage('FAT must be between 1.0 and 15.0'),
    body('rate').optional().isFloat({ gt: 0 }).withMessage('Rate must be > 0'),
  ],
  handleValidationErrors,
  asyncHandler(collectionController.updateCollection)
);

router.delete('/:id', asyncHandler(collectionController.deleteCollection));

module.exports = router;
