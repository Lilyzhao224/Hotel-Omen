
// HOTEL OMEN — DEPARTURE RECEIPT

const STORAGE_KEY = 'hotelOmenVisitV1';

const $ = (id) => document.getElementById(id);

const missingRecord = $('missingRecord');
const receiptPage = $('receiptPage');

const guestName = $('guestName');
const checkInTime = $('checkInTime');
const checkOutTime = $('checkOutTime');
const fortuneText = $('fortuneText');

const knockChoice = $('knockChoice');
const phoneChoice = $('phoneChoice');
const ruleChoice = $('ruleChoice');

const saveButton = $('saveReceipt');
const printButton = $('printReceipt');
const downloadStatus = $('downloadStatus');

// --------------------------------
// VISIT DATA
// --------------------------------

function loadVisit() {
  try {
    return JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) || 'null'
    );
  } catch (error) {
    console.warn('Cannot read visit:', error);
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

function validVisit(data) {
  if (!data?.fortuneText) return false;

  const choices = data.choices || {};

  return (
    (data.checkoutVerified || data.checkoutComplete) &&
    (data.readyForCheckout || data.checkoutComplete) &&
    ['answered', 'ignored'].includes(choices.knock) &&
    ['answered', 'ignored'].includes(choices.phone) &&
    ['followed', 'ignored'].includes(choices.rule04)
  );
}

function formatKnock(value) {
  return value === 'answered'
    ? 'KNOCKED BACK'
    : 'STAYED SILENT';
}

function formatPhone(value) {
  return value === 'answered'
    ? 'ANSWERED'
    : 'IGNORED';
}

function formatRule(value) {
  return value === 'followed'
    ? 'COMPLETED'
    : 'SKIPPED';
}

// --------------------------------
// DISPLAY RECEIPT
// --------------------------------

let visit = loadVisit();

if (!validVisit(visit)) {
  missingRecord.hidden = false;
  receiptPage.hidden = true;
} else {
  if (!visit.checkoutComplete) {
    visit.checkoutComplete = true;
    visit.checkOutTime = '8:00 AM';
    visit.storyTime = '8:00 AM';
    visit.checkOutAt = new Date().toISOString();

    saveVisit(visit);
  }

  showReceipt();
}

function showReceipt() {
  missingRecord.hidden = true;
  receiptPage.hidden = false;

  const choices = visit.choices;

  guestName.textContent =
    visit.guestName || 'GUEST';

  checkInTime.textContent =
    visit.checkInTime || '11:55 PM';

  checkOutTime.textContent =
    visit.checkOutTime || '8:00 AM';

  fortuneText.textContent = visit.fortuneText;

  knockChoice.textContent =
    formatKnock(choices.knock);

  phoneChoice.textContent =
    formatPhone(choices.phone);

  ruleChoice.textContent =
    formatRule(choices.rule04);
}

// --------------------------------
// CANVAS HELPERS
// --------------------------------

function drawLine(ctx, y) {
  ctx.beginPath();
  ctx.strokeStyle = '#aa6656';
  ctx.lineWidth = 2;
  ctx.moveTo(55, y);
  ctx.lineTo(745, y);
  ctx.stroke();
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current
      ? current + ' ' + word
      : word;

    if (
      current &&
      ctx.measureText(candidate).width > maxWidth
    ) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) lines.push(current);

  return lines.length ? lines : [''];
}

function drawRow(ctx, label, value, y) {
  const lines = Array.isArray(value)
    ? value
    : [String(value)];

  ctx.font = '25px monospace';

  ctx.textAlign = 'left';
  ctx.fillStyle = '#775c4c';
  ctx.fillText(label, 55, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#493327';

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(
      lines[i],
      745,
      y + i * 39
    );
  }

  return y + Math.max(55, lines.length * 39);
}

// --------------------------------
// DRAW COMPLETE PNG
// --------------------------------

