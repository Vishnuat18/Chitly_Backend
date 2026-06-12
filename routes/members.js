const express = require('express');
const Member = require('../models/Member');
const Chit = require('../models/Chit');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/', requireAuth, async (req, res) => {
    const { chitId, name, mobile } = req.body;

    const chit = await Chit.findOne({ _id: chitId, ownerId: req.user._id });
    if (!chit) return res.status(400).json({ error: 'Invalid chitId' });

    // generate payments (ensure dueDate exists using chit.schedule or compute from chit.startDate)
    const payments = [];
    for (let i = 1; i <= chit.totalPeriods; i++) {
        const base = chit.startAmount;
        const compound = chit.compoundAmount * (i - 1);
        const total = base + compound;
        let dueDate = undefined;
        if (chit.schedule && chit.schedule[i - 1]) {
            dueDate = chit.schedule[i - 1];
        } else if (chit.startDate) {
            const s = new Date(chit.startDate);
            const dt = new Date(s);
            if (chit.frequency === 'month') dt.setMonth(s.getMonth() + (i - 1));
            else dt.setDate(s.getDate() + (i - 1) * 7);
            dueDate = dt;
        }
        payments.push({ period: i, baseAmount: base, compoundAmount: compound, totalAmount: total, dueDate });
    }

    const member = await Member.create({
        ownerId: req.user._id,
        chitId,
        name,
        mobile,
        payments
    });
    res.status(201).json(member);
});

router.get('/:chitId', requireAuth, async (req, res) => {
    const members = await Member.find({
        ownerId: req.user._id,
        chitId: req.params.chitId
    });
    res.json(members);
});
router.get('/:id', requireAuth, async (req, res) => {
    try {
        const member = await Member.findOne({
            _id: req.params.id,
            ownerId: req.userId
        });

        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        const chit = await Chit.findOne({
            _id: member.chitId,
            ownerId: req.userId
        });

        if (!chit) {
            return res.status(404).json({ error: 'Chit not found' });
        }

        res.json({ member, chit });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;
