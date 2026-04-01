const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');

const router = express.Router();

async function upsertLatestScan({ schoolId = 1, rfid, name }) {
  await pool.query(
    `INSERT INTO latest_scan (id, school_id, rfid, name, scan_time)
     VALUES (1, $1, $2, $3, NOW())
     ON CONFLICT (id) DO UPDATE SET
       school_id = EXCLUDED.school_id,
       rfid = EXCLUDED.rfid,
       name = EXCLUDED.name,
       scan_time = NOW()`,
    [schoolId, rfid || null, name || null]
  );
}

router.post('/receive_uid', async (req, res) => {
  try {
    const uid = String(req.body.uid || '').toUpperCase().trim();
    const schoolId = Number(req.body.school_id || 1);

    if (!uid) {
      return res.status(400).json({ success: false, message: 'UID required' });
    }

    const student = await pool.query(
      'SELECT name FROM students WHERE school_id = $1 AND rfid = $2 LIMIT 1',
      [schoolId, uid]
    );

    const name = student.rows[0]?.name || 'New Card';
    await upsertLatestScan({ schoolId, rfid: uid, name });

    return res.json({
      success: true,
      uid,
      name,
      known: Boolean(student.rows[0]),
    });
  } catch (error) {
    console.error('receive_uid error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.get('/latest-scan', auth, async (req, res) => {
  try {
    const schoolId = req.user.id;
    const result = await pool.query(
      'SELECT * FROM latest_scan WHERE school_id = $1 AND id = 1 LIMIT 1',
      [schoolId]
    );
    res.json({ success: true, latest: result.rows[0] || null });
  } catch (error) {
    console.error('latest-scan error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.get('/status', auth, async (_req, res) => {
  try {
    const result = await pool.query('SELECT * FROM esp_status WHERE id = 1 LIMIT 1');
    res.json({ success: true, status: result.rows[0] || null });
  } catch (error) {
    console.error('status get error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.post('/status', async (_req, res) => {
  try {
    await pool.query(
      `INSERT INTO esp_status (id, last_seen)
       VALUES (1, NOW())
       ON CONFLICT (id) DO UPDATE SET last_seen = NOW()`
    );
    res.json({ success: true });
  } catch (error) {
    console.error('status post error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
