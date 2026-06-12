// backend/scripts/seedAdmin.js
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Try to load backend/.env first (this script lives in backend/scripts)
const envPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
} else {
    // fallback to default lookup (process.cwd)
    dotenv.config();
}

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

// load User model (relative path from backend/scripts -> ../models/User)
const User = require('../models/User');

async function run() {
    const MONGO_URI = process.env.MONGO_URI;
    const DB_NAME = process.env.DB_NAME || undefined;
    const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
    const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

    console.log('Using env file at:', envPath);
    console.log('MONGO_URI present?', !!MONGO_URI);
    console.log('ADMIN_EMAIL present?', !!ADMIN_EMAIL);

    if (!MONGO_URI) {
        console.error('ERROR: MONGO_URI is not set. Put it in backend/.env');
        process.exit(1);
    }
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
        console.error('ERROR: ADMIN_EMAIL or ADMIN_PASSWORD missing in backend/.env');
        process.exit(1);
    }

    try {
        await mongoose.connect(MONGO_URI, {
            dbName: DB_NAME,
            useNewUrlParser: true,
            useUnifiedTopology: true
        });
        console.log('MongoDB connected');

        const existing = await User.findOne({ email: ADMIN_EMAIL.toLowerCase() });
        if (existing) {
            console.log(`Admin user already exists: ${ADMIN_EMAIL}`);
            process.exit(0);
        }

        const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);

        const admin = new User({
            name: 'Administrator',
            email: ADMIN_EMAIL.toLowerCase(),
            passwordHash: hash,
            role: 'admin'
        });

        await admin.save();
        console.log('Admin user created:', ADMIN_EMAIL);
        process.exit(0);
    } catch (err) {
        console.error('Error creating admin:', err);
        process.exit(1);
    }
}

run();
