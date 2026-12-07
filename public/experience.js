
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ==========================================
// PAGE ELEMENTS
// ==========================================

const world = document.getElementById('world');
const fallback = document.getElementById('fallback');

const opening = document.getElementById('opening');
const beginCheckin = document.getElementById('beginCheckin');

const checkinOverlay =
  document.getElementById('checkinOverlay');

const guestNameInput =
  document.getElementById('guestName');

const guestNameMessage =
  document.getElementById('guestNameMessage');

const omenSelection =
  document.getElementById('omenSelection');

const omenReveal =
  document.getElementById('omenReveal');

const omenMessage =
  document.getElementById('omenMessage');

const omenCards =
  [...document.querySelectorAll('.omen-card')];

const confirmCheckin =
  document.getElementById('confirmCheckin');

const newStay =
  document.getElementById('newStay');

const registrationStatus =
  document.getElementById('registrationStatus');

const scrollHint =
  document.getElementById('scrollHint');

const storyClock =
  document.getElementById('storyClock');

const percent =
  document.getElementById('percent');

const sections =
  [...document.querySelectorAll('.beat')];

const modal = document.getElementById('modal');
const inspectButton = document.getElementById('inspect');
const closeButton = document.getElementById('closeModal');

const transition =
  document.getElementById('pageTransition');

// ==========================================
// VISIT DATA
// ==========================================

const STORAGE_KEY = 'hotelOmenVisitV1';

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

function loadVisit() {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);

    if (!saved) return null;

    const visit = JSON.parse(saved);

    if (
      !visit ||
      typeof visit.fortuneText !== 'string'
    ) {
      return null;
    }

    return visit;

  } catch (error) {
    console.warn('Could not load visit:', error);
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

function updateVisit(updates) {
  const visit = loadVisit();

  if (!visit) return;

  saveVisit({
    ...visit,
    ...updates
  });
}

// ==========================================
// GUEST NAME
// ==========================================

function getGuestName() {
  return guestNameInput.value.trim();
}

function validateGuestName() {
  const name = getGuestName();

  if (!name) {
    guestNameMessage.hidden = false;
    guestNameInput.focus();
    return false;
  }

  guestNameMessage.hidden = true;
  return true;
}

// Edit the saved name without changing
// the visitor's assigned omen.
guestNameInput.addEventListener('input', () => {
  guestNameMessage.hidden = true;

  const existingVisit = loadVisit();

  if (existingVisit) {
    updateVisit({
      guestName: getGuestName()
    });
  }
});

// ==========================================
// RANDOM FORTUNE ASSIGNMENT
// ==========================================

function shuffleFortunes() {
  const shuffled = [...FORTUNES];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(
      Math.random() * (i + 1)
    );

    [shuffled[i], shuffled[j]] =
      [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, 3);
}

let assignedFortunes = shuffleFortunes();

let selectedFortune = null;
let checkinComplete = false;
let checkinOpen = false;

let progress = 0;
let modelReady = false;
let isTransitioning = false;

// ==========================================
// INITIAL STATE
// ==========================================

document.body.classList.add('checkin-locked');
window.scrollTo(0, 0);

function resetRegistrationUI() {
  selectedFortune = null;

  assignedFortunes = shuffleFortunes();

  guestNameInput.value = '';
  guestNameMessage.hidden = true;

  omenSelection.hidden = false;
  omenReveal.hidden = true;
  newStay.hidden = true;

  registrationStatus.textContent =
    'REGISTRATION PENDING';

  omenCards.forEach((card) => {
    card.disabled = false;
  });
}

// ==========================================
// OPEN CHECK-IN
// ==========================================

function openCheckin() {
  if (checkinOpen || checkinComplete) return;

  checkinOpen = true;
  checkinOverlay.hidden = false;

  beginCheckin.disabled = true;

  const existingVisit = loadVisit();

  if (existingVisit) {
    guestNameInput.value =
      existingVisit.guestName || '';

    selectedFortune = {
      id: existingVisit.fortuneId,
      text: existingVisit.fortuneText
    };

    revealOmen(selectedFortune, true);

  } else {
    resetRegistrationUI();
    guestNameInput.focus();
  }
}

beginCheckin.addEventListener('click', openCheckin);

// ==========================================
// DRAW PERSONAL OMEN
// ==========================================

function chooseOmen(index) {
  if (selectedFortune || checkinComplete) return;

  if (!validateGuestName()) return;

  const fortune = assignedFortunes[index];

  if (!fortune) return;

  selectedFortune = fortune;

  const visit = {
    version: 1,

    guestName: getGuestName(),

    fortuneId: fortune.id,
    fortuneText: fortune.text,

    checkInTime: '11:55 PM',
    checkInAt: new Date().toISOString(),

    storyTime: '11:55 PM',

    choices: {
      knock: null,
      phone: null,
      rule04: null
    },

    guestMessage: null,
    checkOutTime: null
  };

  saveVisit(visit);

  revealOmen(fortune, false);
}

function revealOmen(fortune, isReturning) {
  selectedFortune = fortune;

  omenSelection.hidden = true;
  omenReveal.hidden = false;

  omenMessage.textContent = fortune.text;

  registrationStatus.textContent =
    'REGISTRATION CONFIRMED';

  newStay.hidden = !isReturning;

  omenCards.forEach((card) => {
    card.disabled = true;
  });

  confirmCheckin.focus();
}

omenCards.forEach((card) => {
  card.addEventListener('click', () => {
    const index = Number(card.dataset.card);
    chooseOmen(index);
  });
});

// ==========================================
// START A NEW TEST VISIT
// ==========================================

newStay.addEventListener('click', () => {
  if (checkinComplete) return;

  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn('Could not clear visit:', error);
  }

  resetRegistrationUI();
  guestNameInput.focus();
});

