require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const User = require('./models/User');
const Plan = require('./models/Plan');
const Chit = require('./models/Chit');
const Member = require('./models/Member');
const Feedback = require('./models/Feedback');

const app = express();

/* ================= CONFIG ================= */
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;

/* ================= MIDDLEWARE ================= */
app.use(express.json({ limit: '256kb' }));
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

/* ================= DB ================= */
mongoose.connect(MONGO_URI)
    .then(() => console.log('MongoDB connected'))
    .catch(err => {
        console.error('Mongo error:', err);
        process.exit(1);
    });

/* ================= AUTH MIDDLEWARE ================= */
function requireAuth(req, res, next) {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
        const token = auth.split(' ')[1];
        const payload = jwt.verify(token, JWT_SECRET);
        req.userId = payload.sub;
        next();
    } catch {
        res.status(401).json({ error: 'Invalid token' });
    }
}

/* ================= HEALTH ================= */
app.get('/', (_, res) => {
    res.json({ ok: true, service: 'ssk-chit-backend', message: 'API is running' });
});

app.get('/api', (_, res) => {
    res.json({ ok: true, service: 'ssk-chit-backend' });
});

/* ================= AUTH ================= */


// ADMIN LOGIN
app.post('/api/auth/admin-login', (req, res) => {
    const { email, password } = req.body;
    // Hardcoded credentials as per requirement
    if (email === 'adminlogin@gmail.com' && password === 'reset123') {
        const token = jwt.sign(
            { sub: 'admin', role: 'admin' },
            JWT_SECRET,
            { expiresIn: '1d' }
        );
        return res.json({ token, role: 'admin' });
    }
    return res.status(401).json({ error: 'Invalid admin credentials' });
});

// SIGNUP
app.post('/api/auth/signup', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        const lower = email.toLowerCase();

        const exists = await User.findOne({ email: lower });
        if (exists) {
            return res.status(409).json({
                error: 'User already exists with this email'
            });
        }

        const bcryptCost = Number(process.env.BCRYPT_COST || 8);
        const passwordHash = await bcrypt.hash(password, bcryptCost);


        const user = await User.create({
            name,
            email: lower,
            passwordHash,
            role: 'owner'
        });

        const token = jwt.sign(
            { sub: user._id },
            JWT_SECRET,
            { expiresIn: '365d' }
        );

        res.json({ token });

    } catch (err) {
        console.error('Signup error:', err);

        // Mongo duplicate safety
        if (err.code === 11000) {
            return res.status(409).json({ error: 'Email already exists' });
        }

        res.status(500).json({ error: 'Server error' });
    }
});

// LOGIN
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    // bcrypt.compare is already compatible with stored hashes (any cost)
    const ok = await bcrypt.compare(password, user.passwordHash);

    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign(
        { sub: user._id },
        JWT_SECRET,
        { expiresIn: '365d' }
    );

    res.json({ token });
});

// GOOGLE AUTH (Firebase)
app.post('/api/auth/google', async (req, res) => {
    try {
        const { email, name, googleId, photoURL } = req.body;

        if (!email || !googleId) {
            return res.status(400).json({ error: 'Email and Google ID are required' });
        }

        // Check if user exists by googleId or email
        let user = await User.findOne({
            $or: [{ googleId }, { email: email.toLowerCase() }]
        });

        if (user) {
            // If user exists but doesn't have googleId, link the account
            if (!user.googleId) {
                user.googleId = googleId;
                user.authProvider = 'google';
                if (photoURL && !user.profileImage) {
                    user.profileImage = photoURL;
                }
                await user.save();
            }
        } else {
            // Create new user
            user = await User.create({
                email: email.toLowerCase(),
                name: name || email.split('@')[0],
                googleId,
                authProvider: 'google',
                profileImage: photoURL,
                role: 'owner'
            });
        }

        // Generate JWT token
        const token = jwt.sign(
            { sub: user._id },
            JWT_SECRET,
            { expiresIn: '365d' }
        );

        res.json({ token });

    } catch (err) {
        console.error('Google auth error:', err);
        res.status(401).json({ error: 'Google authentication failed' });
    }
});

