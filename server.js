// هون بنستدعي المكتبات الأساسية
const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcrypt');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// إعدادات الداتا بيز — Pool يعني الاتصال أحسن للمشروع
const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: false },
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// تشيك سريع إذا الداتا بيز راضية تفتح معنا
db.getConnection((err, connection) => {
  if (err) {
    console.error('❌ فشل الاتصال بقاعدة البيانات:', err.message);
  } else {
    console.log('✅ تم الاتصال بقاعدة البيانات بنجاح');
    connection.release();
  }
});

// منظبط التخصص قبل الحفظ (علم حاسوب أو أمن معلومات حسب اللي بالجدول)
function normalizeTargetMajor(major) {
  const trimmed = String(major || '').trim();
  if (trimmed === 'علم الحاسوب' || trimmed === 'أمن المعلومات والشبكات') {
    return trimmed;
  }
  const s = trimmed.toLowerCase();
  const cyberHints = ['cyber', 'security', 'network', 'أمن', 'شبكات'];
  if (cyberHints.some((h) => s.includes(h))) {
    return 'أمن المعلومات والشبكات';
  }
  return 'علم الحاسوب';
}

// إنشاء حساب جديد
app.post('/api/signup', async (req, res) => {
  const { role, full_name, email, password, university, major, provider_name, location, provider_type } = req.body;
  
  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    if (role === 'student') {
      const sql = "INSERT INTO students (full_name, university, major, email, password) VALUES (?, ?, ?, ?, ?)";
      db.query(sql, [full_name, university, major, email, hashedPassword], (err, result) => {
        if (err) return res.status(500).json({ error: "خطأ في إضافة الطالب: " + err.sqlMessage });
        res.json({ success: true, message: "تم تسجيل الطالب بنجاح!" });
      });
    } else {
      const sql = "INSERT INTO training_providers (provider_name, provider_type, location, contact_email, password) VALUES (?, ?, ?, ?, ?)";
      db.query(sql, [provider_name, provider_type, location, email, hashedPassword], (err, result) => {
        if (err) return res.status(500).json({ error: "خطأ في إضافة الشركة: " + err.sqlMessage });
        res.json({ success: true, message: "تم تسجيل الشركة بنجاح!" });
      });
    }
  } catch (e) {
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// تسجيل دخول
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;

  db.query("SELECT * FROM students WHERE email = ?", [email], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });

    if (results && results.length > 0) {
      const isMatch = await bcrypt.compare(password, results[0].password);
      if (isMatch) return res.json({ 
        success: true, 
        role: 'student', 
        user: { id: results[0].student_id, name: results[0].full_name } 
      });
    }

    db.query("SELECT * FROM training_providers WHERE contact_email = ?", [email], async (err, results) => {
      if (err) return res.status(500).json({ error: "Database error" });

      if (results && results.length > 0) {
        const isMatch = await bcrypt.compare(password, results[0].password);
        if (isMatch) return res.json({ 
          success: true, 
          role: 'company', 
          user: { id: results[0].provider_id, name: results[0].provider_name } 
        });
      }
      res.status(401).json({ success: false, message: "الايميل أو الباسورد غير صحيح" });
    });
  });
});

// جلب بيانات المستخدم للبروفايل
app.get('/api/users/:id', (req, res) => {
  const { id } = req.params;
  const { role } = req.query;

  const sql = role === 'student' 
    ? "SELECT student_id, full_name, email, university, major FROM students WHERE student_id = ?"
    : "SELECT provider_id, provider_name, contact_email as email, location, provider_type FROM training_providers WHERE provider_id = ?";

  db.query(sql, [id], (err, results) => {
    if (err) return res.status(500).json({ error: "Database error" });
    if (!results || results.length === 0) {
      return res.status(404).json({ error: "المستخدم غير موجود" });
    }
    res.json(results[0]);
  });
});

// الشركات وعدد فرص كل وحدة
app.get('/api/companies', (req, res) => {
  const sql = `
    SELECT
      tp.provider_id,
      tp.provider_name,
      tp.provider_type,
      tp.location,
      (
        SELECT COUNT(*)
        FROM internships i
        WHERE i.provider_id = tp.provider_id
      ) AS active_internships
    FROM training_providers tp
    ORDER BY tp.provider_name ASC
  `;

  db.query(sql, [], (err, results) => {
    if (err) {
      console.error('Companies list error:', err.message);
      return res.status(500).json([]);
    }
    res.json(results);
  });
});

// جلب الفرص (اختياري: فلتر حسب companyId)
app.get('/api/internships', (req, res) => {
  const companyId = req.query.companyId;
  let sql = "SELECT i.*, tp.provider_name FROM internships i JOIN training_providers tp ON i.provider_id = tp.provider_id";
  let params = [];

  if (companyId) {
    sql += " WHERE i.provider_id = ?";
    params.push(companyId);
  }

  db.query(sql, params, (err, results) => {
    if (err) return res.status(500).json([]);
    res.json(results);
  });
});

