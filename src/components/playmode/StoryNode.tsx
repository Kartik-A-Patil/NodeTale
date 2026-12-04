import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Play, Lock, Check } from "lucide-react";
import type { StoryOption } from "../../core/runtime/StoryRuntime";
import { leadFromChoice } from "../../motion/screens";

interface StoryNodeProps {
  label: string;
  content: string;
  options: StoryOption[];
  onOptionClick: (id: string) => void;
  hasVisual: boolean;
  /** A panel is open over the scene: keys and timers wait. */
  paused?: boolean;
  /** Shown on an ending: how many of the story's endings this device has found. */
  endings?: { found: number; total: number };
}

// Paragraphs fade in one after another; the choices wait until the text is in.
// Quick enough that a typical scene is readable in well under a second.
const STEP_MS = 90;
const FADE_MS = 320;
const MAX_STAGGER = 8; // long scenes don't make the player wait forever

const noMotion = () => {
  if (typeof window === "undefined") return false;
  const level = document.documentElement.dataset.motion;
  return level ? level === "off" : typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));

// One scene. Mounted fresh per scene (keyed by node id), so the reveal restarts.
export const StoryNode: React.FC<StoryNodeProps> = ({ label, content, options, onOptionClick, hasVisual, paused = false, endings }) => {
  const textRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(noMotion);

  useLayoutEffect(() => {
    if (revealed || !textRef.current) return;
    const blocks = Array.from(textRef.current.children) as HTMLElement[];
    blocks.forEach((el, i) => el.style.setProperty("--i", String(Math.min(i + 1, MAX_STAGGER))));
    const timer = setTimeout(() => setRevealed(true), Math.min(blocks.length + 1, MAX_STAGGER) * STEP_MS + FADE_MS);
    return () => clearTimeout(timer);
  }, [revealed, content]);

  const open = options.filter((o) => !o.locked);

  // Timed choice: the open choice with the shortest timeout is taken when its
  // time runs out. The clock starts once the text is in and stops while paused.
  const auto = open.filter((o) => o.timeout).sort((a, b) => a.timeout! - b.timeout!)[0];
  const [elapsed, setElapsed] = useState(0);
  const ticking = !!auto && revealed && !paused;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setElapsed((e) => e + 100), 100);
    return () => clearInterval(timer);
  }, [ticking]);
  useEffect(() => {
    if (auto && elapsed >= auto.timeout! * 1000) onOptionClick(auto.edgeId);
  }, [auto, elapsed, onOptionClick]);
  const secondsLeft = auto ? Math.max(0, Math.ceil(auto.timeout! - elapsed / 1000)) : 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
      const digit = /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
      if (!digit && e.key !== "Enter" && e.key !== " ") return;
      // A focused choice button already handles Enter/Space itself.
      if (!digit && e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (!revealed) return setRevealed(true);
      if (digit) {
        const opt = options[digit - 1];
        if (opt && !opt.locked) onOptionClick(opt.edgeId);
      } else if (open.length === 1) {
        onOptionClick(open[0].edgeId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, revealed, options, open, onOptionClick]);

  return (
    <div
      // my-auto, not justify-center: centred when it fits, scrollable from the top when it doesn't.
      className={`flex flex-col h-full p-8 md:p-16 overflow-y-auto ${hasVisual ? "w-full bg-black" : "w-full mx-auto"}`}
      onClick={() => !revealed && setRevealed(true)}
    >
      <div className="max-w-xl w-full m-auto flex flex-col gap-8 animate-in fade-in duration-500">
        <div className="space-y-6">
          <h1 className="nt-scene-title text-3xl md:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-amber-200 font-serif tracking-tight">
            {label}
          </h1>
          <div
            ref={textRef}
            className={`play-content nt-prose nt-reveal ${revealed ? "is-revealed" : ""} text-lg md:text-xl text-zinc-300 leading-relaxed font-serif font-light whitespace-pre-wrap`}
            dangerouslySetInnerHTML={{ __html: content }}
          />
        </div>

        <div
          className={`flex flex-col gap-3 pt-4 transition-opacity duration-300 ${revealed ? "opacity-100" : "opacity-0 pointer-events-none"}`}
          aria-hidden={!revealed}
        >
          {auto && (
            <div className="h-1 overflow-hidden rounded-full bg-zinc-800" aria-hidden>
              <div
                // Scaled, not resized, so the countdown never causes layout. One pulse near the end.
                className={`h-full w-full origin-left bg-orange-500/70 transition-transform duration-100 ease-linear ${secondsLeft <= 3 ? "nt-last-seconds" : ""}`}
                style={{ transform: `scaleX(${Math.max(0, 1 - elapsed / (auto.timeout! * 1000))})` }}
              />
            </div>
          )}
          {options.map((opt, idx) => {
            const key = idx < 9 ? <kbd className="shrink-0 w-6 text-center rounded border border-current/30 font-mono text-xs opacity-60" aria-hidden>{idx + 1}</kbd> : null;
            return opt.locked ? (
              <div
                key={opt.edgeId}
                aria-disabled="true"
                className="px-6 py-4 border border-zinc-900 bg-zinc-950/60 rounded-lg text-lg text-zinc-600 cursor-not-allowed"
              >
                <div className="flex items-center gap-3">
                  {key}
                  <span className="flex-1">{opt.label}</span>
                  <Lock size={16} aria-hidden />
                </div>
                <div className="mt-1 pl-9 text-sm font-mono text-zinc-500">{opt.lockedReason}</div>
              </div>
            ) : (
              <button
                key={opt.edgeId}
                onClick={(e) => { leadFromChoice(e.currentTarget); onOptionClick(opt.edgeId); }}
                data-choice
                tabIndex={revealed ? 0 : -1}
                className="group relative px-6 py-4 bg-zinc-900/50 border border-zinc-800 hover:border-orange-500/50 hover:bg-zinc-800/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 text-left rounded-lg transition-all duration-300 text-lg overflow-hidden"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-orange-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                <div className={`relative flex items-center gap-3 ${opt.visited ? "text-zinc-500" : "text-zinc-200"}`}>
                  {key}
                  <span className="flex-1 group-hover:text-white transition-colors">{opt.label}</span>
                  {auto?.edgeId === opt.edgeId && (
                    <span className="text-xs font-mono text-orange-400">auto in {secondsLeft}s</span>
                  )}
                  {opt.visited && (
                    <span className="flex items-center gap-1 text-xs font-mono uppercase tracking-wider">
                      <Check size={12} aria-hidden /> seen
                    </span>
                  )}
                  <Play size={16} className="opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 text-orange-500 fill-current" aria-hidden />
                </div>
              </button>
            );
          })}

          {options.length === 0 && (
            <div data-ending className="text-center p-8 border border-dashed border-zinc-800 rounded-lg">
              <span className="text-zinc-500 italic font-serif">End of story</span>
              {endings && endings.total > 0 && (
                <div data-endings-found className="mt-2 font-mono text-sm text-zinc-400">
                  {endings.found} of {endings.total} {endings.total === 1 ? "ending" : "endings"} found
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
