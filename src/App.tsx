import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Shdr02 } from './components/ui/shdr-02';
import { ControlDock } from './components/ControlDock';
import { OrbAudioEngine, type AudioMetrics } from './orb/audioEngine';
import {
  DEFAULT_STATE_PRESETS,
  DEFAULT_STATE_VOLUMES,
  ORB_KINDS,
  ORB_STATES,
  type AudioSourceType,
  type OrbKindPreset,
  type OrbState,
  type OrbWrapper,
} from './orb/presets';

const STORAGE_KEY = 'shdr02-studio-prefs-v1';

interface SavedPrefs {
  state?: OrbState;
  kindId?: string;
  size?: number;
  wrapper?: OrbWrapper;
  darkTheme?: boolean;
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedPrefs) : {};
  } catch {
    return {};
  }
}

export default function App() {
  const initial = useMemo(() => loadPrefs(), []);

  const [orbState, setOrbState] = useState<OrbState>(() =>
    ORB_STATES.some((s) => s.id === initial.state) ? (initial.state as OrbState) : 'speaking'
  );
  const [kind, setKind] = useState<OrbKindPreset>(
    () => ORB_KINDS.find((k) => k.id === initial.kindId) ?? ORB_KINDS[0]
  );
  const [size, setSize] = useState<number>(() =>
    typeof initial.size === 'number' ? Math.max(160, Math.min(440, initial.size)) : 340
  );
  const [wrapper, setWrapper] = useState<OrbWrapper>(() => initial.wrapper ?? 'ring');
  const [darkTheme, setDarkTheme] = useState<boolean>(() => initial.darkTheme ?? true);

  const [speedOverride, setSpeedOverride] = useState<number>(
    DEFAULT_STATE_PRESETS.speaking.speed ?? 0.96
  );
  const [swirlOverride, setSwirlOverride] = useState<number>(
    DEFAULT_STATE_PRESETS.speaking.swirl ?? 0.12
  );
  const [manualInput, setManualInput] = useState<number>(
    DEFAULT_STATE_VOLUMES.speaking.input
  );
  const [manualOutput, setManualOutput] = useState<number>(
    DEFAULT_STATE_VOLUMES.speaking.output
  );
  const [paused, setPaused] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pulseToken, setPulseToken] = useState(0);

  const [audioSource, setAudioSource] = useState<AudioSourceType>('off');
  const [audioFileName, setAudioFileName] = useState('');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [liveInput, setLiveInput] = useState(0);
  const [liveOutput, setLiveOutput] = useState(0);

  const audioEngine = useMemo(() => new OrbAudioEngine(), []);
  const metricsRef = useRef<AudioMetrics>({ bass: 0, mid: 0, treble: 0, energy: 0, beat: 0 });

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkTheme);
  }, [darkTheme]);

  // Persist lightweight preferences locally
  useEffect(() => {
    try {
      const payload: SavedPrefs = { state: orbState, kindId: kind.id, size, wrapper, darkTheme };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [orbState, kind.id, size, wrapper, darkTheme]);

  // Sync audio engine mode + cleanup on unmount
  useEffect(() => {
    audioEngine.setMode(orbState);
  }, [audioEngine, orbState]);

  useEffect(() => {
    return () => {
      audioEngine.dispose();
    };
  }, [audioEngine]);

  // Poll live audio analyser when Mic / Demo Synth / File is active
  useEffect(() => {
    if (audioSource === 'off') return;
    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;
    let uiTick = 0;

    const loop = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.08);
      last = now;
      elapsed += dt;
      const meta = ORB_STATES.find((s) => s.id === orbState) ?? ORB_STATES[4];
      audioEngine.sample(elapsed, dt, meta.cadenceEnergy, meta.cadenceBurst, metricsRef.current);

      uiTick += dt;
      if (uiTick >= 0.05) {
        uiTick = 0;
        if (audioSource === 'mic') {
          setLiveInput(Math.min(1, metricsRef.current.energy * 1.45));
          setLiveOutput(0.08 + metricsRef.current.bass * 0.35);
        } else {
          setLiveInput(Math.min(1, metricsRef.current.mid * 0.85));
          setLiveOutput(Math.min(1, metricsRef.current.energy * 1.35));
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [audioEngine, audioSource, orbState]);

  const handleStateChange = useCallback((next: OrbState) => {
    setOrbState(next);
    const p = DEFAULT_STATE_PRESETS[next];
    const v = DEFAULT_STATE_VOLUMES[next];
    setSpeedOverride(p.speed ?? 0.7);
    setSwirlOverride(p.swirl ?? 0.1);
    setManualInput(v.input);
    setManualOutput(v.output);
  }, []);

  const handleSelectAudioSource = useCallback(
    async (source: AudioSourceType) => {
      setAudioError(null);
      try {
        if (source === 'off') {
          audioEngine.stopAll();
          setAudioSource('off');
        } else if (source === 'synth') {
          audioEngine.startSynth();
          setAudioSource('synth');
        } else if (source === 'mic') {
          await audioEngine.startMic();
          setAudioSource('mic');
        }
      } catch (err) {
        setAudioError(
          err instanceof Error
            ? err.message
            : 'Unable to access microphone. Try Demo Synth instead.'
        );
        setAudioSource('off');
      }
    },
    [audioEngine]
  );

  const handleUploadAudioFile = useCallback(
    async (file: File) => {
      setAudioError(null);
      try {
        await audioEngine.loadFile(file);
        setAudioFileName(file.name);
        setAudioSource('file');
      } catch {
        setAudioError('Could not play that audio file. Please pick an MP3, WAV, or OGG.');
        setAudioSource('off');
      }
    },
    [audioEngine]
  );

  const handleReset = useCallback(() => {
    setOrbState('speaking');
    setKind(ORB_KINDS[0]);
    setSize(340);
    setWrapper('ring');
    setSpeedOverride(DEFAULT_STATE_PRESETS.speaking.speed ?? 0.96);
    setSwirlOverride(DEFAULT_STATE_PRESETS.speaking.swirl ?? 0.12);
    setManualInput(DEFAULT_STATE_VOLUMES.speaking.input);
    setManualOutput(DEFAULT_STATE_VOLUMES.speaking.output);
    setPaused(false);
    setPulseToken((n) => n + 1);
  }, []);

  // Keyboard shortcuts: H hide UI, 1-6 states, [ ] kinds, Space pulse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'h') {
        setCollapsed((c) => !c);
      } else if (k === ' ') {
        e.preventDefault();
        setPulseToken((n) => n + 1);
      } else if (k === '[') {
        setKind((curr) => {
          const i = ORB_KINDS.findIndex((item) => item.id === curr.id);
          return ORB_KINDS[(i - 1 + ORB_KINDS.length) % ORB_KINDS.length];
        });
      } else if (k === ']') {
        setKind((curr) => {
          const i = ORB_KINDS.findIndex((item) => item.id === curr.id);
          return ORB_KINDS[(i + 1) % ORB_KINDS.length];
        });
      } else if (k >= '1' && k <= '6') {
        const next = ORB_STATES[parseInt(k, 10) - 1];
        if (next) handleStateChange(next.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStateChange]);

  const activeStateMeta = ORB_STATES.find((s) => s.id === orbState) ?? ORB_STATES[4];
  const activeVolumes =
    audioSource === 'off'
      ? { input: manualInput, output: manualOutput }
      : { input: liveInput, output: liveOutput };

  return (
    <main
      className="relative w-full h-full overflow-hidden flex items-center justify-center transition-colors duration-500 bg-[#f6f7f9] dark:bg-[#030407] text-slate-900 dark:text-slate-100"
      style={{
        backgroundImage: darkTheme
          ? `radial-gradient(circle at 50% 45%, ${kind.ambientDark}66 0%, #030407 52%)`
          : `radial-gradient(circle at 50% 45%, ${kind.ambientLight} 0%, #f6f7f9 62%)`,
      }}
    >
      {/* Minimal Top-Left Wordmark & Quiet Metadata */}
      <header className="fixed top-6 left-6 z-10 pointer-events-none select-none">
        <h1 className="font-display text-xl md:text-2xl font-semibold tracking-tight leading-none">
          Lumina
        </h1>
        <p className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{kind.name}</span>
          <span aria-hidden="true">·</span>
          <span>{activeStateMeta.label}</span>
          {audioSource !== 'off' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {audioSource === 'synth'
                  ? 'Demo Synth'
                  : audioSource === 'mic'
                  ? 'Live Mic'
                  : 'Audio Track'}
              </span>
            </>
          )}
        </p>
      </header>

      {/* Quiet interaction hint */}
      {!collapsed && (
        <div className="hidden md:flex fixed top-7 right-6 z-10 pointer-events-none items-center gap-2 text-[11px] text-slate-400 dark:text-slate-500">
          <span>Hover to warp</span>
          <span aria-hidden="true">·</span>
          <span>Drag to spin</span>
          <span aria-hidden="true">·</span>
          <span>Click to pulse</span>
          <span aria-hidden="true">·</span>
          <span>H to hide</span>
        </div>
      )}

      {/* Centered Hero Shdr02 Component */}
      <div className="flex items-center justify-center -mt-12 md:-mt-16">
        <Shdr02
          size={size}
          state={orbState}
          params={{ speed: speedOverride, swirl: swirlOverride }}
          statePresets={DEFAULT_STATE_PRESETS}
          stateVolumes={DEFAULT_STATE_VOLUMES}
          volumes={activeVolumes}
          wrapper={wrapper}
          wrapperColor="currentColor"
          paused={paused}
          pauseOffscreen
          maxDpr={1.5}
          ariaLabel="Assistant status"
          styleIndex={kind.styleIndex}
          pulseToken={pulseToken}
        />
      </div>

      {/* Collapsible Bottom Dock */}
      <ControlDock
        orbState={orbState}
        onStateChange={handleStateChange}
        kind={kind}
        onKindChange={setKind}
        size={size}
        onSizeChange={setSize}
        speedOverride={speedOverride}
        onSpeedChange={setSpeedOverride}
        swirlOverride={swirlOverride}
        onSwirlChange={setSwirlOverride}
        wrapper={wrapper}
        onWrapperChange={setWrapper}
        paused={paused}
        onTogglePaused={() => setPaused((p) => !p)}
        darkTheme={darkTheme}
        onToggleTheme={() => setDarkTheme((d) => !d)}
        audioSource={audioSource}
        audioFileName={audioFileName}
        audioError={audioError}
        liveInput={liveInput}
        liveOutput={liveOutput}
        manualInput={manualInput}
        manualOutput={manualOutput}
        onManualInputChange={setManualInput}
        onManualOutputChange={setManualOutput}
        onSelectAudioSource={handleSelectAudioSource}
        onUploadAudioFile={handleUploadAudioFile}
        onReset={handleReset}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
      />
    </main>
  );
}
