const express = require('express');
const { body } = require('express-validator');
const farmerController = require('../controllers/farmerController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();
router.use(authenticateManager);

const farmerValidation = [
  body('firstName').trim().notEmpty().withMessage('First Name is required'),
  body('lastName').trim().notEmpty().withMessage('Last Name is required'),
  body('farmerCode').trim().notEmpty().withMessage('Farmer Code is required').isLength({ max: 40 }),
  body('mobileNumber')
    .trim()
    .matches(/^[6-9]\d{9}$/)
    .withMessage('Enter a valid 10-digit mobile number'),
  body('village').trim().notEmpty().withMessage('Village is required'),
  body('shiftAvailability')
    .optional()
    .isIn(['MORNING', 'EVENING', 'BOTH'])
    .withMessage('Invalid milk availability shift'),
  body('aadhaarNumber')
    .optional({ values: 'falsy' })
    .matches(/^\d{12}$/)
    .withMessage('Aadhaar number must be 12 digits'),
  body('email').optional({ values: 'falsy' }).isEmail().withMessage('Invalid email address'),
  body('openingBalance').optional().isNumeric().withMessage('Opening balance must be a number'),
];

router.get('/', asyncHandler(farmerController.listFarmers));
router.get('/lookup/:code', asyncHandler(farmerController.lookupFarmerByCode));
router.get('/:id', asyncHandler(farmerController.getFarmerById));
router.post('/', farmerValidation, handleValidationErrors, asyncHandler(farmerController.createFarmer));
router.put('/:id', farmerValidation, handleValidationErrors, asyncHandler(farmerController.updateFarmer));
router.delete('/:id', asyncHandler(farmerController.deleteFarmer));

module.exports = router;
