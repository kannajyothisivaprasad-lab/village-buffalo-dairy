const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors } = require('../middleware/errorMiddleware');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
  },
});

router.get('/registration-status', asyncHandler(authController.getRegistrationStatus));

router.post(
  '/register',
  authLimiter,
  [
    body('fullName')
      .trim()
      .notEmpty()
      .withMessage('Full Name is required')
      .isLength({ min: 2, max: 150 })
      .withMessage('Full Name must be between 2 and 150 characters'),
    body('mobileNumber')
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Enter a valid 10-digit Indian mobile number'),
    body('email')
      .trim()
      .notEmpty()
      .withMessage('Email Address is required')
      .isEmail()
      .withMessage('Please enter a valid email address'),
    body('username')
      .trim()
      .isLength({ min: 3, max: 80 })
      .withMessage('Username must be 3 to 80 characters')
      .matches(/^[a-zA-Z0-9._-]+$/)
      .withMessage('Username can only contain letters, numbers, dots, underscores, or hyphens'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters long'),
    body('confirmPassword').notEmpty().withMessage('Confirm Password is required'),
    body('dairyName').optional({ values: 'falsy' }).trim().isLength({ max: 160 }),
    body('village').optional({ values: 'falsy' }).trim().isLength({ max: 120 }),
    body('district').optional({ values: 'falsy' }).trim().isLength({ max: 120 }),
    body('state').optional({ values: 'falsy' }).trim().isLength({ max: 120 }),
    body('registrationCode').optional({ values: 'falsy' }).trim().isLength({ max: 64 }),
  ],
  handleValidationErrors,
  asyncHandler(authController.register)
);

router.post(
  '/login',
  authLimiter,
  [
    body('username').trim().notEmpty().withMessage('Username or Mobile Number is required'),
    body('password').notEmpty().withMessage('Password is required'),
    body('rememberMe').optional().isBoolean(),
  ],
  handleValidationErrors,
  asyncHandler(authController.login)
);

router.post('/logout', asyncHandler(authController.logout));
router.get('/me', authenticateManager, asyncHandler(authController.getMe));

router.put(
  '/profile',
  authenticateManager,
  [
    body('fullName').trim().notEmpty().withMessage('Manager Full Name is required'),
    body('mobileNumber')
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Enter a valid 10-digit Indian mobile number'),
    body('email').optional({ values: 'falsy' }).isEmail().withMessage('Invalid email address'),
    body('newPassword')
      .optional({ values: 'falsy' })
      .isLength({ min: 8 })
      .withMessage('New password must be at least 8 characters long'),
  ],
  handleValidationErrors,
  asyncHandler(authController.updateProfile)
);

module.exports = router;
