const express = require('express');
const Plan = require('../models/Plan');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/', requireAuth, async (req, res) => {
  const plan = await Plan.create({
    ownerId: req.user._id,
    name: req.body.name
  });
  res.status(201).json(plan);
});

router.get('/', requireAuth, async (req, res) => {
  const plans = await Plan.find({ ownerId: req.user._id });
  res.json(plans);
});

module.exports = router;