function createReceiptCanvas(data) {
  const width = 800;

  // Step 1: use a temporary large canvas
  // so the bottom cannot be cut off.
  const draft = document.createElement('canvas');
  draft.width = width;
  draft.height = 2600;

  const ctx = draft.getContext('2d');

  if (!ctx) {
    throw new Error('Canvas is unavailable.');
  }

  const name = data.guestName || 'GUEST';
  const fortune = data.fortuneText || '';

  ctx.font = '25px monospace';
  const nameLines = wrapText(ctx, name, 380);

  ctx.font = 'italic 40px Georgia';
  const fortuneLines = wrapText(ctx, fortune, 650);

  // PAPER BACKGROUND
  ctx.fillStyle = '#e9dfc8';
  ctx.fillRect(0, 0, width, draft.height);

  ctx.fillStyle = 'rgba(117,76,50,0.035)';
  for (let y = 0; y < draft.height; y += 10) {
    ctx.fillRect(0, y, width, 1);
  }

  // TOP RED BORDER
  ctx.fillStyle = '#995245';
  ctx.fillRect(0, 0, width, 10);

  // HEADING
  ctx.textAlign = 'center';
  ctx.fillStyle = '#985344';

  ctx.font = '39px Georgia';
  ctx.fillText('✦', 400, 80);

  ctx.font = 'italic 75px Georgia';
  ctx.fillText('Hotel Omen', 400, 160);

  ctx.fillStyle = '#493327';
  ctx.font = '22px monospace';

  ctx.fillText('DEPARTURE RECEIPT', 400, 214);
  ctx.fillText('ROOM NO. 204', 400, 251);

  drawLine(ctx, 290);

  // GUEST INFORMATION
  let y = 340;

  y = drawRow(ctx, 'NAME OF GUEST', nameLines, y);
  y = drawRow(
    ctx,
    'CHECK-IN',
    data.checkInTime || '11:55 PM',
    y + 13
  );
  y = drawRow(
    ctx,
    'CHECK-OUT',
    data.checkOutTime || '8:00 AM',
    y + 13
  );

  drawLine(ctx, y + 26);

  // PERSONAL OMEN
  y += 87;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#995245';
  ctx.font = '22px monospace';

  ctx.fillText('PERSONAL OMEN', 400, y);

  y += 73;

  ctx.font = 'italic 40px Georgia';
  ctx.fillStyle = '#493327';

  for (const line of fortuneLines) {
    ctx.fillText(line, 400, y);
    y += 53;
  }

  y += 15;
  drawLine(ctx, y);

  // ACTIVITY RECORD
  y += 64;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#995245';
  ctx.font = '22px monospace';

  ctx.fillText('ACTIVITY RECORD', 400, y);

  y += 63;

  const choices = data.choices || {};

  y = drawRow(
    ctx,
    'KNOCKING',
    formatKnock(choices.knock),
    y
  );

  y = drawRow(
    ctx,
    'TELEPHONE',
    formatPhone(choices.phone),
    y + 8
  );

  y = drawRow(
    ctx,
    'RULE 04',
    formatRule(choices.rule04),
    y + 8
  );

  drawLine(ctx, y + 15);

  // FINAL MESSAGE
  y += 75;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#493327';
  ctx.font = '22px monospace';

  ctx.fillText(
    'NO FURTHER INSTRUCTIONS.',
    400,
    y
  );

  // BARCODE
  const barcodeTop = y + 43;

  ctx.fillStyle = '#493327';

  for (let i = 0; i < 118; i++) {
    const x = 105 + i * 5;

    const barWidth =
      i % 5 === 0 ? 4 :
      i % 3 === 0 ? 3 : 2;

    const barHeight =
      i % 4 === 0 ? 53 : 44;

    ctx.fillRect(
      x,
      barcodeTop,
      barWidth,
      barHeight
    );
  }

  // BOTTOM THANK YOU
  const thankYouY = barcodeTop + 108;

  ctx.font = '18px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#493327';

  ctx.fillText(
    'THANK YOU FOR YOUR STAY.',
    400,
    thankYouY
  );

  // Step 2: now calculate the true height
  // INCLUDING the complete barcode and footer.
  const finalHeight = Math.ceil(thankYouY + 75);

  // Step 3: produce a correctly sized canvas.
  const finalCanvas = document.createElement('canvas');

  finalCanvas.width = width;
  finalCanvas.height = finalHeight;

  const finalCtx = finalCanvas.getContext('2d');

  if (!finalCtx) {
    throw new Error('Final canvas is unavailable.');
  }

  finalCtx.drawImage(
    draft,
    0, 0,
    width, finalHeight,
    0, 0,
    width, finalHeight
  );

  return finalCanvas;
}

// --------------------------------
// DOWNLOAD PNG
// --------------------------------

saveButton.addEventListener('click', () => {
  if (!validVisit(visit)) return;

  try {
    const canvas = createReceiptCanvas(visit);

    canvas.toBlob((blob) => {
      if (!blob) {
        downloadStatus.textContent =
          'Unable to generate receipt.';
        return;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download =
        'Hotel-Omen-Departure-Receipt.png';

      document.body.appendChild(link);
      link.click();
      link.remove();

      downloadStatus.textContent =
        'Receipt image generated.';

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1500);

    }, 'image/png');

  } catch (error) {
    console.error(error);

    downloadStatus.textContent =
      'Unable to save receipt.';
  }
});

// --------------------------------
// PRINT
// --------------------------------

printButton.addEventListener('click', () => {
  if (!validVisit(visit)) return;
  window.print();
});
