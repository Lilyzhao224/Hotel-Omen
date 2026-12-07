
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

const SUPABASE_URL = (
  process.env.SUPABASE_URL || ''
).replace(/\/+$/, '');

const SUPABASE_SECRET_KEY =
  process.env.SUPABASE_SECRET_KEY || '';

const useCloudDatabase =
  Boolean(SUPABASE_URL && SUPABASE_SECRET_KEY);

if (
  Boolean(SUPABASE_URL) !==
  Boolean(SUPABASE_SECRET_KEY)
) {
  throw new Error(
    'Supabase requires both SUPABASE_URL and SUPABASE_SECRET_KEY.'
  );
}

if (
  useCloudDatabase &&
  !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(
    SUPABASE_URL
  )
) {
  throw new Error(
    'Invalid SUPABASE_URL.'
  );
}

// -----------------------------------
// LOCAL DATABASE
// -----------------------------------

const dataDirectory =
  process.env.DATA_DIR || __dirname;

await mkdir(dataDirectory, {
  recursive: true
});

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

let writeQueue = Promise.resolve();

function saveLocalDatabase() {
  const next = writeQueue
    .catch(() => {})
    .then(() => db.write());

  writeQueue = next;
  return next;
}

// -----------------------------------
// EXPRESS
// -----------------------------------

app.disable('x-powered-by');

app.use(express.json({
  limit: '12kb'
}));

app.use(
  '/vendor',
  express.static(
    path.join(__dirname, 'node_modules')
  )
);

app.use(
  express.static(
    path.join(__dirname, 'public')
  )
);

// -----------------------------------
// SHARED UTILITIES
// -----------------------------------

function cleanMessage(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/\s+/g, ' ')
    .trim();
}

function publicNote(note) {
  return {
    id: String(note.id || ''),
    text: String(note.text || ''),
    at: String(note.at || '')
  };
}

// -----------------------------------
// SUPABASE REQUEST
// -----------------------------------

