
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const STORAGE_KEY = 'hotelOmenVisitV1';

const canvas = document.getElementById('checkout-canvas');
const introPanel = document.getElementById('introPanel');
const recordPanel = document.getElementById('recordPanel');

const beginButton = document.getElementById('beginCheckoutBtn');
const verifyButton = document.getElementById('verifyBtn');
const receiptButton = document.getElementById('receiptBtn');
const rule4Block = document.getElementById('rule4Block');

function loadVisit() {
  try {
    return JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) || 'null'
    );
  } catch {
    return null;
  }
}

function canCheckout(data) {
  if (!data) return false;

  if (!data.readyForCheckout &&
      !data.checkoutComplete) {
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

const visit = loadVisit();

if (!canCheckout(visit)) {
  introPanel.innerHTML = `
    <p class="eyebrow">HOTEL OMEN</p>
    <h1>No departure record.</h1>
    <p class="intro-copy">
      Please complete your stay in Room 204 first.
    </p>
    <a class="main-btn" href="/">
      RETURN TO HOTEL
    </a>
  `;
} else {
  beginButton.addEventListener('click', () => {
    introPanel.classList.add('fade-out');

    window.setTimeout(() => {
      introPanel.classList.add('hidden');
      recordPanel.classList.remove('hidden');
    }, 600);
  });

  verifyButton.addEventListener('click', () => {
    verifyButton.disabled = true;
    verifyButton.textContent = 'VERIFYING...';

    window.setTimeout(() => {
      rule4Block.classList.remove('hidden');
      verifyButton.classList.add('hidden');

      receiptButton.classList.remove('hidden');
      receiptButton.textContent =
        'CONTINUE TO GUEST REGISTRY';

      receiptButton.focus();
    }, 1200);
  });

  receiptButton.addEventListener('click', () => {
    const currentVisit = loadVisit();

    if (!canCheckout(currentVisit)) return;

    currentVisit.checkoutVerified = true;

    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(currentVisit)
      );

      window.location.href = '/guestbook.html';

    } catch (error) {
      console.warn('Cannot save verification:', error);
    }
  });
}

// --------------------------------
// THREE.JS HALLWAY
// --------------------------------

const scene = new THREE.Scene();
scene.background = new THREE.Color('#100b08');

const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.04,
  150
);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setSize(
  window.innerWidth,
  window.innerHeight
);

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 1.5)
);

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

new GLTFLoader().load(
  '/models/hotel-hallway.glb',

  async (gltf) => {
    try {
      const hallway = gltf.scene;

      const texture =
        await gltf.parser.getDependency('texture', 0);

      if (!texture) {
        throw new Error('Hallway texture missing.');
      }

      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;

      hallway.traverse((object) => {
        if (!object.isMesh) return;

        object.material = new THREE.MeshBasicMaterial({
          map: texture,
          color: 0xffffff,
          side: THREE.DoubleSide,
          toneMapped: false
        });
      });

      scene.add(hallway);
      hallway.updateMatrixWorld(true);

      const bounds =
        new THREE.Box3().setFromObject(hallway);

      const min = bounds.min;
      const max = bounds.max;

      const centerZ = (min.z + max.z) / 2;

      const eyeY = min.y + Math.min(
        1.56,
        (max.y - min.y) * 0.55
      );

      // Same reverse hallway viewpoint:
      // looking toward the original window.
      const checkoutX = min.x + 2.4;

      camera.position.set(
        checkoutX,
        eyeY,
        centerZ
      );

      camera.lookAt(
        checkoutX + 5,
        eyeY + 0.03,
        centerZ
      );

    } catch (error) {
      console.error('Hallway setup failed:', error);
    }
  },

  undefined,

  (error) => {
    console.error('Hallway loading failed:', error);
  }
);

function animate() {
  requestAnimationFrame(animate);
  renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
  camera.aspect =
    window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 1.5)
  );
});
