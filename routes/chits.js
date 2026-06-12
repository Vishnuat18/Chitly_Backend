const express = require('express');
const Chit = require('../models/Chit');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/', requireAuth, async (req, res) => {
  const { startDate, frequency, totalPeriods } = req.body;

  // compute schedule if startDate provided
  let schedule = [];
  if (startDate) {
    const s = new Date(startDate);
    for (let i = 0; i < totalPeriods; i++) {
      const d = new Date(s);
      if (frequency === 'month') d.setMonth(s.getMonth() + i);
      else d.setDate(s.getDate() + i * 7);
      schedule.push(d);
    }
  }

  const chit = await Chit.create({
    ownerId: req.user._id,
    ...req.body,
    startDate: startDate ? new Date(startDate) : undefined,
    schedule
  });
  res.status(201).json(chit);
});

router.get('/:planId', requireAuth, async (req, res) => {
  const chits = await Chit.find({
    ownerId: req.user._id,
    planId: req.params.planId
  });
  res.json(chits);
});

module.exports = router;
