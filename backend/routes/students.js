const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/', auth, async (req, res) => {
  try {
    const schoolId = req.user.id;
    const result = await pool.query(
      'SELECT * FROM students WHERE school_id = $1 ORDER BY id DESC',
      [schoolId]
    );
    res.json({ success: true, students: result.rows });
  } catch (error) {
    console.error('students get error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    const schoolId = req.user.id;
    const {
      rfid,
      name,
      grade,
      parent_phone = '',
      gender = '',
      address = '',
      suspended = false,
    } = req.body;

    if (!rfid || !name || !grade) {
      return res.status(400).json({ success: false, message: 'RFID, name, and grade are required' });
    }

    const result = await pool.query(
      `INSERT INTO students (school_id, rfid, name, grade, parent_phone, gender, address, suspended)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [schoolId, rfid.toUpperCase().trim(), name.trim(), grade.trim(), parent_phone, gender, address, suspended]
    );

    res.status(201).json({ success: true, student: result.rows[0] });
  } catch (error) {
    if (String(error.message || '').includes('duplicate key')) {
      return res.status(409).json({ success: false, message: 'RFID already exists' });
    }
    console.error('students post error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const schoolId = req.user.id;
    const { id } = req.params;
    const fields = ['name', 'grade', 'parent_phone', 'gender', 'address', 'suspended'];

    const updates = [];
    const values = [schoolId, id];
    let idx = 3;

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        updates.push(`${field} = $${idx++}`);
        values.push(req.body[field]);
      }
    }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No fields to update' });
    }

    const result = await pool.query(
      `UPDATE students SET ${updates.join(', ')} WHERE school_id = $1 AND id = $2 RETURNING *`,
      values
    );

    if (!result.rows[0]) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    res.json({ success: true, student: result.rows[0] });
  } catch (error) {
    console.error('students patch error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    const schoolId = req.user.id;
    const { id } = req.params;

    const result = await pool.query(
      'DELETE FROM students WHERE school_id = $1 AND id = $2 RETURNING id',
      [schoolId, id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('students delete error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
