// backend/routes/documentRoutes.js
const express = require('express');
const router = express.Router();
const {
  getDocuments,
  getDocumentById,
  createDocument,
  updateDocument,
} = require('../controllers/documentController');

router.route('/').get(getDocuments).post(createDocument);
router.route('/:id').get(getDocumentById).put(updateDocument);

module.exports = router;
