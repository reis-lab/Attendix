const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const router = express.Router();

function signUser(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      school_name: user.school_name,
      admin_name: user.admin_name,
      role: user.role || 'admin',
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

router.post('/register', async (req, res) => {
  try {
    const { school_name, admin_name, email, password } = req.body;

    if (!school_name || !admin_name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (school_name, admin_name, email, password, role)
       VALUES ($1, $2, $3, $4, 'admin')
       RETURNING id, school_name, admin_name, email, role, created_at`,
      [school_name, admin_name, email.toLowerCase().trim(), hashed]
    );

    const user = result.rows[0];
    const token = signUser(user);

    return res.status(201).json({
      success: true,
      token,
      user,
    });
  } catch (error) {
    if (String(error.message || '').includes('duplicate key')) {
      return res.status(409).json({ success: false, message: 'Email already exists' });
    }
    console.error('register error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Missing email or password' });
    }

    const result = await pool.query(
      'SELECT id, school_name, admin_name, email, password, role FROM users WHERE email = $1 LIMIT 1',
      [email.toLowerCase().trim()]
    );

    const user = result.rows[0];
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const token = signUser(user);
    delete user.password;

    return res.json({
      success: true,
      token,
      user,
    });
  } catch (error) {
    console.error('login error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
