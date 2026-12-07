
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// HOTEL OMEN — ROOM 204

const $ = (id) => document.getElementById(id);

// Elements
const world = $('roomWorld');
const loadingScreen = $('loadingScreen');
const loadingBar = $('loadingBar');
const loadingText = $('loadingText');
const errorMessage = $('errorMessage');

const scrollHint = $('scrollHint');
const roomClock = $('roomClock');
const progressLabel = $('progress');

const arrival = $('arrival');
const beforeSleep = $('beforeSleep');
const morning = $('morning');

const instructionsPrompt = $('instructionsPrompt');
const instructionsOverlay = $('instructionsOverlay');
const closeInstructions = $('closeInstructions');

const knockingOverlay = $('knockingOverlay');
const knockResponse = $('knockResponse');
const knockResponseTitle = $('knockResponseTitle');
const knockResponseText = $('knockResponseText');
const knockBack = $('knockBack');
const staySilent = $('staySilent');

const nightTransition = $('nightTransition');

const phoneOverlay = $('phoneOverlay');
const phoneResponse = $('phoneResponse');
const phoneResponseTitle = $('phoneResponseTitle');
const phoneResponseText = $('phoneResponseText');
const answerPhone = $('answerPhone');
const ignorePhone = $('ignorePhone');

const rulePrompt = $('rulePrompt');
const ruleOverlay = $('ruleOverlay');
const closeRuleButton = $('closeRule');

const departureOverlay = $('departureOverlay');
const followRule = $('followRule');
const ignoreRule = $('ignoreRule');

const countOverlay = $('countOverlay');
const countNumber = $('countNumber');

const stageEnding = $('stageEnding');
const proceedCheckout = $('proceedCheckout');

// ------------------------------------
// SAVE PLAYER DATA
// ------------------------------------

const STORAGE_KEY = 'hotelOmenVisitV1';

function loadVisit() {
  try {
    return JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) || 'null'
    );
  } catch (error) {
    console.warn(error);
    return null;
  }
}

function updateVisit(data) {
  const visit = loadVisit();
  if (!visit) return;

  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...visit, ...data })
    );
  } catch (error) {
    console.warn(error);
  }
}

function saveChoice(name, value, time) {
  const visit = loadVisit();
  if (!visit) return;

  updateVisit({
    choices: {
      ...(visit.choices || {}),
      [name]: value
    },
    storyTime: time
  });
}

// ------------------------------------
// STORY STATE
// ------------------------------------

let progress = 0;
let modelReady = false;
let loadingFinished = false;
let eventActive = false;

let instructionsRead = false;
let knockingDone = false;
let overnightDone = false;
let phoneDone = false;
let ruleRead = false;
let departureDone = false;
let leavingRoom = false;

history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

// ------------------------------------
// HELPERS
// ------------------------------------

const clamp01 = (n) => Math.max(0, Math.min(1, n));

