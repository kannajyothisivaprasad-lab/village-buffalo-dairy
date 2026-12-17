const express = require('express');
const { body } = require('express-validator');
const productController = require('../controllers/productController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

router.get('/', asyncHandler(productController.listProducts));
router.post(
  '/',
  [
    body('productName').trim().notEmpty().withMessage('Product name is required'),
    body('productCode').trim().notEmpty().withMessage('Product code is required'),
    body('purchasePrice').isFloat({ min: 0 }).withMessage('Purchase price must be 0 or greater'),
    body('sellingPrice').isFloat({ gt: 0 }).withMessage('Selling price must be greater than 0'),
    body('stockQuantity').optional().isFloat({ min: 0 }).withMessage('Stock quantity cannot be negative'),
  ],
  handleValidationErrors,
  asyncHandler(productController.createProduct)
);
router.put('/:id', asyncHandler(productController.updateProduct));
router.delete('/:id', asyncHandler(productController.deleteProduct));

router.get('/sales', asyncHandler(productController.listProductSales));
router.post(
  '/sales',
  [
    body('productId').isInt({ gt: 0 }).withMessage('Product is required'),
    body('quantity').isFloat({ gt: 0 }).withMessage('Sale quantity must be greater than 0'),
    body('paymentStatus')
      .optional()
      .isIn(['PAID', 'PENDING', 'PARTIAL', 'CREDIT'])
      .withMessage('Invalid payment status'),
  ],
  handleValidationErrors,
  asyncHandler(productController.createProductSale)
);
router.put('/sales/:saleId/payment', asyncHandler(productController.updateSalePayment));

module.exports = router;
