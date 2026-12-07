
const STORAGE_KEY = 'hotelOmenVisitV1';

const $ = (id) => document.getElementById(id);

const invalidVisit = $('invalidVisit');
const registry = $('registry');

const entries = $('entries');
const entryCount = $('entryCount');

const guestMessage = $('guestMessage');
const characterCount = $('characterCount');
const leaveMessage = $('leaveMessage');
const messageForm = $('messageForm');

const submissionMessage = $('submissionMessage');
const continueReceipt = $('continueReceipt');

const printer = new Audio('/audio/printer.mp3');

printer.preload = 'auto';
printer.volume = 0.85;
printer.loop = false;

let submitting = false;
let printing = false;

// --------------------------------
// VISIT DATA
// --------------------------------

function loadVisit() {
  try {
    return JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) || 'null'
    );
  } catch (error) {
    console.warn('Cannot load visit:', error);
    return null;
  }
}

function saveVisit(data) {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(data)
    );
  } catch (error) {
    console.warn('Cannot save visit:', error);
  }
}

function completedStay(data) {
  if (
    !data ||
    (!data.checkoutVerified &&
     !data.checkoutComplete)
  ) {
    return false;
  }

  const choices = data.choices || {};

  return (
    Boolean(data.fortuneText) &&
    ['answered', 'ignored'].includes(choices.knock) &&
    ['answered', 'ignored'].includes(choices.phone) &&
    ['followed', 'ignored'].includes(choices.rule04)
  );
}

let visit = loadVisit();

// --------------------------------
// RESTORE MESSAGE INPUT
// --------------------------------

// Always keep the guest feedback form visible.

function showMessageForm() {
  if (!messageForm || !guestMessage) return;

  messageForm.hidden = false;
  messageForm.removeAttribute('hidden');
  messageForm.classList.remove('hidden');

  messageForm.style.removeProperty('display');

  guestMessage.hidden = false;
  guestMessage.disabled = false;
  guestMessage.readOnly = false;

  guestMessage.removeAttribute('hidden');
  guestMessage.removeAttribute('disabled');
  guestMessage.removeAttribute('readonly');

  leaveMessage.hidden = false;
  leaveMessage.disabled = false;
  leaveMessage.textContent = 'LEAVE MESSAGE';

  characterCount.textContent =
    `${guestMessage.value.length} / 120`;
}

// --------------------------------
// FORMAT DATE
// --------------------------------

function formatDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'DATE UNKNOWN';
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).toUpperCase();
}

// --------------------------------
// DISPLAY GUEST ENTRIES
// --------------------------------

function renderNotes(notes) {
  entries.replaceChildren();

  if (!notes.length) {
    const empty = document.createElement('p');

    empty.className = 'empty-message';

    empty.textContent =
      'No previous messages have been recorded.';

    entries.appendChild(empty);
    return;
  }

  notes.forEach((note, index) => {
    const article = document.createElement('article');
    article.className = 'entry';

    const meta = document.createElement('div');
    meta.className = 'entry-meta';

    const number = document.createElement('span');

    number.textContent =
      `ENTRY ${String(notes.length - index).padStart(3, '0')}`;

    const date = document.createElement('span');
    date.textContent = formatDate(note.at);

    const text = document.createElement('p');
    text.className = 'entry-text';

    text.textContent = note.text;

    meta.append(number, date);
    article.append(meta, text);

    entries.appendChild(article);
  });
}

// --------------------------------
// LOAD SHARED GUESTBOOK
// --------------------------------

async function loadGuestbook() {
  try {
    const response = await fetch('/api/guestbook', {
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error('Unable to load guestbook.');
    }

    const data = await response.json();

    renderNotes(
      Array.isArray(data.notes)
        ? data.notes
        : []
    );

    entryCount.textContent =
      String(data.totalNotes ?? 0).padStart(3, '0');

  } catch (error) {
    console.warn('Guestbook loading error:', error);

    entries.replaceChildren();

    const message = document.createElement('p');

    message.className = 'empty-message';

    message.textContent =
      'The guest registry is temporarily unavailable.';

    entries.appendChild(message);

    entryCount.textContent = '—';
  }
}

// --------------------------------
// CHARACTER COUNT
// --------------------------------

function updateCharacterCount() {
  characterCount.textContent =
    `${guestMessage.value.length} / 120`;
}

// --------------------------------
// SUBMIT FEEDBACK
// --------------------------------

async function submitMessage() {
  if (submitting || printing) return;

  const text = guestMessage.value
    .replace(/\s+/g, ' ')
    .trim();

  if (!text || text.length > 120) {
    submissionMessage.textContent =
      'Please enter 1–120 characters.';

    guestMessage.focus();
    return;
  }

  submitting = true;

  leaveMessage.disabled = true;
  leaveMessage.textContent = 'RECORDING...';

  submissionMessage.textContent = '';

  try {
    const response = await fetch('/api/guestbook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ text })
    });

    const data = await response.json();

    if (!response.ok || !data.ok) {
      throw new Error(
        data.error || 'Unable to save your feedback.'
      );
    }

    visit.guestbookSubmitted = true;
    saveVisit(visit);

    // Keep the form visible after submission.
    // Clear only the previous message.
    guestMessage.value = '';

    updateCharacterCount();

    submissionMessage.textContent =
      'Thank you. Your feedback has been recorded.';

    // Display the newly submitted entry.
    await loadGuestbook();

  } catch (error) {
    console.warn('Feedback submission failed:', error);

    submissionMessage.textContent =
      'Unable to save your feedback. Please try again.';

  } finally {
    submitting = false;

    leaveMessage.disabled = false;
    leaveMessage.textContent = 'LEAVE MESSAGE';

    showMessageForm();
  }
}

// --------------------------------
// PRINT DEPARTURE RECEIPT
// --------------------------------

function goToReceipt() {
  window.location.href = '/story.html';
}

async function printReceipt() {
  if (printing || !completedStay(visit)) return;

  printing = true;

  continueReceipt.disabled = true;
  continueReceipt.textContent = 'PRINTING RECEIPT...';

  let finished = false;

  function finish() {
    if (finished) return;

    finished = true;
    goToReceipt();
  }

  const fallback = window.setTimeout(
    finish,
    6500
  );

  try {
    printer.currentTime = 0;

    printer.addEventListener(
      'ended',
      () => {
        clearTimeout(fallback);
        finish();
      },
      { once: true }
    );

    await printer.play();

  } catch (error) {
    console.warn('Printer audio unavailable:', error);

    clearTimeout(fallback);

    window.setTimeout(finish, 700);
  }
}

// --------------------------------
// INITIALIZE
// --------------------------------

if (!completedStay(visit)) {
  invalidVisit.hidden = false;
  registry.hidden = true;

} else {
  invalidVisit.hidden = true;
  registry.hidden = false;

  // Always restore the input area.
  // Previous submissions do not hide it.
  showMessageForm();

  loadGuestbook();

  guestMessage.addEventListener(
    'input',
    updateCharacterCount
  );

  leaveMessage.addEventListener(
    'click',
    submitMessage
  );

  continueReceipt.addEventListener(
    'click',
    printReceipt
  );
}
