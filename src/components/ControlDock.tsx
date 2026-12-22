import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Mic,
  Moon,
  Palette,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import {
  ORB_KINDS,
  ORB_STATES,
  type AudioSourceType,
  type OrbKindPreset,
  type OrbState,
  type OrbWrapper,
} from '../orb/presets';

type DockTab = 'kinds' | 'audio' | 'props';

const WRAPPERS: { id: OrbWrapper; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'ring', label: 'Ring' },
  { id: 'frame', label: 'Frame' },
  { id: 'glass', label: 'Glass' },
];

interface ControlDockProps {
  orbState: OrbState;
  onStateChange: (state: OrbState) => void;
  kind: OrbKindPreset;
  onKindChange: (kind: OrbKindPreset) => void;
  size: number;
  onSizeChange: (size: number) => void;
  speedOverride: number;
  onSpeedChange: (speed: number) => void;
  swirlOverride: number;
  onSwirlChange: (swirl: number) => void;
  wrapper: OrbWrapper;
  onWrapperChange: (wrapper: OrbWrapper) => void;
  paused: boolean;
  onTogglePaused: () => void;
  darkTheme: boolean;
  onToggleTheme: () => void;
  audioSource: AudioSourceType;
  audioFileName: string;
  audioError: string | null;
  liveInput: number;
  liveOutput: number;
  manualInput: number;
  manualOutput: number;
  onManualInputChange: (v: number) => void;
  onManualOutputChange: (v: number) => void;
  onSelectAudioSource: (source: AudioSourceType) => void;
  onUploadAudioFile: (file: File) => void;
  onReset: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function ControlDock({
  orbState,
  onStateChange,
  kind,
  onKindChange,
  size,
  onSizeChange,
  speedOverride,
  onSpeedChange,
  swirlOverride,
  onSwirlChange,
  wrapper,
  onWrapperChange,
  paused,
  onTogglePaused,
  darkTheme,
  onToggleTheme,
  audioSource,
  audioFileName,
  audioError,
  liveInput,
  liveOutput,
  manualInput,
  manualOutput,
  onManualInputChange,
  onManualOutputChange,
  onSelectAudioSource,
  onUploadAudioFile,
  onReset,
  collapsed,
  onToggleCollapse,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('kinds');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadAudioFile(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed bottom-4 left-1/2 z-20 flex flex-col items-center w-[min(1040px,95vw)] pointer-events-none"
      style={{
        transform: collapsed
          ? 'translate(-50%, calc(100% - 34px))'
          : 'translate(-50%, 0)',
        transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1.5 flex items-center gap-1.5 px-3 py-1 rounded-t-lg rounded-b-sm text-[11px] font-medium tracking-wide bg-white/95 dark:bg-[rgba(12,14,20,0.92)] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white border border-slate-200 dark:border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/50"
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show controls' : 'Hide controls'}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            <span>Show controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Hide controls</span>
          </>
        )}
      </button>

      <div className="pointer-events-auto w-full rounded-xl bg-white/95 dark:bg-[rgba(12,14,20,0.92)] border border-slate-200 dark:border-white/10 shadow-[0_14px_42px_rgba(0,0,0,0.12)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.55)] overflow-hidden">
        {/* Top Row: States + Section Tabs + Theme Switch */}
        <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-white/8">
          <div
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
            role="tablist"
            aria-label="Orb states"
          >
            {ORB_STATES.map((s) => {
              const active = s.id === orbState;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onStateChange(s.id)}
                  title={s.description}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/60 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/8'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('kinds')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'kinds'
                  ? 'bg-slate-100 text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/6'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>10 Kinds</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('audio')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'audio'
                  ? 'bg-slate-100 text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/6'
              }`}
            >
              {audioSource === 'off' ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>Audio</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('props')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'props'
                  ? 'bg-slate-100 text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/6'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Controls</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkTheme ? 'Switch to light backdrop' : 'Switch to dark backdrop'}
              title={darkTheme ? 'Switch to light backdrop' : 'Switch to dark backdrop'}
              className="ml-1 p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/8 transition-colors cursor-pointer shrink-0"
            >
              {darkTheme ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Bottom Row: Active Panel */}
        <div className="px-3 py-2.5 min-h-[76px] flex items-center">
          {activeTab === 'kinds' && (
            <div
              className="w-full flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
              role="radiogroup"
              aria-label="10 Orb Shader Kinds"
            >
              {ORB_KINDS.map((k) => {
                const selected = k.id === kind.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onKindChange(k)}
                    title={`${k.name} — ${k.subtitle}`}
                    className={`group flex flex-col items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg min-w-[88px] flex-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/60 ${
                      selected
                        ? 'bg-slate-100 dark:bg-white/12 text-slate-950 dark:text-white border border-slate-300 dark:border-white/28'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/6 border border-transparent'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-full block transition-transform duration-150 group-hover:scale-110"
                      style={{
                        background: k.swatchGradient,
                        boxShadow: selected ? `0 0 14px ${k.colorC}80` : 'none',
                      }}
                    />
                    <span className="text-[11px] font-medium leading-none tracking-tight">
                      {k.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'audio' && (
            <div className="w-full flex flex-wrap md:flex-nowrap items-center justify-between gap-4 px-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectAudioSource('off')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    audioSource === 'off'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/6 hover:bg-slate-200 dark:hover:bg-white/12'
                  }`}
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Manual</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAudioSource('synth')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    audioSource === 'synth'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/6 hover:bg-slate-200 dark:hover:bg-white/12'
                  }`}
                >
                  <Waves className="w-3.5 h-3.5" />
                  <span>Demo Synth</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAudioSource('mic')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    audioSource === 'mic'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/6 hover:bg-slate-200 dark:hover:bg-white/12'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Mic</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    audioSource === 'file'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/6 hover:bg-slate-200 dark:hover:bg-white/12'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="max-w-[100px] truncate">
                    {audioSource === 'file' && audioFileName ? audioFileName : 'File'}
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

              <div className="flex items-center gap-5 flex-1 min-w-[240px] max-w-[420px]">
                <SliderControl
                  label="Input"
                  value={audioSource === 'off' ? manualInput : liveInput}
                  min={0}
                  max={1}
                  step={0.02}
                  disabled={audioSource !== 'off'}
                  display={Math.round((audioSource === 'off' ? manualInput : liveInput) * 100) + '%'}
                  onChange={onManualInputChange}
                />
                <SliderControl
                  label="Output"
                  value={audioSource === 'off' ? manualOutput : liveOutput}
                  min={0}
                  max={1}
                  step={0.02}
                  disabled={audioSource !== 'off'}
                  display={Math.round((audioSource === 'off' ? manualOutput : liveOutput) * 100) + '%'}
                  onChange={onManualOutputChange}
                />
              </div>

              {audioError && (
                <p className="w-full text-[11px] text-amber-600 dark:text-amber-300">{audioError}</p>
              )}
            </div>
          )}

          {activeTab === 'props' && (
            <div className="w-full flex flex-wrap md:flex-nowrap items-center justify-between gap-4 px-1">
              <div className="grid grid-cols-3 gap-4 flex-1 min-w-[260px]">
                <SliderControl
                  label="Size"
                  value={size}
                  min={160}
                  max={440}
                  step={4}
                  display={`${size}px`}
                  onChange={onSizeChange}
                />
                <SliderControl
                  label="Speed"
                  value={speedOverride}
                  min={0.05}
                  max={1.8}
                  step={0.05}
                  display={speedOverride.toFixed(2)}
                  onChange={onSpeedChange}
                />
                <SliderControl
                  label="Swirl"
                  value={swirlOverride}
                  min={0}
                  max={0.5}
                  step={0.01}
                  display={swirlOverride.toFixed(2)}
                  onChange={onSwirlChange}
                />
              </div>

              {/* Wrapper selector matching Shdr02 wrapper prop */}
              <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-slate-200 dark:border-white/10">
                {WRAPPERS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onWrapperChange(w.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      wrapper === w.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/8'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={onTogglePaused}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{paused ? 'Play' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={onReset}
                  aria-label="Reset controls"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}

function SliderControl({
  label,
  value,
  min,
  max,
  step,
  display,
  disabled = false,
  onChange,
}: SliderControlProps) {
  return (
    <label className={`flex flex-col gap-0.5 flex-1 ${disabled ? 'opacity-65' : 'cursor-pointer'}`}>
      <span className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        <span className="font-mono-tabular text-slate-800 dark:text-slate-200">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="orb-slider"
      />
    </label>
  );
}
