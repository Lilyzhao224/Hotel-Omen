
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js')
    .then((registration) => {
      const isPage1 =
        location.pathname === '/' ||
        location.pathname.endsWith('/index.html');

      if (!isPage1) return;

      let started = false;

      function tryPreload() {
        if (started) return;

        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight -
            window.innerHeight
        );

        const progress = window.scrollY / maxScroll;

        // Wait until the user has started
        // exploring the hallway.
        if (progress < 0.20) return;

        started = true;

        navigator.serviceWorker.ready.then((ready) => {
          ready.active?.postMessage({
            type: 'PRELOAD_ROOM'
          });
        });

        window.removeEventListener('scroll', tryPreload);
      }

      window.addEventListener('scroll', tryPreload, {
        passive: true
      });

      tryPreload();
    })
    .catch((error) => {
      console.warn('Service worker unavailable:', error);
    });
}