// ==========================================
// COMPLETE CHECK-IN
// ==========================================

function finishCheckin() {
  if (!selectedFortune || checkinComplete) return;

  if (!validateGuestName()) return;

  updateVisit({
    guestName: getGuestName()
  });

  checkinComplete = true;
  checkinOpen = false;

  checkinOverlay.hidden = true;
  opening.classList.add('dismissed');

  document.body.classList.remove('checkin-locked');

  storyClock.hidden = false;
  percent.hidden = false;
  scrollHint.hidden = false;

  updateScroll();
}

confirmCheckin.addEventListener(
  'click',
  finishCheckin
);

// ==========================================
// F — ENTER ROOM PROMPT
// ==========================================

const enterHint = document.createElement('div');

enterHint.id = 'enterHint';

enterHint.innerHTML = `
  <span class="interaction-key">F</span>
  <span class="interaction-label">ENTER ROOM</span>
`;

Object.assign(enterHint.style, {
  position: 'fixed',
  bottom: '10%',
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  color: '#f0e2ca',
  fontFamily: 'monospace',
  fontSize: '11px',
  letterSpacing: '0.14em',
  textShadow: '0 2px 12px #000',
  opacity: '0',
  pointerEvents: 'none',
  transition: 'opacity 0.4s ease',
  zIndex: '20'
});

document.body.appendChild(enterHint);

const keyStyle = document.createElement('style');

keyStyle.textContent = `
  .interaction-key {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: 1px solid rgba(240,226,202,0.75);
    background: rgba(18,11,8,0.7);
    border-radius: 3px;
    font-size: 14px;
  }

  .interaction-label {
    white-space: nowrap;
  }
`;

document.head.appendChild(keyStyle);

// ==========================================
// ENTER ROOM TRANSITION
// ==========================================

function canEnterRoom() {
  return (
    checkinComplete &&
    modelReady &&
    progress >= 0.94 &&
    !isTransitioning &&
    modal.hidden
  );
}

function enterRoom() {
  if (!canEnterRoom()) return;

  isTransitioning = true;
  enterHint.style.opacity = '0';

  updateVisit({
    storyTime: '11:59 PM'
  });

  transition.classList.add('active');

  window.setTimeout(() => {
    window.location.href = '/room.html';
  }, 1050);
}

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;

  const target = event.target;

  if (
    target instanceof HTMLElement &&
    (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT'
    )
  ) {
    return;
  }

  if (event.key.toLowerCase() === 'f') {
    if (canEnterRoom()) {
      event.preventDefault();
      enterRoom();
    }
  }
});

// ==========================================
// SCROLL STORY
// ==========================================

function clamp01(value) {
  return THREE.MathUtils.clamp(value, 0, 1);
}

