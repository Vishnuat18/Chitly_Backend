const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET;

// SIGNUP
router.post('/signup', async (req, res) => {
  const { name, email, password } = req.body;

  if (!email || !password || !name)
    return res.status(400).json({ error: 'Missing fields' });

  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) return res.status(409).json({ error: 'User already exists' });

  const bcryptCost = Number(process.env.BCRYPT_COST || 8);
  const passwordHash = await bcrypt.hash(password, bcryptCost);

  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash
  });

  const token = jwt.sign({ sub: user._id }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token });
});

// LOGIN
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = jwt.sign({ sub: user._id }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token });
});

module.exports = router;
