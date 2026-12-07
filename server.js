
import express from 'express';
import { JSONFilePreset } from 'lowdb/node';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';
import crypto from 'node:crypto';

const app = express();

const __dirname = path.dirname(
  fileURLToPath(import.meta.url)
);

const PORT = Number(process.env.PORT) || 3000;

const dataDirectory =
  process.env.DATA_DIR || __dirname;

await mkdir(dataDirectory, { recursive: true });

const db = await JSONFilePreset(
  path.join(dataDirectory, 'guests.json'),
  {
    visits: [],
    notes: []
  }
);

if (!Array.isArray(db.data.visits)) {
  db.data.visits = [];
}

if (!Array.isArray(db.data.notes)) {
  db.data.notes = [];
}

app.disable('x-powered-by');
app.use(express.json({ limit: '12kb' }));

app.use(
  '/vendor',
  express.static(path.join(__dirname, 'node_modules'))
);

app.use(
  express.static(path.join(__dirname, 'public'))
);

const allowedChoices = [
  'follow',
  'skip',
  'answer',
  'ignore'
];

function countChoice(value) {
  return db.data.visits.filter((visit) =>
    Array.isArray(visit.choices) &&
    visit.choices.includes(value)
  ).length;
}

function publicNote(note) {
  return {
    id: String(note.id || ''),
    text: String(note.text || ''),
    at: String(note.at || '')
  };
}

function cleanMessage(value) {
  if (typeof value !== 'string') return '';

  return value
    .replace(/\s+/g, ' ')
    .trim();
}

function getGuestbookData() {
  const notes = db.data.notes
    .filter((item) =>
      typeof item.text === 'string' &&
      item.text.trim().length > 0
    )
    .slice(-30)
    .reverse()
    .map(publicNote);

  return {
    connected: true,
    totalNotes: db.data.notes.length,
    notes
  };
}

let writeQueue = Promise.resolve();

function saveDatabase() {
  const next = writeQueue
    .catch(() => {})
    .then(() => db.write());

  writeQueue = next;
  return next;
}

// -----------------------------------
// EXISTING TRACES API
// -----------------------------------

app.get('/api/traces', (req, res) => {
  res.json({
    connected: true,
    total: db.data.visits.length,
    ritual: {
      follow: countChoice('follow'),
      skip: countChoice('skip')
    },
    phone: {
      answer: countChoice('answer'),
      ignore: countChoice('ignore')
    }
  });
});

app.post('/api/visit', async (req, res) => {
  const incoming = req.body?.choices;

  if (
    !Array.isArray(incoming) ||
    incoming.length !== 2 ||
    !incoming.every((value) =>
      allowedChoices.includes(value)
    )
  ) {
    return res.status(400).json({
      error: 'Invalid visit choices.'
    });
  }

  db.data.visits.push({
    id: crypto.randomUUID(),
    choices: incoming,
    at: new Date().toISOString()
  });

  try {
    await saveDatabase();
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Visit save failed:', error);
    res.status(500).json({
      error: 'Unable to save visit.'
    });
  }
});

// -----------------------------------
// SHARED GUESTBOOK API
// -----------------------------------

app.get('/api/guestbook', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(getGuestbookData());
});

async function addNote(req, res) {
  const text = cleanMessage(req.body?.text);

  if (!text || text.length > 120) {
    return res.status(400).json({
      error: 'Please write 1–120 characters.'
    });
  }

  const note = {
    id: crypto.randomUUID(),
    text,
    at: new Date().toISOString()
  };

  db.data.notes.push(note);

  // Keep the shared registry bounded.
  if (db.data.notes.length > 500) {
    db.data.notes = db.data.notes.slice(-500);
  }

  try {
    await saveDatabase();

    res.status(201).json({
      ok: true,
      note: publicNote(note)
    });
  } catch (error) {
    console.error('Guest note save failed:', error);

    res.status(500).json({
      error: 'Unable to save your message.'
    });
  }
}

app.post('/api/guestbook', addNote);

// Preserve the older endpoint.
app.post('/api/note', addNote);

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `HOTEL OMEN ready at http://localhost:${PORT}`
  );
});
