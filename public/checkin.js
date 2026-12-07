
// =========================================
// HOTEL OMEN — CHECK-IN
// =========================================

// The same key will be used by future pages.
const STORAGE_KEY = 'hotelOmenVisitV1';

// Four possible fortunes.
// The visitor will only receive one.
const FORTUNES = [
  {
    id: 'fortune-01',
    text: 'Something you leave behind will return.'
  },
  {
    id: 'fortune-02',
    text: 'Someone has been here before you.'
  },
  {
    id: 'fortune-03',
    text: 'You will hear something meant for someone else.'
  },
  {
    id: 'fortune-04',
    text: 'Not every instruction is meant to be followed.'
  }
];

// Story time, not a real countdown.
const CHECK_IN_TIME = '11:55 PM';

const cards = document.querySelectorAll('.fortune-card');
const cardContainer = document.getElementById('fortuneOptions');

const welcome = document.getElementById('welcome');
const reveal = document.getElementById('fortuneReveal');
const fortuneMessage = document.getElementById('fortuneMessage');

const enterButton = document.getElementById('enterButton');
const transition = document.getElementById('pageTransition');
const footerStatus = document.getElementById('footerStatus');

let selectedFortune = null;
let entering = false;

// =========================================
// SAVE AND LOAD VISIT
// =========================================

function loadVisit() {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);

    if (!saved) return null;

    const visit = JSON.parse(saved);

    if (!visit || !visit.fortuneText) {
      return null;
    }

    return visit;

  } catch (error) {
    console.warn('Could not read visit:', error);
    return null;
  }
}

function saveVisit(visit) {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(visit)
    );
  } catch (error) {
    console.warn('Could not save visit:', error);
  }
}

// =========================================
// FORTUNE SELECTION
// =========================================

// Randomize which fortunes are behind
// the three visible cards.
function shuffleFortunes() {
  const shuffled = [...FORTUNES];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }

  return shuffled.slice(0, 3);
}

const assignedFortunes = shuffleFortunes();

function chooseFortune(cardIndex) {
  if (selectedFortune || entering) return;

  const fortune = assignedFortunes[cardIndex];

  if (!fortune) return;

  selectedFortune = fortune;

  const visit = {
    version: 1,

    fortuneId: fortune.id,
    fortuneText: fortune.text,

    checkInTime: CHECK_IN_TIME,
    checkInAt: new Date().toISOString(),

    storyTime: CHECK_IN_TIME,

    choices: {
      knock: null,
      phone: null,
      rule04: null
    },

    guestMessage: null,
    checkOutTime: null
  };

  saveVisit(visit);
  showFortune(fortune);
}

// =========================================
// REVEAL ANIMATION
// =========================================

function showFortune(fortune) {
  selectedFortune = fortune;

  cards.forEach((card) => {
    card.disabled = true;
  });

  cardContainer.classList.add('selected');

  // Remove cards after choosing.
  cardContainer.hidden = true;

  // Keep the intro but change its message.
  welcome.querySelector('h1').innerHTML =
    'Your fortune<br>has been drawn.';

  welcome.querySelector('.welcome-description')
    .textContent =
    'The hotel has accepted your selection.';

  welcome.querySelector('.welcome-instruction')
    .textContent = '';

  // Show the visitor's actual fortune.
  fortuneMessage.textContent = fortune.text;

  reveal.hidden = false;

  footerStatus.textContent = 'CHECK-IN CONFIRMED';
}

// =========================================
// ENTER HOTEL
// =========================================

function enterHotel() {
  if (!selectedFortune || entering) return;

  entering = true;
  enterButton.disabled = true;

  // Fade to black.
  transition.classList.add('active');

  // Continue to the existing hallway.
  window.setTimeout(() => {
    window.location.href = '/';
  }, 1050);
}

enterButton.addEventListener('click', enterHotel);

// =========================================
// INITIALIZE
// =========================================

// Refreshing Check-in should not
// generate a second fortune.
const existingVisit = loadVisit();

if (existingVisit) {
  const fortune = {
    id: existingVisit.fortuneId,
    text: existingVisit.fortuneText
  };

  showFortune(fortune);

} else {
  cards.forEach((card) => {
    card.addEventListener('click', () => {
      const index = Number(card.dataset.card);

      chooseFortune(index);
    });
  });
}