// إضافة فرصة تدريب
app.post('/api/internships', (req, res) => {
  const {
    companyId,
    title,
    description,
    major,
    location,
    duration,
    workType,
    category
  } = req.body;

  if (!companyId || !title) {
    return res.status(400).json({ error: 'بيانات التدريب ناقصة' });
  }

  const majorDb = normalizeTargetMajor(major);
  const natureParts = [];
  if (description) natureParts.push(String(description).trim());
  if (duration) natureParts.push(`المدة: ${String(duration).trim()}`);
  if (workType) natureParts.push(`نوع العمل: ${String(workType).trim()}`);
  const trainingNature = natureParts.filter(Boolean).join('\n');

  const sql =
    'INSERT INTO internships (provider_id, title, training_nature, target_major, location, category) VALUES (?, ?, ?, ?, ?, ?)';

  db.query(
    sql,
    [
      companyId,
      title,
      trainingNature || null,
      majorDb,
      location || null,
      category != null ? String(category).slice(0, 255) : null
    ],
    (err) => {
      if (err) return res.status(500).json({ error: 'فشل إضافة التدريب: ' + err.sqlMessage });
      res.json({ success: true, message: 'تم نشر التدريب بنجاح' });
    }
  );
});

// تقديم على فرصة
app.post('/api/applications', (req, res) => {
    const studentId = parseInt(req.body.studentId);
    const internshipId = parseInt(req.body.internshipId);

    if (isNaN(studentId) || isNaN(internshipId)) {
        return res.status(400).json({ error: "بيانات الطالب أو التدريب غير صالحة." });
    }

    const checkSql = "SELECT * FROM applications WHERE student_id = ? AND internship_id = ?";
    db.query(checkSql, [studentId, internshipId], (checkErr, checkResults) => {
        if (checkErr) {
            console.error("خطأ بالفحص:", checkErr.sqlMessage);
            return res.status(500).json({ error: "خطأ داخلي في قاعدة البيانات." });
        }

        if (checkResults.length > 0) {
            return res.status(400).json({ error: "لقد تقدمت لهذا التدريب مسبقاً!" });
        }

        const insertSql = "INSERT INTO applications (student_id, internship_id, status) VALUES (?, ?, 'Pending')";
        db.query(insertSql, [studentId, internshipId], (err, result) => {
            if (err) {
                console.error("خطأ بالإدخال:", err.sqlMessage);
                return res.status(500).json({ error: "فشل التقديم: " + err.sqlMessage });
            }
            res.json({ success: true, message: "تم التقديم بنجاح!" });
        });
    });
});

// طلبات طالب محدد
app.get('/api/applications', (req, res) => {
  const studentId = req.query.studentId;
  const sql = `
      SELECT
        a.application_id,
        a.status,
        a.apply_date,
        i.title as internshipTitle,
        COALESCE(tp.provider_name, 'Unknown Company') as companyName
      FROM applications a
      JOIN internships i ON a.internship_id = i.internship_id
      LEFT JOIN training_providers tp ON i.provider_id = tp.provider_id
      WHERE a.student_id = ?`;

  db.query(sql, [studentId], (err, results) => {
    if (err) return res.status(500).json([]);
    res.json(results);
  });
});

// المتقدمين لشركة معينة
app.get('/api/applications/company', (req, res) => {
  const { companyId } = req.query;
  const sql = `
      SELECT a.application_id, a.status, a.apply_date, s.full_name as student_name, s.major as student_major, i.title as internship_title
      FROM applications a
      JOIN students s ON a.student_id = s.student_id
      JOIN internships i ON a.internship_id = i.internship_id
      WHERE i.provider_id = ?
      ORDER BY a.apply_date DESC`;

  db.query(sql, [companyId], (err, results) => {
    if (err) return res.status(500).json([]);
    res.json(results);
  });
});

// تحديث حالة الطلب (قبول / رفض)
app.patch('/api/applications/:id', (req, res) => {
  const { status } = req.body; 
  const { id } = req.params;
  const validStatuses = ['Pending', 'Approved', 'Rejected'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: "حالة الطلب غير صالحة" });
  }
  
  db.query("UPDATE applications SET status = ? WHERE application_id = ?", [status, id], (err, result) => {
    if (err) return res.status(500).json({ error: "فشل تحديث الحالة" });
    if (!result || result.affectedRows === 0) {
      return res.status(404).json({ error: "الطلب غير موجود" });
    }
    res.json({ success: true });
  });
});

// أرقام سريعة للداشبورد (طالب)
app.get('/api/applications/stats', (req, res) => {
  const studentId = req.query.studentId;
  const sql = `
      SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) as accepted
      FROM applications WHERE student_id = ?`;
  
  db.query(sql, [studentId], (err, results) => {
    if (err) return res.status(500).json({ total: 0, pending: 0, accepted: 0 });
    res.json(results[0] || { total: 0, pending: 0, accepted: 0 });
  });
});

// أرقام الصفحة الرئيسية — عدد الفرص والشركات والطلاب
app.get('/api/stats/home', (req, res) => {
  const sql = `
    SELECT
      (SELECT COUNT(*) FROM internships) AS internships,
      (SELECT COUNT(*) FROM training_providers) AS companies,
      (SELECT COUNT(*) FROM students) AS students
  `;
  db.query(sql, [], (err, rows) => {
    if (err) {
      return res.json({ internships: 0, companies: 0, students: 0 });
    }
    const r = rows && rows[0] ? rows[0] : {};
    // mysql2 أحياناً بيرجع COUNT كـ BigInt و res.json بيفشل عليه — منحوّله لرقم عادي
    const toNum = (v) => {
      if (v == null) return 0;
      if (typeof v === 'bigint') return Number(v);
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    res.json({
      internships: toNum(r.internships),
      companies: toNum(r.companies),
      students: toNum(r.students)
    });
  });
});

app.listen(3000, () => console.log('السيرفر شغال على بورت 3000'));
