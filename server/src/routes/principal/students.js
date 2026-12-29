import { Router } from 'express';
import mongoose from 'mongoose';
import { User, Batch } from '../../models/index.js';
import { asyncHandler, HttpError } from '../../middleware/asyncHandler.js';
import { EMAIL, MIN_PASSWORD, cleanEmail, cleanText, cleanPhone, generatePassword } from '../../services/people.js';

const router = Router();
const MAX_IMPORT_ROWS = 1000;
const PARENT_FIELDS = 'name email phone active children';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function checkBatch(batch) {
  if (!mongoose.isValidObjectId(batch) || !(await Batch.exists({ _id: batch }))) throw new HttpError(400, 'Choose a class and section');
}
function checkPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
}
async function loadStudent(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid student id');
  const student = await User.findOne({ _id: id, role: 'student' });
  if (!student) throw new HttpError(404, 'Student not found');
  return student;
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// GET /api/principal/students?batch=<id>&search=<text>
router.get('/', asyncHandler(async (req, res) => {
  const filter = { role: 'student' };
  if (req.query.batch) {
    if (!mongoose.isValidObjectId(req.query.batch)) throw new HttpError(400, 'Invalid class');
    filter.batch = req.query.batch;
  }
  const search = String(req.query.search || '').trim();
  if (search) {
    const re = new RegExp(escape(search), 'i');
    filter.$or = [{ name: re }, { email: re }, { rollNumber: re }];
  }
  const students = await User.find(filter).populate('batch', 'name grade section').limit(1000).lean();
  students.sort((a, b) => collator.compare(a.batch?.name || '', b.batch?.name || '')
    || collator.compare(a.rollNumber || '', b.rollNumber || '') || a.name.localeCompare(b.name));
  await attachParents(students);
  res.json({ students });
}));

// POST /api/principal/students  { name, email, password, batch, rollNumber?, phone? }
router.post('/', asyncHandler(async (req, res) => {
  const { name, email, password, batch, rollNumber, phone } = req.body || {};
  if (!name?.trim()) throw new HttpError(400, 'Name is required');
  const studentEmail = cleanEmail(email);
  if (!EMAIL.test(studentEmail)) throw new HttpError(400, 'Enter a valid email address');
  checkPassword(password);
  await checkBatch(batch);
  if (await User.exists({ email: studentEmail })) throw new HttpError(409, 'Someone already uses that email');
  if (rollNumber?.trim() && await User.exists({ role: 'student', batch, rollNumber: rollNumber.trim() })) {
    throw new HttpError(409, `Roll number ${rollNumber.trim()} is already taken in this section`);
  }
  const studentPhone = cleanPhone(phone);
  if (studentPhone === null) throw new HttpError(400, 'Enter a valid phone number');
  const student = await User.create({
    name: name.trim(), email: studentEmail, role: 'student', batch, rollNumber: rollNumber?.trim() || undefined,
    phone: studentPhone || undefined, passwordHash: await User.hashPassword(password),
  });
  await student.populate('batch', 'name grade section');
  res.status(201).json({ student });
}));

// PATCH /api/principal/students/:id  { name?, email?, batch?, rollNumber?, phone?, active? }
router.patch('/:id', asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.id);
  const { name, email, batch, rollNumber, phone, active, parentContact } = req.body || {};
  if (name !== undefined) {
    if (!name.trim()) throw new HttpError(400, 'Name is required');
    student.name = name.trim();
  }
  if (email !== undefined) {
    const next = cleanEmail(email);
    if (!EMAIL.test(next)) throw new HttpError(400, 'Enter a valid email address');
    if (next !== student.email && await User.exists({ email: next })) throw new HttpError(409, 'Someone already uses that email');
    student.email = next;
  }
  if (batch !== undefined) { await checkBatch(batch); student.batch = batch; }
  if (rollNumber !== undefined) student.rollNumber = rollNumber.trim() || undefined;
  if (student.rollNumber && await User.exists({ _id: { $ne: student._id }, role: 'student', batch: student.batch, rollNumber: student.rollNumber })) {
    throw new HttpError(409, `Roll number ${student.rollNumber} is already taken in this section`);
  }
  if (phone !== undefined) {
    const next = cleanPhone(phone);
    if (next === null) throw new HttpError(400, 'Enter a valid phone number');
    student.phone = next || undefined;
  }
  if (parentContact !== undefined) {
    const contactPhone = cleanPhone(parentContact?.phone);
    if (contactPhone === null) throw new HttpError(400, "Enter a valid phone number for the parent");
    const contactName = cleanText(parentContact?.name);
    student.parentContact = (contactName || contactPhone) ? { name: contactName || undefined, phone: contactPhone || undefined } : undefined;
  }
  if (active !== undefined) student.active = Boolean(active);
  await student.save();
  await student.populate('batch', 'name grade section');
  const [withParents] = await attachParents([student.toJSON()]);
  res.json({ student: withParents });
}));