function smooth(value, start, end) {
  if (end <= start) return value >= end ? 1 : 0;

  const t = clamp01((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

function intervalFade(value, a, b, c, d) {
  return Math.min(
    smooth(value, a, b),
    1 - smooth(value, c, d)
  );
}

function showOverlay(element, opacity) {
  element.style.opacity = String(opacity);
  element.style.visibility =
    opacity > 0.005 ? 'visible' : 'hidden';
}

function maxScroll() {
  return Math.max(
    1,
    document.documentElement.scrollHeight -
    window.innerHeight
  );
}

function lockPage() {
  eventActive = true;
  document.body.classList.add('event-locked');

  scrollHint.hidden = true;
  instructionsPrompt.hidden = true;
  rulePrompt.hidden = true;
}

function unlockPage() {
  eventActive = false;
  document.body.classList.remove('event-locked');

  updateScroll();
  updateNarrative();
}

// ------------------------------------
// WEB AUDIO
// ------------------------------------

const AudioContextClass =
  window.AudioContext || window.webkitAudioContext;

let audioContext = null;

const soundFiles = {
  knock: '/audio/knocking.mp3',
  phone: '/audio/telephone.mp3'
};

const soundVolumes = {
  knock: 0.8,
  phone: 0.65
};

const soundBuffers = {
  knock: null,
  phone: null
};

const playingSounds = {
  knock: null,
  phone: null
};

const soundVersions = {
  knock: 0,
  phone: 0
};

async function fetchSound(name) {
  const response = await fetch(soundFiles[name]);

  if (!response.ok) {
    throw new Error(`Cannot load ${soundFiles[name]}`);
  }

  return response.arrayBuffer();
}

const downloads = {
  knock: fetchSound('knock').catch(console.warn),
  phone: fetchSound('phone').catch(console.warn)
};

function getBuffer(name) {
  if (!audioContext) return Promise.resolve(null);

  if (!soundBuffers[name]) {
    soundBuffers[name] = (async () => {
      const bytes = await downloads[name];
      if (!bytes) return null;

      return audioContext.decodeAudioData(
        bytes.slice(0)
      );
    })().catch((error) => {
      console.warn('Audio decode:', error);
      return null;
    });
  }

  return soundBuffers[name];
}

// Browser audio unlocks on a real user action.
function unlockAudio() {
  if (!AudioContextClass) return;

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  if (audioContext.state === 'suspended') {
    audioContext.resume().catch(console.warn);
  }

  getBuffer('knock');
  getBuffer('phone');
}

window.addEventListener(
  'pointerdown',
  unlockAudio,
  { passive: true }
);

function stopSound(name) {
  soundVersions[name]++;

  const sound = playingSounds[name];
  if (!sound) return;

  try {
    sound.source.stop();
  } catch (error) {
    // It may already have ended.
  }

  sound.source.disconnect();
  sound.gain.disconnect();
  playingSounds[name] = null;
}

async function playSound(name, loop = true) {
  stopSound(name);
  const version = soundVersions[name];

  if (!audioContext) return;

  const buffer = await getBuffer(name);
  if (!buffer || version !== soundVersions[name]) return;

  try {
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    if (version !== soundVersions[name]) return;

    const source = audioContext.createBufferSource();
    const gain = audioContext.createGain();

    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = soundVolumes[name];

    source.connect(gain);
    gain.connect(audioContext.destination);

    playingSounds[name] = { source, gain };

    source.onended = () => {
      if (playingSounds[name]?.source === source) {
        source.disconnect();
        gain.disconnect();
        playingSounds[name] = null;
      }
    };

    source.start();

  } catch (error) {
    console.warn('Sound unavailable:', error);
  }
}

window.addEventListener('pagehide', () => {
  stopSound('knock');
  stopSound('phone');
});

// ------------------------------------
// SCROLL
// ------------------------------------

function updateScroll() {
  let allowedProgress = 1;

  if (!instructionsRead) {
    allowedProgress = 0.20;
  } else if (!knockingDone) {
    allowedProgress = 0.35;
  } else if (!overnightDone) {
    allowedProgress = 0.54;
  } else if (!phoneDone) {
    allowedProgress = 0.72;
  } else if (!ruleRead) {
    allowedProgress = 0.85;
  } else if (!departureDone) {
    allowedProgress = 0.93;
  }

  const maximum = maxScroll();
  const requested = window.scrollY / maximum;

  progress = clamp01(
    Math.min(requested, allowedProgress)
  );

  if (requested > allowedProgress + 0.002) {
    window.scrollTo(0, maximum * allowedProgress);
  }

  progressLabel.textContent =
    `${String(Math.round(progress * 100)).padStart(2, '0')}%`;

  if (!overnightDone) {
    roomClock.textContent =
      progress < 0.20 ? '11:59 PM' : '12:05 AM';
  } else {
    roomClock.textContent =
      progress < 0.85 ? '7:30 AM' : '8:00 AM';
  }

  scrollHint.hidden =
    !loadingFinished ||
    eventActive ||
    progress > 0.025;

  if (
    !modelReady ||
    !loadingFinished ||
    eventActive
  ) {
    return;
  }

  if (instructionsRead && !knockingDone && progress >= 0.34) {
    startKnocking();
    return;
  }

  if (knockingDone && !overnightDone && progress >= 0.53) {
    startOvernight();
    return;
  }

  if (overnightDone && !phoneDone && progress >= 0.71) {
    startPhone();
    return;
  }

  if (ruleRead && !departureDone && progress >= 0.92) {
    startDeparture();
    return;
  }

  updateNarrative();
}

window.addEventListener(
  'scroll',
  updateScroll,
  { passive: true }
);

// ------------------------------------
// RULES 01–03
// ------------------------------------

function openInstructions() {
  if (
    eventActive ||
    !loadingFinished ||
    instructionsRead ||
    progress < 0.19
  ) return;

  lockPage();
  instructionsOverlay.hidden = false;
  closeInstructions.focus();
}

closeInstructions.addEventListener('click', () => {
  instructionsOverlay.hidden = true;
  instructionsRead = true;
  unlockPage();
});

// ------------------------------------
// KNOCKING EVENT
// ------------------------------------

function startKnocking() {
  if (eventActive || knockingDone) return;

  lockPage();
  knockingOverlay.hidden = false;

  playSound('knock', true);
  knockBack.focus();
}

function chooseKnock(choice) {
  if (!eventActive || knockingDone) return;

  knockingDone = true;
  stopSound('knock');

  saveChoice('knock', choice, '12:05 AM');

  knockingOverlay.hidden = true;
  knockResponse.hidden = false;

  if (choice === 'answered') {
    knockResponseTitle.textContent = 'Something answers.';
    knockResponseText.textContent =
      'The same knocking returns from the corridor.';

    window.setTimeout(() => {
      playSound('knock', false);
    }, 500);

  } else {
    knockResponseTitle.textContent = 'The sound stops.';
    knockResponseText.textContent =
      'For a moment, you listen for another knock.';
  }

  window.setTimeout(() => {
    stopSound('knock');
    knockResponse.hidden = true;
    unlockPage();
  }, 2800);
}

knockBack.addEventListener('click', () => {
  chooseKnock('answered');
});

staySilent.addEventListener('click', () => {
  chooseKnock('ignored');
});

// ------------------------------------
// AFTER ONE NIGHT
// ------------------------------------

function startOvernight() {
  if (eventActive || overnightDone) return;

  lockPage();
  nightTransition.hidden = false;

  requestAnimationFrame(() => {
    nightTransition.classList.add('visible');
  });

  window.setTimeout(() => {
    nightTransition.classList.add('show-text');
  }, 900);

  window.setTimeout(() => {
    overnightDone = true;
    roomClock.textContent = '7:30 AM';
  }, 2700);

  window.setTimeout(() => {
    nightTransition.classList.remove('show-text');
  }, 3400);

  window.setTimeout(() => {
    nightTransition.classList.remove('visible');
  }, 3900);

  window.setTimeout(() => {
    nightTransition.hidden = true;
    unlockPage();
  }, 4900);
}

// ------------------------------------
// TELEPHONE EVENT
// ------------------------------------

function startPhone() {
  if (eventActive || phoneDone) return;

  lockPage();
  phoneOverlay.hidden = false;

  playSound('phone', true);
  answerPhone.focus();
}

function choosePhone(choice) {
  if (!eventActive || phoneDone) return;

  phoneDone = true;
  stopSound('phone');

  saveChoice('phone', choice, '7:30 AM');

  phoneOverlay.hidden = true;
  phoneResponse.hidden = false;

  if (choice === 'answered') {
    phoneResponseTitle.textContent = 'A voice speaks.';
    phoneResponseText.textContent =
      '"Your departure has already been arranged."';
  } else {
    phoneResponseTitle.textContent = 'The ringing stops.';
    phoneResponseText.textContent =
      'The room is quiet. No message is left.';
  }

  window.setTimeout(() => {
    phoneResponse.hidden = true;
    unlockPage();
  }, 2800);
}

answerPhone.addEventListener('click', () => {
  choosePhone('answered');
});

ignorePhone.addEventListener('click', () => {
  choosePhone('ignored');
});

// ------------------------------------
// RULE 04
// ------------------------------------

function openRule() {
  if (
    eventActive ||
    !phoneDone ||
    ruleRead ||
    progress < 0.84
  ) return;

  lockPage();
  ruleOverlay.hidden = false;
  closeRuleButton.focus();
}

closeRuleButton.addEventListener('click', () => {
  ruleOverlay.hidden = true;
  ruleRead = true;
  unlockPage();
});

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.key.toLowerCase() !== 'f') {
    return;
  }

  const target = event.target;

  if (
    target instanceof HTMLElement &&
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  ) return;

  unlockAudio();

  if (!eventActive && !instructionsRead && progress >= 0.19) {
    event.preventDefault();
    openInstructions();
    return;
  }

  if (!eventActive && phoneDone && !ruleRead && progress >= 0.84) {
    event.preventDefault();
    openRule();
  }
});