async function supabaseRequest(
  endpoint,
  options = {}
) {
  if (!useCloudDatabase) {
    throw new Error(
      'Cloud database is not configured.'
    );
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/${endpoint}`,
    {
      ...options,
      signal: AbortSignal.timeout(10000),

      headers: {
        apikey: SUPABASE_SECRET_KEY,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    }
  );

  if (!response.ok) {
    const errorText = await response.text();

    console.error(
      'Supabase request failed:',
      response.status,
      errorText.slice(0, 300)
    );

    throw new Error(
      `Cloud database returned ${response.status}.`
    );
  }

  const text = await response.text();

  return {
    data: text ? JSON.parse(text) : null,
    headers: response.headers
  };
}

// -----------------------------------
// GUESTBOOK READ
// -----------------------------------

function localGuestbook() {
  const notes = db.data.notes
    .filter((note) =>
      typeof note.text === 'string' &&
      note.text.trim().length > 0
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

async function cloudGuestbook() {
  const result = await supabaseRequest(
    'hotel_guestbook' +
    '?select=id,text,at' +
    '&order=at.desc' +
    '&limit=30',
    {
      method: 'GET',
      headers: {
        Prefer: 'count=exact'
      }
    }
  );

  const notes = Array.isArray(result.data)
    ? result.data.map(publicNote)
    : [];

  const contentRange =
    result.headers.get('content-range') || '';

  const totalPart =
    contentRange.split('/').pop();

  const total = Number(totalPart);

  return {
    connected: true,
    totalNotes: Number.isFinite(total)
      ? total
      : notes.length,
    notes
  };
}

app.get('/api/guestbook', async (req, res) => {
  res.set('Cache-Control', 'no-store');

  try {
    const result = useCloudDatabase
      ? await cloudGuestbook()
      : localGuestbook();

    res.json(result);

  } catch (error) {
    console.error(
      'Guestbook read failed:',
      error.message
    );

    res.status(503).json({
      connected: false,
      error: 'Guest registry temporarily unavailable.'
    });
  }
});

// -----------------------------------
// BASIC POST RATE LIMIT
// -----------------------------------

// In-memory rate limiting is suitable
// for a small student project.
// It resets whenever the server restarts.

const requestTimes = new Map();

const RATE_WINDOW = 60 * 1000;
const MAX_POSTS = 3;

function allowGuestbookPost(req) {
  const address = req.ip || 'unknown';
  const now = Date.now();

  const previous =
    requestTimes.get(address) || [];

  const recent = previous.filter(
    (time) => now - time < RATE_WINDOW
  );

  if (recent.length >= MAX_POSTS) {
    requestTimes.set(address, recent);
    return false;
  }

  recent.push(now);
  requestTimes.set(address, recent);

  return true;
}

setInterval(() => {
  const now = Date.now();

  for (const [address, times] of requestTimes) {
    if (
      !times.some(
        (time) => now - time < RATE_WINDOW
      )
    ) {
      requestTimes.delete(address);
    }
  }
}, RATE_WINDOW).unref();

// -----------------------------------
// GUESTBOOK WRITE
// -----------------------------------

async function saveCloudNote(text) {
  const result = await supabaseRequest(
    'hotel_guestbook',
    {
      method: 'POST',
      headers: {
        Prefer: 'return=representation'
      },
      body: JSON.stringify({
        text
      })
    }
  );

  if (
    !Array.isArray(result.data) ||
    !result.data[0]
  ) {
    throw new Error(
      'Cloud database did not return the saved note.'
    );
  }

  return publicNote(result.data[0]);
}

async function saveLocalNote(text) {
  const note = {
    id: crypto.randomUUID(),
    text,
    at: new Date().toISOString()
  };

  db.data.notes.push(note);

  if (db.data.notes.length > 500) {
    db.data.notes =
      db.data.notes.slice(-500);
  }

  await saveLocalDatabase();

  return publicNote(note);
}

async function addGuestbookNote(req, res) {
  const message = cleanMessage(
    req.body?.text
  );

  if (
    message.length < 1 ||
    message.length > 120
  ) {
    return res.status(400).json({
      error: 'Please write 1–120 characters.'
    });
  }

  if (!allowGuestbookPost(req)) {
    return res.status(429).json({
      error: 'Too many messages. Please try again later.'
    });
  }

  try {
    const note = useCloudDatabase
      ? await saveCloudNote(message)
      : await saveLocalNote(message);

    res.status(201).json({
      ok: true,
      note
    });

  } catch (error) {
    console.error(
      'Guestbook write failed:',
      error.message
    );

    res.status(503).json({
      error: 'Unable to save your message.'
    });
  }
}

app.post(
  '/api/guestbook',
  addGuestbookNote
);

// Keep the older endpoint compatible.
app.post(
  '/api/note',
  addGuestbookNote
);

// -----------------------------------
// EXISTING VISIT TRACES
// -----------------------------------

const allowedChoices = [
  'follow',
  'skip',
  'answer',
  'ignore'
];

function countChoice(value) {
  return db.data.visits.filter(
    (visit) =>
      Array.isArray(visit.choices) &&
      visit.choices.includes(value)
  ).length;
}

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
    !incoming.every(
      (value) => allowedChoices.includes(value)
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
    await saveLocalDatabase();

    res.status(201).json({
      ok: true
    });

  } catch (error) {
    console.error(
      'Visit save failed:',
      error
    );

    res.status(500).json({
      error: 'Unable to save visit.'
    });
  }
});

// -----------------------------------
// START SERVER
// -----------------------------------

app.listen(
  PORT,
  '0.0.0.0',
  () => {
    console.log(
      `HOTEL OMEN ready at http://localhost:${PORT}`
    );

    console.log(
      'Guestbook storage:',
      useCloudDatabase
        ? 'Supabase'
        : 'Local lowdb'
    );
  }
);
