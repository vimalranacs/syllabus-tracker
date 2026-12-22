import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Headphones, Pause, Play, Volume2, X } from 'lucide-react';
import {
  FOCUS_TRACKS,
  playFocusTrack,
  setFocusVolume,
  stopFocusMusic,
  type FocusTrackId,
} from '../../utils/focusMusic';

interface FocusMusicState {
  track: FocusTrackId;
  playing: boolean;
  volume: number; // 0..100
  toggle: () => void;
  playTrack: (id: FocusTrackId) => void;
  setVolume: (v: number) => void;
}

const FocusMusicContext = createContext<FocusMusicState | null>(null);

const PREFS_KEY = 'focusMusicPrefs';

interface Prefs {
  track: FocusTrackId;
  volume: number;
}

function loadPrefs(): Prefs {
  const fallback: Prefs = { track: 'deep', volume: 55 };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      track: FOCUS_TRACKS.some(t => t.id === parsed.track) ? (parsed.track as FocusTrackId) : fallback.track,
      volume: typeof parsed.volume === 'number' ? Math.min(100, Math.max(0, parsed.volume)) : fallback.volume,
    };
  } catch {
    return fallback;
  }
}

export function FocusMusicProvider({ children }: { children: ReactNode }) {
  const [track, setTrack] = useState<FocusTrackId>(() => loadPrefs().track);
  const [volume, setVolumeState] = useState<number>(() => loadPrefs().volume);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);

  // Persist preferences.
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ track, volume }));
    } catch {
      /* noop */
    }
  }, [track, volume]);

  const start = useCallback(
    async (nextTrack: FocusTrackId, nextVolume: number) => {
      await playFocusTrack(nextTrack, nextVolume / 100);
      playingRef.current = true;
      setPlaying(true);
    },
    []
  );

  const toggle = useCallback(() => {
    if (playingRef.current) {
      stopFocusMusic();
      playingRef.current = false;
      setPlaying(false);
    } else {
      void start(track, volume);
    }
  }, [start, track, volume]);

  const playTrack = useCallback(
    (id: FocusTrackId) => {
      setTrack(id);
      void start(id, volume);
    },
    [start, volume]
  );

  const setVolume = useCallback((v: number) => {
    const clamped = Math.min(100, Math.max(0, v));
    setVolumeState(clamped);
    setFocusVolume(clamped / 100);
  }, []);

  // Stop audio when the provider unmounts (logout / app close).
  useEffect(() => {
    return () => {
      stopFocusMusic();
      playingRef.current = false;
    };
  }, []);

  const value: FocusMusicState = { track, playing, volume, toggle, playTrack, setVolume };
  return <FocusMusicContext.Provider value={value}>{children}</FocusMusicContext.Provider>;
}

export function useFocusMusic(): FocusMusicState {
  const ctx = useContext(FocusMusicContext);
  if (!ctx) throw new Error('useFocusMusic must be used inside <FocusMusicProvider>');
  return ctx;
}

function EqualizerBars({ playing }: { playing: boolean }) {
  if (!playing) return null;
  return (
    <span className="flex h-3.5 items-end gap-[2.5px]" aria-hidden="true">
      {[0, 1, 2, 3].map(i => (
        <span key={i} className="eq-bar w-[2.5px] rounded-full bg-current" style={{ height: '100%' }} />
      ))}
    </span>
  );
}

/** Floating dock (bottom-right, above the mobile nav) — available on every page. */
export function FocusMusicDock() {
  const { track, playing, volume, toggle, playTrack, setVolume } = useFocusMusic();
  const [open, setOpen] = useState(false);
  const active = FOCUS_TRACKS.find(t => t.id === track) ?? FOCUS_TRACKS[0];

  return (
    <div className="fixed bottom-20 right-4 z-40 lg:bottom-6 lg:right-6">
      {open && (
        <div className="animate-fade-up mb-3 w-64 rounded-2xl border border-stone-200 bg-white p-4 shadow-xl shadow-stone-900/10 dark:border-stone-700 dark:bg-stone-900">
          <div className="mb-1 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-bold text-stone-800 dark:text-stone-100">
              <Headphones className="h-3.5 w-3.5 text-teal-600" />
              Focus music
            </p>
            <button
              onClick={() => setOpen(false)}
              className="rounded-md p-1 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-600 dark:hover:bg-stone-800"
              aria-label="Close focus music panel"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mb-3 text-[11px] leading-relaxed text-stone-400">
            Gentle sounds generated in your browser — plays only when you press play.
          </p>

          <div className="space-y-1.5" role="radiogroup" aria-label="Choose a sound">
            {FOCUS_TRACKS.map(t => {
              const isActive = t.id === track;
              return (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => playTrack(t.id)}
                  className={
                    'w-full rounded-xl border px-3 py-2 text-left transition-colors ' +
                    (isActive
                      ? 'border-teal-600/40 bg-teal-50 dark:bg-teal-950/50'
                      : 'border-stone-200 hover:border-teal-600/30 hover:bg-stone-50 dark:border-stone-700 dark:hover:bg-stone-800')
                  }
                >
                  <span className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-stone-800 dark:text-stone-100">{t.name}</span>
                    {isActive && playing && (
                      <span className="text-teal-600">
                        <EqualizerBars playing />
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-stone-400">{t.description}</span>
                </button>
              );
            })}
          </div>

          <label className="mt-3 flex items-center gap-2 text-[11px] font-medium text-stone-500">
            <Volume2 className="h-3.5 w-3.5 shrink-0" />
            <span className="sr-only">Music volume</span>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={e => setVolume(Number(e.target.value))}
              className="w-full accent-teal-600"
              aria-label="Music volume"
            />
            <span className="w-8 shrink-0 text-right tabular-nums">{volume}%</span>
          </label>
        </div>
      )}

      <button
        onClick={() => {
          if (open) {
            toggle();
          } else {
            setOpen(true);
          }
        }}
        onDoubleClick={() => setOpen(false)}
        className={
          'flex h-12 items-center gap-2 rounded-full border px-3.5 shadow-lg transition-all active:scale-95 ' +
          (playing
            ? 'border-teal-700 bg-teal-700 text-white shadow-teal-700/30'
            : 'border-stone-200 bg-white text-stone-600 shadow-stone-900/10 hover:border-teal-600/40 hover:text-teal-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300')
        }
        aria-label={playing ? `Pause ${active.name} (open panel)` : 'Open focus music'}
        title={playing ? `${active.name} playing` : 'Focus music'}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        <span className="text-xs font-semibold">{playing ? active.name : 'Focus music'}</span>
        <EqualizerBars playing={playing} />
      </button>
    </div>
  );
}

/** Compact music control for the mock runner top bar. */
export function FocusMusicPill() {
  const { track, playing, toggle } = useFocusMusic();
  const active = FOCUS_TRACKS.find(t => t.id === track) ?? FOCUS_TRACKS[0];
  return (
    <button
      onClick={toggle}
      className={
        'flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors ' +
        (playing
          ? 'border-teal-600/40 bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300'
          : 'border-stone-200 text-stone-500 hover:border-teal-600/40 hover:text-teal-700 dark:border-stone-700')
      }
      aria-label={playing ? `Pause ${active.name}` : `Play ${active.name}`}
      title={`Focus music · ${active.name}`}
    >
      {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      <span className="hidden sm:inline">{playing ? active.name : 'Music'}</span>
      <EqualizerBars playing={playing} />
    </button>
  );
}