// POST /api/principal/students/:id/password  { password }
router.post('/:id/password', asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.id);
  checkPassword(req.body?.password);
  student.passwordHash = await User.hashPassword(req.body.password);
  await student.save();
  res.json({ ok: true });
}));



// Adds `parents: [{ _id, name, email, phone, active }]` to each student (plain objects).
async function attachParents(students) {
  if (!students.length) return students;
  const parents = await User.find({ role: 'parent', children: { $in: students.map((s) => s._id) } }).select(PARENT_FIELDS).lean();
  for (const student of students) {
    student.parents = parents
      .filter((p) => p.children.some((c) => String(c) === String(student._id)))
      .map(({ children, ...p }) => p);
  }
  return students;
}

// ---------------------------------------------------------------------------------------------
// Parents of one student (principal only)
// ---------------------------------------------------------------------------------------------

// POST /api/principal/students/:id/parents  { name, email, phone?, password? }
// Gives the student a parent login. If the email already belongs to a parent (e.g. a sibling's), that parent is linked instead.
router.post('/:id/parents', asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.id);
  const { name, email, phone, password } = req.body || {};
  const parentEmail = cleanEmail(email);
  if (!EMAIL.test(parentEmail)) throw new HttpError(400, "Enter the parent's email address (they use it to log in)");
  if (parentEmail === student.email) throw new HttpError(400, "The parent's email must be different from the student's");
  const parentPhone = cleanPhone(phone);
  if (parentPhone === null) throw new HttpError(400, 'Enter a valid phone number');

  const existing = await User.findOne({ email: parentEmail });
  if (existing) {
    if (existing.role !== 'parent') throw new HttpError(409, `That email belongs to a ${existing.role} account`);
    if (!existing.children.some((c) => String(c) === String(student._id))) existing.children.push(student._id);
    if (parentPhone) existing.phone = parentPhone;
    if (!existing.name && cleanText(name)) existing.name = cleanText(name);
    existing.active = true;
    await existing.save();
    if (student.parentContact?.name || student.parentContact?.phone) { student.parentContact = undefined; await student.save(); }
    return res.json({ parent: existing, created: false });
  }

  if (!cleanText(name)) throw new HttpError(400, "Enter the parent's name");
  checkPassword(password);
  const parent = await User.create({
    name: cleanText(name), email: parentEmail, phone: parentPhone || undefined, role: 'parent',
    children: [student._id], passwordHash: await User.hashPassword(password),
  });
  if (student.parentContact?.name || student.parentContact?.phone) { student.parentContact = undefined; await student.save(); }
  res.status(201).json({ parent, created: true });
}));

