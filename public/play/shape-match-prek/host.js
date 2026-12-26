export const PROTOCOL = 1;

































export const DEFAULT_SETTINGS           = { audio: true, music: true, reducedMotion: false };

/**
 * Talks to the website through postMessage. Only messages from our own origin and our parent window are trusted.
 * The game never reads storage and never sees a profile id: the website owns all child data.
 */
export function createHost(gameId        , version        , win         = window)       {
  const embedded = win.parent !== win;
  const listeners = { settings: []                             , pause: []                  , resume: []                   };
  let resolveInit                        = () => {};
  const initPromise = new Promise          (r => { resolveInit = r; });

  const send = (msg             ) => {
    if (embedded) win.parent.postMessage(msg, win.location.origin);
    else console.info('[ell-kit dev host] game sent', msg);
  };

  win.addEventListener('message', (e              ) => {
    if (e.origin !== win.location.origin || e.source !== win.parent) return;
    const m = e.data               ;
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'HostInit': {
        const { type: _t, ...init } = m;
        resolveInit({ ...init, settings: { ...DEFAULT_SETTINGS, ...init.settings } });
        break;
      }
      case 'HostSettings': listeners.settings.forEach(cb => cb({ ...DEFAULT_SETTINGS, ...m.settings })); break;
      case 'HostPause': listeners.pause.forEach(cb => cb()); break;
      case 'HostResume': listeners.resume.forEach(cb => cb()); break;
    }
  });

  // Pause when the tab is hidden, even if the website forgets to tell us.
  win.document.addEventListener('visibilitychange', () => {
    (win.document.hidden ? listeners.pause : listeners.resume).forEach(cb => cb());
  });

  return {
    embedded,
    send,
    ready() {
      send({ type: 'GameReady', protocol: PROTOCOL, gameId, version });
      if (!embedded) {
        // Dev mode: no website around. Use defaults, and allow ?level=3 in the URL to test a start level.
        const level = Number(new URLSearchParams(win.location.search).get('level')) || undefined;
        resolveInit({ protocol: PROTOCOL, startLevel: level, settings: DEFAULT_SETTINGS });
      }
      return initPromise;
    },
    onSettings: cb => { listeners.settings.push(cb); },
    onPause: cb => { listeners.pause.push(cb); },
    onResume: cb => { listeners.resume.push(cb); },
  };
}
