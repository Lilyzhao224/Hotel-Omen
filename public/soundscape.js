
(() => {
  const path = window.location.pathname;

  const isHallway =
    path === '/' ||
    path.endsWith('/index.html');

  const isRoom =
    path.endsWith('/room.html');

  const isCheckout =
    path.endsWith('/checkout.html');

  if (!isHallway && !isRoom && !isCheckout) {
    return;
  }

  const MUSIC_KEY = 'hotelOmenMusicPositionV1';

  const ambient = new Audio('/audio/ambient.mp3');
  const footsteps = new Audio('/audio/footsteps.mp3');

  ambient.preload = 'auto';
  ambient.loop = true;
  ambient.volume = 0;

  footsteps.preload = 'auto';
  footsteps.loop = true;
  footsteps.volume = 0;
  footsteps.playbackRate = 1;

  const baseVolume = isHallway
    ? 0.38
    : isRoom
      ? 0.28
      : 0.25;

  const maxStepVolume = 0.5;

  let musicStarted = false;
  let musicPending = false;
  let audioUnlocked = false;

  let walkingIntensity = 0;
  let walkingSpeed = 1;
  let targetStepVolume = 0;

  let lastMovementTime = 0;
  let lastWheelTime = 0;
  let lastScrollY = window.scrollY;
  let lastScrollTime = performance.now();

  let footstepPlaying = false;
  let footstepPending = false;

  let leaving = false;
  let printerStarted = false;

  let previousFrame = performance.now();
  let animationFrame = null;

  const clamp = (n, min, max) =>
    Math.max(min, Math.min(max, n));

  // ==================================
  // MUSIC POSITION
  // ==================================

  function getSavedMusicPosition() {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(MUSIC_KEY) || 'null'
      );

      if (!saved || !Number.isFinite(saved.position)) {
        return null;
      }

      if (
        !Number.isFinite(saved.savedAt) ||
        Date.now() - saved.savedAt > 60000
      ) {
        return null;
      }

      return saved.position;

    } catch {
      return null;
    }
  }

  function saveMusicPosition() {
    if (!Number.isFinite(ambient.currentTime)) {
      return;
    }

    try {
      sessionStorage.setItem(
        MUSIC_KEY,
        JSON.stringify({
          position: ambient.currentTime,
          savedAt: Date.now()
        })
      );
    } catch (error) {
      console.warn('Music position not saved:', error);
    }
  }

  function restoreMusicPosition() {
    const saved = getSavedMusicPosition();

    if (saved === null) return;

    try {
      const duration = ambient.duration;

      ambient.currentTime =
        Number.isFinite(duration) && duration > 0
          ? saved % duration
          : saved;

    } catch (error) {
      console.warn('Cannot restore music position:', error);
    }
  }

  ambient.addEventListener(
    'loadedmetadata',
    restoreMusicPosition,
    { once: true }
  );

  // ==================================
  // MUSIC PLAYBACK
  // ==================================

  async function startMusic() {
    if (
      leaving ||
      musicStarted ||
      musicPending
    ) {
      return;
    }

    musicPending = true;

    try {
      await ambient.play();

      musicStarted = true;
      audioUnlocked = true;

    } catch (error) {
      // The browser may require a new user gesture
      // after navigating to another HTML page.
      if (error.name !== 'NotAllowedError') {
        console.warn('Ambient playback:', error);
      }

    } finally {
      musicPending = false;
    }
  }

  function enableAudio() {
    if (leaving) return;

    audioUnlocked = true;
    startMusic();
  }

  ambient.addEventListener('pause', () => {
    musicStarted = false;
  });

  ambient.addEventListener('error', () => {
    console.error('Cannot load ambient.mp3');
  });

  footsteps.addEventListener('error', () => {
    console.error('Cannot load footsteps.mp3');
  });

  // First attempt: play as soon as the page loads.
  // This may work after previous site interaction,
  // depending on browser autoplay policy.
  function attemptAutomaticStart() {
    if (leaving) return;

    startMusic();
  }

  if (ambient.readyState >= 2) {
    attemptAutomaticStart();
  } else {
    ambient.addEventListener(
      'canplay',
      attemptAutomaticStart,
      { once: true }
    );
  }

  // Retry from user interactions.
  window.addEventListener(
    'pointerdown',
    enableAudio,
    { passive: true }
  );

  window.addEventListener('keydown', enableAudio);

  window.addEventListener(
    'touchstart',
    enableAudio,
    { passive: true }
  );

  // Wheel and scroll are useful retry signals,
  // but do not necessarily grant autoplay permission.
  window.addEventListener(
    'wheel',
    startMusic,
    { passive: true }
  );

  window.addEventListener(
    'scroll',
    startMusic,
    { passive: true }
  );

  // ==================================
  // INTERACTION DETECTION
  // ==================================

  function isVisible(id) {
    const element = document.getElementById(id);

    if (!element || element.hidden) {
      return false;
    }

    const style = getComputedStyle(element);

    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden'
    );
  }

  function isBlocked() {
    if (
      document.body.classList.contains('event-locked') ||
      document.body.classList.contains('checkin-locked')
    ) {
      return true;
    }

    const blockedElements = [
      'checkinOverlay',
      'modal',
      'loadingScreen',
      'instructionsOverlay',
      'knockingOverlay',
      'knockResponse',
      'phoneOverlay',
      'phoneResponse',
      'ruleOverlay',
      'departureOverlay',
      'countOverlay',
      'stageEnding',
      'nightTransition'
    ];

    return blockedElements.some(isVisible);
  }

  function canWalk() {
    return (
      audioUnlocked &&
      (isHallway || isRoom) &&
      !isBlocked() &&
      !leaving
    );
  }

  // ==================================
  // FOOTSTEPS
  // ==================================

  async function startFootsteps() {
    if (
      footstepPlaying ||
      footstepPending ||
      !canWalk()
    ) {
      return;
    }

    footstepPending = true;

    try {
      await footsteps.play();
      footstepPlaying = true;

    } catch (error) {
      if (error.name !== 'NotAllowedError') {
        console.warn('Footstep playback:', error);
      }

    } finally {
      footstepPending = false;
    }
  }

  footsteps.addEventListener('pause', () => {
    footstepPlaying = false;
  });

  function registerMovement(distance, elapsed) {
    if (!canWalk()) {
      return;
    }

    const velocity =
      distance / Math.max(elapsed, 16);

    walkingIntensity = clamp(
      velocity / 1.1,
      0.25,
      1
    );

    walkingSpeed = clamp(
      0.9 + velocity * 1.15,
      0.95,
      2.0
    );

    targetStepVolume =
      maxStepVolume * walkingIntensity;

    lastMovementTime = performance.now();

    startFootsteps();
  }

  window.addEventListener(
    'wheel',
    (event) => {
      if (!event.deltaY) return;

      const now = performance.now();

      const elapsed = lastWheelTime
        ? now - lastWheelTime
        : 30;

      lastWheelTime = now;

      let distance = Math.abs(event.deltaY);

      if (event.deltaMode === 1) {
        distance *= 16;
      } else if (event.deltaMode === 2) {
        distance *= window.innerHeight;
      }

      registerMovement(
        Math.min(distance, 400),
        elapsed
      );
    },
    { passive: true }
  );

  window.addEventListener(
    'scroll',
    (event) => {
      const now = performance.now();
      const y = window.scrollY;

      const distance = Math.abs(
        y - lastScrollY
      );

      const elapsed = now - lastScrollTime;

      lastScrollY = y;
      lastScrollTime = now;

      if (!event.isTrusted || distance < 6) {
        return;
      }

      registerMovement(
        Math.min(distance, 300),
        elapsed
      );
    },
    { passive: true }
  );

  // ==================================
  // MUSIC DUCKING
  // ==================================

  function getMusicTarget() {
    if (!musicStarted || leaving) {
      return 0;
    }

    if (isRoom) {
      if (
        isVisible('nightTransition') ||
        isVisible('countOverlay')
      ) {
        return 0;
      }

      if (
        isVisible('knockingOverlay') ||
        isVisible('knockResponse') ||
        isVisible('phoneOverlay') ||
        isVisible('phoneResponse')
      ) {
        return 0.055;
      }

      if (
        isVisible('ruleOverlay') ||
        isVisible('stageEnding')
      ) {
        return 0.10;
      }
    }

    if (isCheckout) {
      if (printerStarted) {
        return 0;
      }

      const reveal = document.getElementById(
        'rule4Block'
      );

      if (
        reveal &&
        !reveal.classList.contains('hidden')
      ) {
        return 0.025;
      }
    }

    return baseVolume;
  }

  // ==================================
  // CHECK-OUT PRINTING
  // ==================================

  if (isCheckout) {
    const receiptButton =
      document.getElementById('receiptBtn');

    if (receiptButton) {
      receiptButton.addEventListener('click', () => {
        printerStarted = true;
        targetStepVolume = 0;
      });
    }
  }

  // ==================================
  // SMOOTH AUDIO MIX
  // ==================================

  function update(now) {
    const delta = clamp(
      (now - previousFrame) / 1000,
      0,
      0.1
    );

    previousFrame = now;

    const walkingRecently =
      now - lastMovementTime < 250;

    if (!walkingRecently || !canWalk()) {
      targetStepVolume = 0;
    }

    const ambientBlend =
      1 - Math.exp(-3.0 * delta);

    const stepBlend =
      1 - Math.exp(-12 * delta);

    const speedBlend =
      1 - Math.exp(-8 * delta);

    ambient.volume = clamp(
      ambient.volume +
      (getMusicTarget() - ambient.volume) *
        ambientBlend,
      0,
      1
    );

    footsteps.volume = clamp(
      footsteps.volume +
      (targetStepVolume - footsteps.volume) *
        stepBlend,
      0,
      1
    );

    const targetRate = walkingRecently
      ? walkingSpeed
      : 1;

    footsteps.playbackRate = clamp(
      footsteps.playbackRate +
      (targetRate - footsteps.playbackRate) *
        speedBlend,
      0.85,
      2
    );

    if (
      footstepPlaying &&
      targetStepVolume === 0 &&
      footsteps.volume < 0.012
    ) {
      footsteps.pause();
    }

    animationFrame =
      requestAnimationFrame(update);
  }

  animationFrame = requestAnimationFrame(update);

  // ==================================
  // VISIBILITY AND NAVIGATION
  // ==================================

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        saveMusicPosition();
        return;
      }

      if (!musicStarted && !leaving) {
        startMusic();
      }
    }
  );

  window.addEventListener('pagehide', () => {
    leaving = true;

    saveMusicPosition();

    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
    }

    ambient.pause();
    footsteps.pause();
  });

  // Keep the current position reasonably fresh.
  ambient.addEventListener('timeupdate', () => {
    if (musicStarted) {
      saveMusicPosition();
    }
  });
})();
