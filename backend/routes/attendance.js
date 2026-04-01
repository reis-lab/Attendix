const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');

const router = express.Router();

async function insertAttendance({ schoolId, rfid, name, scanTime }) {
  const ts = scanTime || new Date().toISOString();
  await pool.query(
    `INSERT INTO attendance (school_id, rfid, name, scan_time)
     SELECT $1, $2, $3, $4
     WHERE NOT EXISTS (
       SELECT 1 FROM attendance
       WHERE school_id = $1 AND rfid = $2 AND scan_time = $4
     )`,
    [schoolId, rfid, name, ts]
  );
}

router.get('/', auth, async (req, res) => {
  try {
    const schoolId = req.user.id;
    const { limit = 100 } = req.query;
    const result = await pool.query(
      `SELECT a.* 
       FROM attendance a
       WHERE a.school_id = $1
       ORDER BY a.scan_time DESC
       LIMIT $2`,
      [schoolId, Number(limit)]
    );
    res.json({ success: true, attendance: result.rows });
  } catch (error) {
    console.error('attendance get error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.post('/scan', async (req, res) => {
  try {
    const schoolId = Number(req.body.school_id || 1);
    const rfid = String(req.body.rfid || '').toUpperCase().trim();
    const scanTime = req.body.scan_time ? new Date(req.body.scan_time).toISOString() : new Date().toISOString();

    if (!rfid) {
      return res.status(400).json({ success: false, message: 'RFID required' });
    }

    const student = await pool.query(
      'SELECT name, suspended FROM students WHERE school_id = $1 AND rfid = $2 LIMIT 1',
      [schoolId, rfid]
    );

    const found = student.rows[0];
    const name = found?.name || 'Unknown';

    if (found?.suspended) {
      return res.status(403).json({
        success: false,
        message: 'Student suspended',
        known: true,
        suspended: true,
        name,
      });
    }

    await insertAttendance({ schoolId, rfid, name, scanTime });

    await pool.query(
      `INSERT INTO latest_scan (id, school_id, rfid, name, scan_time)
       VALUES (1, $1, $2, $3, NOW())
       ON CONFLICT (id) DO UPDATE SET
         school_id = EXCLUDED.school_id,
         rfid = EXCLUDED.rfid,
         name = EXCLUDED.name,
         scan_time = NOW()`,
      [schoolId, rfid, name]
    );

    res.json({
      success: true,
      known: Boolean(found),
      suspended: false,
      student: found || null,
      name,
      rfid,
      scan_time: scanTime,
    });
  } catch (error) {
    console.error('scan error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.post('/sync', async (req, res) => {
  try {
    const schoolId = Number(req.body.school_id || 1);
    const records = Array.isArray(req.body.records) ? req.body.records : [];

    let inserted = 0;
    for (const record of records) {
      const rfid = String(record.rfid || '').toUpperCase().trim();
      if (!rfid) continue;

      const scanTime = record.scan_time ? new Date(record.scan_time).toISOString() : new Date().toISOString();

      const student = await pool.query(
        'SELECT name, suspended FROM students WHERE school_id = $1 AND rfid = $2 LIMIT 1',
        [schoolId, rfid]
      );

      const found = student.rows[0];
      if (found?.suspended) continue;

      const name = found?.name || record.name || 'Unknown';
      await insertAttendance({ schoolId, rfid, name, scanTime });
      inserted += 1;
    }

    res.json({ success: true, inserted });
  } catch (error) {
    console.error('sync error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