function updateScroll() {
  if (!checkinComplete) {
    progress = 0;
    return;
  }

  const maximum = Math.max(
    1,
    document.documentElement.scrollHeight -
      window.innerHeight
  );

  progress = clamp01(window.scrollY / maximum);

  percent.textContent =
    `${String(Math.round(progress * 100)).padStart(2, '0')}%`;

  // Story time, not a real countdown.
  if (progress < 0.3) {
    storyClock.textContent = '11:55 PM';
  } else if (progress < 0.7) {
    storyClock.textContent = '11:57 PM';
  } else {
    storyClock.textContent = '11:59 PM';
  }

  scrollHint.hidden = progress > 0.035;

  sections.forEach((section) => {
    const copy = section.querySelector('.copy');

    if (!copy) return;

    const rect = section.getBoundingClientRect();

    const visible =
      rect.top < window.innerHeight * 0.72 &&
      rect.bottom > window.innerHeight * 0.28;

    copy.classList.toggle('visible', visible);
  });

  enterHint.style.opacity =
    canEnterRoom() ? '1' : '0';
}

window.addEventListener('scroll', updateScroll, {
  passive: true
});

window.addEventListener('resize', updateScroll);

// ==========================================
// HOTEL NOTICE
// ==========================================

if (inspectButton && modal && closeButton) {

  inspectButton.addEventListener('click', () => {
    if (!checkinComplete || isTransitioning) return;

    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    enterHint.style.opacity = '0';
    closeButton.focus();
  });

  function closeNotice() {
    modal.hidden = true;
    document.body.style.overflow = '';

    closeButton.blur();
    updateScroll();
  }

  closeButton.addEventListener('click', closeNotice);

  modal.addEventListener('click', (event) => {
    if (event.target === modal) {
      closeNotice();
    }
  });

  window.addEventListener('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      !modal.hidden
    ) {
      closeNotice();
    }
  });
}

// ==========================================
// THREE.JS HOTEL SCENE
// ==========================================

const scene = new THREE.Scene();
scene.background = new THREE.Color('#120c09');

const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.04,
  150
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setSize(
  window.innerWidth,
  window.innerHeight
);

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 1.6)
);

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

world.appendChild(renderer.domElement);

// ==========================================
// LOAD HOTEL HALLWAY
// ==========================================

const loader = new GLTFLoader();

loader.load(
  '/models/hotel-hallway.glb',

  async (gltf) => {
    try {
      const hotel = gltf.scene;

      const texture = await gltf.parser.getDependency(
        'texture',
        0
      );

      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;

      hotel.traverse((node) => {
        if (!node.isMesh) return;

        node.material = new THREE.MeshBasicMaterial({
          map: texture,
          color: 0xffffff,
          side: THREE.DoubleSide,
          toneMapped: false
        });
      });

      scene.add(hotel);
      hotel.updateMatrixWorld(true);

      const bounds =
        new THREE.Box3().setFromObject(hotel);

      const min = bounds.min;
      const max = bounds.max;

      // Camera faces the -X end of the hallway.
      const eyeY =
        min.y + Math.min(
          1.56,
          (max.y - min.y) * 0.55
        );

      const centerZ =
        (min.z + max.z) / 2;

      const startX = max.x - 1.9;
      const endX = min.x + 2.4;

      let currentX = startX;
      let previousTime = performance.now();

      camera.position.set(
        startX,
        eyeY,
        centerZ
      );

      camera.lookAt(
        startX - 5,
        eyeY + 0.03,
        centerZ
      );

      if (fallback) {
        fallback.remove();
      }

      modelReady = true;
      updateScroll();

      function animate(now) {
        requestAnimationFrame(animate);

        const delta = Math.min(
          0.06,
          (now - previousTime) / 1000
        );

        previousTime = now;

        const t = THREE.MathUtils.smoothstep(
          progress,
          0.02,
          0.98
        );

        const targetX = THREE.MathUtils.lerp(
          startX,
          endX,
          t
        );

        currentX = THREE.MathUtils.damp(
          currentX,
          targetX,
          2.8,
          delta
        );

        camera.position.set(
          currentX,
          eyeY,
          centerZ
        );

        camera.lookAt(
          currentX - 5,
          eyeY + 0.03,
          centerZ
        );

        renderer.render(scene, camera);
      }

      requestAnimationFrame(animate);

    } catch (error) {
      console.error('Hallway model error:', error);

      if (fallback) {
        fallback.textContent =
          'Unable to display the hotel hallway.';
      }
    }
  },

  undefined,

  (error) => {
    console.error('Hallway loading error:', error);

    if (fallback) {
      fallback.textContent =
        'Unable to load the hotel hallway.';
    }
  }
);

// ==========================================
// RESPONSIVE CAMERA
// ==========================================

window.addEventListener('resize', () => {
  camera.aspect =
    window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 1.6)
  );
});