// ------------------------------------
// DEPARTURE
// ------------------------------------

function startDeparture() {
  if (eventActive || departureDone) return;

  lockPage();
  departureOverlay.hidden = false;
  followRule.focus();
}

function showStageEnding() {
  stopSound('knock');
  stopSound('phone');

  stageEnding.hidden = false;
  proceedCheckout.focus();
}

function chooseDeparture(choice) {
  if (!eventActive || departureDone) return;

  departureDone = true;
  saveChoice('rule04', choice, '8:00 AM');

  departureOverlay.hidden = true;

  if (choice === 'followed') {
    countOverlay.hidden = false;

    let count = 1;
    countNumber.textContent = String(count);

    const interval = window.setInterval(() => {
      count++;

      if (count <= 5) {
        countNumber.textContent = String(count);
      }

      if (count >= 5) {
        window.clearInterval(interval);

        window.setTimeout(() => {
          countOverlay.hidden = true;
          showStageEnding();
        }, 900);
      }
    }, 950);

  } else {
    showStageEnding();
  }
}

followRule.addEventListener('click', () => {
  chooseDeparture('followed');
});

ignoreRule.addEventListener('click', () => {
  chooseDeparture('ignored');
});

// ------------------------------------
// GO TO CHECK-OUT
// ------------------------------------