// GET CURRENT USER
app.get('/api/auth/me', requireAuth, async (req, res) => {
    try {
        const user = await User.findById(req.userId).select('-passwordHash');
        if (!user) return res.status(404).json({ error: 'User not found' });
        res.json(user);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// UPDATE PROFILE
app.put('/api/user/profile', requireAuth, async (req, res) => {
    try {
        const { name, companyName, mobile, country, state, city, profileImage } = req.body;

        const user = await User.findByIdAndUpdate(req.userId, {
            name, companyName, mobile, country, state, city, profileImage,
            profileComplete: true
        }, { new: true }).select('-passwordHash');

        res.json(user);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

/* ================= PLANS ================= */

app.post('/api/plans', requireAuth, async (req, res) => {
    const plan = await Plan.create({
        ownerId: req.userId,
        name: req.body.name
    });
    res.status(201).json(plan);
});

app.get('/api/plans', requireAuth, async (req, res) => {
    const plans = await Plan.find({ ownerId: req.userId })
        .sort({ createdAt: -1 })
        .lean();
    res.json(plans);
});

app.delete('/api/plans/:id', requireAuth, async (req, res) => {
    try {
        const plan = await Plan.findOneAndDelete({ _id: req.params.id, ownerId: req.userId });
        if (!plan) return res.status(404).json({ error: 'Plan not found' });

        // Cascade delete chits and members
        const chits = await Chit.find({ planId: req.params.id, ownerId: req.userId });
        const chitIds = chits.map(c => c._id);

        await Chit.deleteMany({ planId: req.params.id, ownerId: req.userId });
        await Member.deleteMany({ chitId: { $in: chitIds }, ownerId: req.userId });

        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

/* ================= CHITS ================= */

app.post('/api/chits', requireAuth, async (req, res) => {
    const { chitName, frequency, totalPeriods, startAmount, compoundAmount, startDate } = req.body;

    let schedule = [];
    if (startDate) {
        const s = new Date(startDate);
        for (let i = 0; i < totalPeriods; i++) {
            const dt = new Date(s);
            if (frequency === 'month') {
                dt.setMonth(s.getMonth() + i);
            } else {
                dt.setDate(s.getDate() + i * 7);
            }
            schedule.push(dt);
        }
    }

    const chit = await Chit.create({
        ownerId: req.userId,
        planId: req.body.planId,
        chitName,
        frequency,
        totalPeriods,
        startAmount,
        compoundAmount,
        startDate,
        schedule
    });
    res.status(201).json(chit);
});

app.get('/api/chits/:planId', requireAuth, async (req, res) => {
    const chits = await Chit.find({
        ownerId: req.userId,
        planId: req.params.planId
    }).lean();
    res.json(chits);
});

app.delete('/api/chits/:id', requireAuth, async (req, res) => {
    try {
        const chit = await Chit.findOneAndDelete({ _id: req.params.id, ownerId: req.userId });
        if (!chit) return res.status(404).json({ error: 'Chit not found' });

        // Cascade delete members
        await Member.deleteMany({ chitId: req.params.id, ownerId: req.userId });

        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});
/* ================= MEMBERS ================= */

// ADD MEMBER (creates full payments array)
app.post('/api/members', requireAuth, async (req, res) => {
    const chit = await Chit.findOne({
        _id: req.body.chitId,
        ownerId: req.userId
    });

    if (!chit) return res.status(404).json({ error: 'Chit not found' });

    const payments = [];

    for (let i = 0; i < chit.totalPeriods; i++) {
        const compound = chit.compoundAmount * i;
        payments.push({
            period: i + 1,
            baseAmount: chit.startAmount,
            compoundAmount: compound,
            totalAmount: chit.startAmount + compound,
            paid: false
        });
    }

    const member = await Member.create({
        ownerId: req.userId,
        chitId: chit._id,
        name: req.body.name,
        mobile: req.body.mobile,
        payments
    });

    res.status(201).json(member);
});


// LIST MEMBERS OF A CHIT (members.html)
app.get('/api/chits/:chitId/members', requireAuth, async (req, res) => {
    const members = await Member.find({
        ownerId: req.userId,
        chitId: req.params.chitId
    }).sort({ createdAt: 1 }).lean();

    res.json(members);
});


// MEMBER DETAIL + CHIT (memberdetails.html)
app.get('/api/members/detail/:memberId', requireAuth, async (req, res) => {
    const member = await Member.findOne({
        _id: req.params.memberId,
        ownerId: req.userId
    });

    if (!member) {
        return res.status(404).json({ error: 'Member not found' });
    }

    const chit = await Chit.findOne({
        _id: member.chitId,
        ownerId: req.userId
    }).lean();

    if (!chit) {
        return res.status(404).json({ error: 'Chit not found' });
    }

    // SELF-HEALING: Regenerate payments if missing
    if ((!member.payments || member.payments.length === 0) && chit.totalPeriods > 0) {
        console.log(`[Auto-Fix] Generating missing payments for member: ${member.name}`);
        const payments = [];
        for (let i = 0; i < chit.totalPeriods; i++) {
            const compound = chit.compoundAmount * i;
            const dueDate = (chit.schedule && chit.schedule[i]) ? chit.schedule[i] : undefined;
            payments.push({
                period: i + 1,
                baseAmount: chit.startAmount,
                compoundAmount: compound,
                totalAmount: chit.startAmount + compound,
                dueDate,
                paid: false
            });
        }
        member.payments = payments;
        await member.save();
    }

    // Prepare response with computed dueDates so client always receives them
    const memberObj = member.toObject();
    if (memberObj.payments && memberObj.payments.length > 0) {
        for (let i = 0; i < memberObj.payments.length; i++) {
            const p = memberObj.payments[i];
            if (!p.dueDate) {
                let computed = null;
                if (chit.schedule && chit.schedule[i]) computed = chit.schedule[i];
                else if (chit.startDate) {
                    const s = new Date(chit.startDate);
                    const dt = new Date(s);
                    if (chit.frequency === 'month') dt.setMonth(s.getMonth() + i);
                    else dt.setDate(s.getDate() + i * 7);
                    computed = dt;
                }
                if (computed) {
                    p.dueDate = computed.toISOString();
                } else {
                    p.dueDate = null;
                }
            } else {
                // normalize existing date to ISO string
                try { p.dueDate = new Date(p.dueDate).toISOString(); } catch (e) { p.dueDate = null; }
            }
            if (p.paidAt) {
                try { p.paidAt = new Date(p.paidAt).toISOString(); } catch (e) { p.paidAt = null; }
            }
        }
    }

    // Also normalize chit.schedule dates to ISO strings for convenience
    const chitObj = chit.toObject ? chit.toObject() : chit;
    if (chitObj.schedule && Array.isArray(chitObj.schedule)) {
        chitObj.schedule = chitObj.schedule.map(d => d ? new Date(d).toISOString() : null);
    }

    res.json({ member: memberObj, chit: chitObj });
});


// TOGGLE PAY / UNPAY (ONLY THIS FOR PAYMENTS)
app.put('/api/member/:id/pay/:period', requireAuth, async (req, res) => {
    const member = await Member.findOne({
        _id: req.params.id,
        ownerId: req.userId
    });

    if (!member) {
        return res.status(404).json({ error: 'Member not found' });
    }

    const periodNum = Number(req.params.period);
    const payment = member.payments.find(p => p.period === periodNum);

    if (!payment) {
        return res.status(404).json({ error: 'Invalid period' });
    }

    // If attempting to mark as PAID, ensure all previous periods are already paid
    if (!payment.paid) {
        const previousUnpaid = member.payments.filter(p => p.period < periodNum && !p.paid);
        if (previousUnpaid.length > 0) {
            const nextNeeded = Math.min(...previousUnpaid.map(p => p.period));
            return res.status(400).json({ error: `Cannot mark period ${periodNum} as PAID. Please mark period ${nextNeeded} first.` });
        }
        payment.paid = true;
        payment.paidAt = new Date();
    } else {
        // Unmarking is allowed
        payment.paid = false;
        payment.paidAt = null;
    }

    await member.save();
    res.json(member);
});


// DELETE MEMBER
app.delete('/api/member/:id', requireAuth, async (req, res) => {
    await Member.findOneAndDelete({
        _id: req.params.id,
        ownerId: req.userId
    });

    res.json({ ok: true });
});

/* ================= FEEDBACK ================= */

// CREATE FEEDBACK (User)
app.post('/api/feedback', requireAuth, async (req, res) => {
    try {
        const { message } = req.body;
        if (!message) return res.status(400).json({ error: 'Message required' });

        const user = await User.findById(req.userId);
        if (!user) return res.status(404).json({ error: 'User not found' });

        const feedback = await Feedback.create({
            userId: req.userId,
            userName: user.name,
            userEmail: user.email,
            message
        });

        res.json(feedback);
    } catch (err) {
        console.error('Feedback error:', err);
        res.status(500).json({ error: 'Failed to send feedback' });
    }
});

// GET MY FEEDBACK (User)
app.get('/api/feedback/mine', requireAuth, async (req, res) => {
    try {
        const list = await Feedback.find({ userId: req.userId }).sort({ createdAt: -1 });
        res.json(list);
    } catch (err) {
        res.status(500).json({ error: 'Error fetching feedback' });
    }
});

// GET ALL FEEDBACK (Admin)
app.get('/api/feedback', requireAuth, async (req, res) => {
    try {
        // Admin check (mock, relies on token role or specific userId if we had one)
        // Since we signed token with role='admin' in /admin-login
        // We can decode to check, but requireAuth just sets req.userId = sub ('admin')
        if (req.userId !== 'admin') {
            return res.status(403).json({ error: 'Admin only' });
        }

        const list = await Feedback.find().sort({ createdAt: -1 });
        res.json(list);
    } catch (err) {
        res.status(500).json({ error: 'Error fetching listing' });
    }
});

// REPLY TO FEEDBACK (Admin)
app.put('/api/feedback/:id/reply', requireAuth, async (req, res) => {
    try {
        if (req.userId !== 'admin') {
            return res.status(403).json({ error: 'Admin only' });
        }

        const { reply } = req.body;
        if (!reply) return res.status(400).json({ error: 'Reply text required' });

        const feedback = await Feedback.findByIdAndUpdate(
            req.params.id,
            { adminReply: reply, repliedAt: new Date() },
            { new: true }
        );

        res.json(feedback);
    } catch (err) {
        res.status(500).json({ error: 'Error sending reply' });
    }
});


/* ================= START ================= */
app.listen(PORT, () => {
    console.log(`🚀 API running on port ${PORT}`);
});
