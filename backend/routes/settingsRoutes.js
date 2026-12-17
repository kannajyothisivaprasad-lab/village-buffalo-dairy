const express = require('express');
const multer = require('multer');
const path = require('path');
const { body } = require('express-validator');
const settingsController = require('../controllers/settingsController');
const { authenticateManager } = require('../middleware/authMiddleware');
const { asyncHandler, handleValidationErrors, AppError } = require('../middleware/errorMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.resolve(__dirname, '..', 'uploads'));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.png').toLowerCase();
    cb(null, `dairy-logo-${req.dairyId}-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new AppError('Only PNG, JPG, or WEBP logo images are allowed.', 422));
    }
    cb(null, true);
  },
});

const router = express.Router();
router.use(authenticateManager);

router.get('/', asyncHandler(settingsController.getSettings));
router.put(
  '/',
  [
    body('dairyName').optional().trim().notEmpty().withMessage('Dairy Name cannot be empty'),
    body('contactNumber')
      .optional()
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Enter a valid 10-digit contact number'),
  ],
  handleValidationErrors,
  asyncHandler(settingsController.updateSettings)
);
router.post('/logo', upload.single('logo'), asyncHandler(settingsController.uploadLogo));
router.get('/audit-logs', asyncHandler(settingsController.getAuditLogs));

module.exports = router;