proceedCheckout.addEventListener('click', () => {
  if (!departureDone || leavingRoom) return;

  leavingRoom = true;

  stopSound('knock');
  stopSound('phone');

  updateVisit({
    storyTime: '8:00 AM',
    readyForCheckout: true
  });

  window.location.href = '/checkout.html';
});

// ------------------------------------
// TEXT VISIBILITY
// ------------------------------------

function updateNarrative() {
  if (!modelReady || !loadingFinished) return;

  const p = progress;

  showOverlay(
    arrival,
    intervalFade(p, 0, 0.01, 0.10, 0.18)
  );

  showOverlay(
    beforeSleep,
    knockingDone && !overnightDone
      ? intervalFade(p, 0.39, 0.43, 0.49, 0.54)
      : 0
  );

  showOverlay(
    morning,
    overnightDone
      ? intervalFade(p, 0.55, 0.60, 0.66, 0.71)
      : 0
  );

  instructionsPrompt.hidden = !(
    !eventActive && !instructionsRead && p >= 0.19
  );

  rulePrompt.hidden = !(
    !eventActive && phoneDone && !ruleRead && p >= 0.84
  );
}

// ------------------------------------
// THREE.JS ROOM
// ------------------------------------

const scene = new THREE.Scene();
scene.background = new THREE.Color('#110e0b');

const camera = new THREE.PerspectiveCamera(
  58,
  window.innerWidth / window.innerHeight,
  0.03,
  500
);

// Your confirmed POV. Do not change.
const START_POSITION = new THREE.Vector3(
  -8.0052, 5.3917, 3.4519
);

const START_TARGET = new THREE.Vector3(
  2.9788, 5.6549, 1.0794
);

