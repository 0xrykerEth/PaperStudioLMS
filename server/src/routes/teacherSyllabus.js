import { Router } from 'express';
import mongoose from 'mongoose';
import { Chapter, TeachingAssignment } from '../models/index.js';
import { asyncHandler, HttpError } from '../middleware/asyncHandler.js';
import { normalizeUrl, youtubeId } from '../services/links.js';
import { dayKey } from '../services/dates.js';

// Mounted at /api/teacher/syllabus (teachers only).
// A teacher edits the syllabus of a class + subject only if the routine gives them that subject in that class.
const router = Router();
const STATUSES = ['not_started', 'in_progress', 'completed'];
const MAX_TOPICS = 50;
const MAX_RESOURCES = 30;

async function checkTeaches(teacher, batch, subject) {
  if (!mongoose.isValidObjectId(batch) || !mongoose.isValidObjectId(subject)) throw new HttpError(400, 'Choose a class and subject');
  if (!(await TeachingAssignment.exists({ teacher, batch, subject }))) {
    throw new HttpError(403, "You don't teach that subject to that class");
  }
}

async function loadChapter(teacher, id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid chapter');
  const chapter = await Chapter.findById(id);
  if (!chapter) throw new HttpError(404, 'Chapter not found');
  await checkTeaches(teacher, chapter.batch, chapter.subject);
  return chapter;
}

function cleanTitle(value, label = 'Chapter name') {
  const title = String(value || '').trim();
  if (!title) throw new HttpError(400, `${label} is required`);
  if (title.length > 150) throw new HttpError(400, `${label} must be under 150 characters`);
  return title;
}

function cleanTopics(topics) {
  if (!Array.isArray(topics)) throw new HttpError(400, 'Topics must be a list');
  const clean = topics.map((t) => String(t || '').trim()).filter(Boolean);
  if (clean.length > MAX_TOPICS) throw new HttpError(400, `At most ${MAX_TOPICS} topics per chapter`);
  if (clean.some((t) => t.length > 300)) throw new HttpError(400, 'Keep each topic under 300 characters');
  return clean;
}

// Each resource: { title?, url }. YouTube links become embeddable videos; everything else is a link.
function cleanResources(resources) {
  if (!Array.isArray(resources)) throw new HttpError(400, 'Resources must be a list');
  if (resources.length > MAX_RESOURCES) throw new HttpError(400, `At most ${MAX_RESOURCES} resources per chapter`);
  return resources.map((r) => {
    const url = normalizeUrl(r?.url);
    const videoId = youtubeId(url);
    const title = String(r?.title || '').trim().slice(0, 150) || undefined;
    return videoId
      ? { kind: 'video', title, url: `https://www.youtube.com/watch?v=${videoId}`, videoId }
      : { kind: 'link', title, url: url.href };
  });
}

// GET /api/teacher/syllabus?batch=<id>&subject=<id>
router.get('/', asyncHandler(async (req, res) => {
  const { batch, subject } = req.query;
  await checkTeaches(req.user._id, batch, subject);
  const chapters = await Chapter.find({ batch, subject }).sort({ order: 1 }).lean();
  res.json({ chapters });
}));

// POST /api/teacher/syllabus  { batch, subject, title, description? } → added at the end
router.post('/', asyncHandler(async (req, res) => {
  const { batch, subject } = req.body || {};
  await checkTeaches(req.user._id, batch, subject);
  const last = await Chapter.findOne({ batch, subject }).sort({ order: -1 }).select('order').lean();
  const chapter = await Chapter.create({
    batch, subject, title: cleanTitle(req.body.title), description: String(req.body.description || '').trim() || undefined,
    order: (last?.order || 0) + 1, createdBy: req.user._id, updatedBy: req.user._id,
  });
  res.status(201).json({ chapter });
}));

// PATCH /api/teacher/syllabus/:id  { title?, description?, status?, topics?, resources? }
router.patch('/:id', asyncHandler(async (req, res) => {
  const chapter = await loadChapter(req.user._id, req.params.id);
  const body = req.body || {};
  if (body.title !== undefined) chapter.title = cleanTitle(body.title);
  if (body.description !== undefined) chapter.description = String(body.description || '').trim().slice(0, 3000) || undefined;
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new HttpError(400, 'Invalid status');
    if (body.status === 'completed' && chapter.status !== 'completed') chapter.completedOn = dayKey();
    if (body.status !== 'completed') chapter.completedOn = undefined;
    chapter.status = body.status;
  }
  if (body.topics !== undefined) chapter.topics = cleanTopics(body.topics);
  if (body.resources !== undefined) chapter.resources = cleanResources(body.resources);
  chapter.updatedBy = req.user._id;
  await chapter.save();
  res.json({ chapter });
}));

// PUT /api/teacher/syllabus/order  { batch, subject, ids: [chapterId, …] } → new teaching order
router.put('/order', asyncHandler(async (req, res) => {
  const { batch, subject, ids } = req.body || {};
  await checkTeaches(req.user._id, batch, subject);
  if (!Array.isArray(ids)) throw new HttpError(400, 'Send the chapters in their new order');
  const existing = await Chapter.find({ batch, subject }).select('_id').lean();
  const known = new Set(existing.map((c) => String(c._id)));
  if (ids.length !== known.size || !ids.every((id) => known.has(String(id)))) {
    throw new HttpError(409, 'The chapter list changed. Refresh and try again.');
  }
  await Chapter.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: i + 1 } } } })));
  res.json({ ok: true });
}));

// DELETE /api/teacher/syllabus/:id
router.delete('/:id', asyncHandler(async (req, res) => {
  const chapter = await loadChapter(req.user._id, req.params.id);
  await chapter.deleteOne();
  res.json({ ok: true });
}));

export default router;
