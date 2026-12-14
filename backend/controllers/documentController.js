const Document = require('../models/Document');

// @desc    Get all documents (metadata only for browser view)
// @route   GET /api/documents
exports.getDocuments = async (req, res) => {
  try {
    const docs = await Document.find({}, 'title owner updatedAt createdAt').sort({ updatedAt: -1 });
    res.status(200).json({ success: true, data: docs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single document with full AST
// @route   GET /api/documents/:id
exports.getDocumentById = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    res.status(200).json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a new document
// @route   POST /api/documents
exports.createDocument = async (req, res) => {
  try {
    const doc = await Document.create({
      title: req.body.title || 'Untitled Technical Spec',
      owner: req.body.owner || 'Engineer_A',
    });
    res.status(201).json({ success: true, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update document title or AST tree (triggers recursive pre-save validation)
// @route   PUT /api/documents/:id
exports.updateDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    if (req.body.title !== undefined) doc.title = req.body.title;
    if (req.body.astRoot !== undefined) doc.astRoot = req.body.astRoot;

    const updatedDoc = await doc.save(); // Triggers recursive pre-save hook
    res.status(200).json({ success: true, data: updatedDoc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