// DELETE /api/principal/students/:id/parents/:parentId → stop this parent seeing this student.
// A parent left with no children can't log in until they're linked again.
router.delete('/:id/parents/:parentId', asyncHandler(async (req, res) => {
  const student = await loadStudent(req.params.id);
  if (!mongoose.isValidObjectId(req.params.parentId)) throw new HttpError(400, 'Invalid parent id');
  const parent = await User.findOne({ _id: req.params.parentId, role: 'parent' });
  if (!parent) throw new HttpError(404, 'Parent not found');
  parent.children = parent.children.filter((c) => String(c) !== String(student._id));
  if (!parent.children.length) parent.active = false;
  await parent.save();
  res.json({ ok: true, deactivated: !parent.active });
}));

// ---------------------------------------------------------------------------------------------
// CSV import (the browser parses the file and sends rows as JSON)
// ---------------------------------------------------------------------------------------------

// POST /api/principal/students/import
//   { batch, dryRun, rows: [{ rollNumber, name, email, phone, parentName, parentEmail, parentPhone }] }
// dryRun → every row checked, nothing saved. Otherwise the good rows are imported and problem rows skipped.
router.post('/import', asyncHandler(async (req, res) => {
  const { batch, rows, dryRun } = req.body || {};
  await checkBatch(batch);
  if (!Array.isArray(rows) || !rows.length) throw new HttpError(400, 'The file has no student rows');
  if (rows.length > MAX_IMPORT_ROWS) throw new HttpError(400, `Import at most ${MAX_IMPORT_ROWS} students at a time`);

  const clean = rows.map((r) => ({
    rollNumber: cleanText(r?.rollNumber), name: cleanText(r?.name), email: cleanEmail(r?.email),
    phoneRaw: cleanText(r?.phone), parentName: cleanText(r?.parentName), parentEmail: cleanEmail(r?.parentEmail),
    parentPhoneRaw: cleanText(r?.parentPhone),
  }));

  // Everything we need from the database, in three queries
  const emails = [...new Set(clean.flatMap((r) => [r.email, r.parentEmail]).filter(Boolean))];
  const [existingUsers, takenRolls] = await Promise.all([
    User.find({ email: { $in: emails } }).select('email role name phone').lean(),
    User.find({ role: 'student', batch, rollNumber: { $exists: true, $ne: null } }).distinct('rollNumber'),
  ]);
  const userByEmail = new Map(existingUsers.map((u) => [u.email, u]));
  const rollTaken = new Set(takenRolls.map(String));

  const count = (key) => clean.reduce((m, r) => (r[key] ? m.set(r[key], (m.get(r[key]) || 0) + 1) : m), new Map());
  const studentEmailCount = count('email');
  const rollCount = count('rollNumber');
  const parentEmailsInFile = new Set(clean.map((r) => r.parentEmail).filter(Boolean));
  const studentEmailsInFile = new Set(clean.map((r) => r.email).filter(Boolean));

  const checked = clean.map((r, index) => {
    const errors = [];
    const warnings = [];
    if (!r.name) errors.push('Student name is missing');
    if (!r.email) errors.push('Student email is missing');
    else if (!EMAIL.test(r.email)) errors.push(`"${r.email}" is not a valid email`);
    else if (userByEmail.has(r.email)) errors.push(`${r.email} is already used by a ${userByEmail.get(r.email).role} account`);
    else if (studentEmailCount.get(r.email) > 1) errors.push(`${r.email} appears more than once in the file`);
    else if (parentEmailsInFile.has(r.email)) errors.push(`${r.email} is also used as a parent email in the file`);
    if (r.rollNumber) {
      if (rollTaken.has(r.rollNumber)) errors.push(`Roll number ${r.rollNumber} is already taken in this section`);
      else if (rollCount.get(r.rollNumber) > 1) errors.push(`Roll number ${r.rollNumber} appears more than once in the file`);
    }
    const phone = cleanPhone(r.phoneRaw);
    if (phone === null) errors.push(`Student phone "${r.phoneRaw}" doesn't look like a phone number`);
    const parentPhone = cleanPhone(r.parentPhoneRaw);
    if (parentPhone === null) errors.push(`Parent phone "${r.parentPhoneRaw}" doesn't look like a phone number`);

    let parent = null; // 'new' | 'existing' | 'contact'
    if (r.parentEmail) {
      const owner = userByEmail.get(r.parentEmail);
      if (!EMAIL.test(r.parentEmail)) errors.push(`Parent email "${r.parentEmail}" is not valid`);
      else if (r.parentEmail === r.email) errors.push("Parent email can't be the same as the student's");
      else if (studentEmailsInFile.has(r.parentEmail)) errors.push(`Parent email ${r.parentEmail} is also a student email in the file`);
      else if (owner && owner.role !== 'parent') errors.push(`Parent email ${r.parentEmail} belongs to a ${owner.role} account`);
      else if (owner) parent = 'existing';
      else if (!r.parentName) errors.push('Parent name is missing (needed to create their login)');
      else parent = 'new';
    } else if (r.parentName || parentPhone) {
      parent = 'contact';
      warnings.push('No parent email, so no parent login yet. Name and phone are saved; add their email later.');
    }
    return { line: index + 2, name: r.name, email: r.email, rollNumber: r.rollNumber, parentEmail: r.parentEmail, parent, errors, warnings, phone, parentPhone, raw: r };
  });

  const ok = checked.filter((r) => !r.errors.length);
  const report = checked.map(({ raw, phone, parentPhone, ...rest }) => rest);
  const newParentEmails = new Set(ok.filter((r) => r.parent === 'new').map((r) => r.raw.parentEmail));
  const summary = {
    total: checked.length, ready: ok.length, problems: checked.length - ok.length,
    newParents: newParentEmails.size,
    linkedParents: new Set(ok.filter((r) => r.parent === 'existing').map((r) => r.raw.parentEmail)).size,
  };
  if (dryRun) return res.json({ rows: report, summary });

  // Import the good rows
  const students = [];
  const parentLogins = new Map(); // email -> { name, email, password|null, children: [] }
  const failed = [];
  for (const r of ok) {
    const password = generatePassword();
    let student;
    try {
      student = await User.create({
        name: r.raw.name, email: r.raw.email, role: 'student', batch,
        rollNumber: r.raw.rollNumber || undefined, phone: r.phone || undefined,
        parentContact: r.parent === 'contact' ? { name: r.raw.parentName || undefined, phone: r.parentPhone || undefined } : undefined,
        passwordHash: await User.hashPassword(password),
      });
    } catch (err) {
      failed.push({ line: r.line, name: r.raw.name, error: err.code === 11000 ? 'Email was taken while importing' : 'Could not be saved' });
      continue;
    }
    students.push({ name: student.name, email: student.email, rollNumber: student.rollNumber || '', password });

    if (r.parent === 'new' || r.parent === 'existing') {
      const email = r.raw.parentEmail;
      let login = parentLogins.get(email);
      if (!login) {
        let parent = await User.findOne({ email });
        let parentPassword = null;
        if (!parent) {
          parentPassword = generatePassword();
          parent = await User.create({
            name: r.raw.parentName, email, phone: r.parentPhone || undefined, role: 'parent', children: [],
            passwordHash: await User.hashPassword(parentPassword),
          });
        }
        login = { id: parent._id, name: parent.name, email, phone: parent.phone || r.parentPhone || '', password: parentPassword, children: [] };
        parentLogins.set(email, login);
      }
      const update = { $addToSet: { children: student._id }, $set: { active: true } };
      if (r.parentPhone) update.$set.phone = r.parentPhone;
      await User.updateOne({ _id: login.id }, update);
      login.children.push(student.name);
    }
  }

  res.status(201).json({
    rows: report,
    summary: { ...summary, imported: students.length, failed: failed.length },
    students,
    parents: [...parentLogins.values()].map(({ id, ...p }) => p),
    failed,
  });
}));

export default router;
