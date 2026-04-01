const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');

// Middleware to verify authentication
const isAuthenticated = (req, res, next) => {
  if (req.session && req.session.user) {
    return next();
  }
  res.status(401).json({ error: 'No autorizado' });
};

// Chat endpoint
router.post('/chat', isAuthenticated, aiController.handleChatMessage);

module.exports = router;