const CAMERA_MOVEMENT = [
  {
    p: 0,
    position: [0, 0, 0],
    target: [0, 0, 0]
  },
  {
    p: 0.3,
    position: [0.12, 0, -0.03],
    target: [0.12, -0.02, -0.25]
  },
  {
    p: 0.55,
    position: [0.18, 0, -0.08],
    target: [0.35, -0.04, -0.12]
  },
  {
    p: 0.8,
    position: [0.25, 0, -0.10],
    target: [0.05, -0.02, 0.25]
  },
  {
    p: 1,
    position: [0.25, 0, -0.10],
    target: [0.05, -0.02, 0.25]
  }
];

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 1.5)
);

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

world.appendChild(renderer.domElement);

camera.position.copy(START_POSITION);
camera.lookAt(START_TARGET);

const currentPosition = START_POSITION.clone();
const currentTarget = START_TARGET.clone();
const wantedPosition = new THREE.Vector3();
const wantedTarget = new THREE.Vector3();

function updateCamera(delta) {
  const p = clamp01(progress);

  let a = CAMERA_MOVEMENT[0];
  let b = CAMERA_MOVEMENT[CAMERA_MOVEMENT.length - 1];

  for (let i = 0; i < CAMERA_MOVEMENT.length - 1; i++) {
    if (
      p >= CAMERA_MOVEMENT[i].p &&
      p <= CAMERA_MOVEMENT[i + 1].p
    ) {
      a = CAMERA_MOVEMENT[i];
      b = CAMERA_MOVEMENT[i + 1];
      break;
    }
  }

  const t = smooth(p, a.p, b.p);

  const positionOffset =
    new THREE.Vector3(...a.position).lerp(
      new THREE.Vector3(...b.position),
      t
    );

  const targetOffset =
    new THREE.Vector3(...a.target).lerp(
      new THREE.Vector3(...b.target),
      t
    );

  wantedPosition
    .copy(START_POSITION)
    .add(positionOffset);

  wantedTarget
    .copy(START_TARGET)
    .add(targetOffset);

  currentPosition.lerp(
    wantedPosition,
    1 - Math.exp(-3 * delta)
  );

  currentTarget.lerp(
    wantedTarget,
    1 - Math.exp(-3 * delta)
  );

  camera.position.copy(currentPosition);
  camera.lookAt(currentTarget);
}

// ------------------------------------
// LOAD 3D MODEL
// ------------------------------------

function showError(error) {
  console.error(error);
  loadingScreen.hidden = true;

  errorMessage.hidden = false;
  errorMessage.textContent =
    'Unable to load Room 204. Check the model path.';
}

new GLTFLoader().load(
  '/models/hotel-room-small.glb',

  async (gltf) => {
    try {
      const texture =
        await gltf.parser.getDependency('texture', 0);

      if (!texture) throw new Error('Room texture missing');

      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;

      gltf.scene.traverse((object) => {
        if (!object.isMesh) return;

        object.material = new THREE.MeshBasicMaterial({
          map: texture,
          color: 0xffffff,
          side: THREE.DoubleSide,
          toneMapped: false
        });
      });

      scene.add(gltf.scene);
      modelReady = true;

      loadingBar.style.width = '100%';
      loadingText.textContent = 'Ready';

      requestAnimationFrame(() => {
        loadingScreen.classList.add('fadeOut');
      });

      window.setTimeout(() => {
        loadingScreen.hidden = true;
        loadingFinished = true;
        updateScroll();
        updateNarrative();
      }, 1050);

    } catch (error) {
      showError(error);
    }
  },

  (event) => {
    if (event.total > 0) {
      const percent = Math.round(
        event.loaded / event.total * 100
      );

      loadingBar.style.width = `${percent}%`;
      loadingText.textContent = `Loading... ${percent}%`;
    }
  },

  showError
);

// ------------------------------------
// RENDER
// ------------------------------------

let previousTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  const delta = Math.min(
    0.06,
    (now - previousTime) / 1000
  );

  previousTime = now;

  if (modelReady) {
    updateCamera(delta);
    updateNarrative();
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 1.5)
  );

  updateScroll();
});

updateScroll();
