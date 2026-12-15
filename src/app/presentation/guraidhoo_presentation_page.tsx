"use client";

import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Expand,
  MapPin,
  Minimize,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import slideData from "./slides.json";

type Step = { title: string; text: string };
type Source = { label: string; url: string };
type Slide = {
  id: string;
  section: string;
  layout: "cover" | "story" | "app" | "roadmap" | "closing";
  eyebrow: string;
  title: string;
  description: string;
  durationSeconds: number;
  notes: string;
  presenterCue?: string;
  stages?: Step[];
  takeaway?: string;
  sources?: Source[];
  appPath?: string;
  frameCaption?: string;
  tag?: string;
  actions?: { label: string; href: string; primary?: boolean }[];
};

const slides = slideData as Slide[];
const plannedSeconds = slides.reduce((sum, slide) => sum + slide.durationSeconds, 0);

const formatClock = (seconds: number) =>
  `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.max(0, seconds) % 60).padStart(2, "0")}`;

const slideNo = (index: number) => String(index + 1).padStart(2, "0");

const eyebrowClass =
  "flex items-center gap-2 text-[clamp(7px,.72vw,10px)] font-bold uppercase tracking-[.15em] text-[#0d7568] dark:text-[#8be0c5] max-[640px]:text-[5px]";
const headingClass =
  "mt-[2.2%] max-w-[90%] text-[clamp(19px,3.1vw,46px)] font-semibold leading-[1.08] tracking-tight text-[#133a37] dark:text-[#ecf8f3] max-[640px]:text-[clamp(14px,3.8vw,22px)]";
const descriptionClass =
  "mt-[2%] max-w-[86%] text-[clamp(10px,1.03vw,15px)] leading-[1.55] text-[#566c65] dark:text-[#acc3b8] max-[640px]:text-[clamp(7px,1.65vw,10px)]";

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div className={eyebrowClass}>
      <span className="h-px w-5 bg-[#0d7568] dark:bg-[#8be0c5] max-[640px]:w-2" />
      {children}
    </div>
  );
}

function SlideCounter({ slide }: { slide: Slide }) {
  return (
    <span className="absolute bottom-[3%] right-[3.3%] text-[clamp(7px,.72vw,10px)] font-semibold tabular-nums text-[#7e9a90] dark:text-[#9cb5a9]">
      {slide.id} <span className="text-[#aabcb3]">/ {slideNo(slides.length - 1)}</span>
    </span>
  );
}

function Steps({ items, roadmap = false }: { items: Step[]; roadmap?: boolean }) {
  return (
    <div
      className={`relative z-10 mt-[3.5%] grid gap-[1.7%] ${roadmap ? "grid-cols-5" : items.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}
    >
      {items.map((item, i) => (
        <div
          key={`${item.title}-${i}`}
          className="min-w-0 rounded-xl border border-[#d5e5df] bg-white/75 px-[7%] py-[8%] shadow-sm dark:border-[#34574d] dark:bg-[#1b3832]/85 max-[640px]:rounded-md"
        >
          <span className="block text-[clamp(7px,.72vw,11px)] font-extrabold tabular-nums text-[#128272] dark:text-[#87dec4] max-[640px]:text-[5px]">
            {slideNo(i)}
          </span>
          <h3 className="mt-2 text-[clamp(10px,1.1vw,17px)] font-semibold leading-tight text-[#173e36] dark:text-[#eef9f4] max-[640px]:mt-1 max-[640px]:text-[clamp(7px,1.6vw,11px)]">
            {item.title}
          </h3>
          <p className="mt-1.5 text-[clamp(8px,.82vw,12px)] leading-[1.5] text-[#657d72] dark:text-[#b3cbc0] max-[640px]:mt-[3px] max-[640px]:text-[clamp(5px,1.2vw,8px)]">
            {item.text}
          </p>
        </div>
      ))}
    </div>
  );
}

function VisitLinks({ actions }: { actions?: Slide["actions"] }) {
  if (!actions?.length) return null;
  return (
    <div className="relative z-10 mt-[3%] flex flex-wrap gap-2">
      {actions.map((action) => (
        <a
          key={action.href}
          href={action.href}
          target="_blank"
          rel="noreferrer"
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-[clamp(7px,.75vw,11px)] font-semibold no-underline transition-colors max-[640px]:px-2 max-[640px]:py-1 ${
            action.primary
              ? "border-[#0d7568] bg-[#0d7568] text-white hover:bg-[#085f55]"
              : "border-[#adcbc0] text-[#286d5c] dark:text-[#b8edde]"
          }`}
        >
          {action.label} <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}

function SlideContent({ slide }: { slide: Slide }) {
  if (slide.layout === "cover") {
    return (
      <div className="relative grid h-full w-full grid-cols-[1.12fr_.88fr] overflow-hidden bg-[#f5f8f4] dark:bg-[#112822]">
        <div className="relative z-10 flex flex-col justify-center px-[9%] py-[6%]">
          <Eyebrow>{slide.eyebrow}</Eyebrow>
          <h1 className="mt-[6%] text-[clamp(21px,4vw,60px)] font-semibold leading-[1.03] tracking-tight text-[#133a37] dark:text-[#effbf5] max-[640px]:text-[clamp(16px,4.4vw,24px)]">
            {slide.title}
          </h1>
          <p className="mt-[6%] max-w-[480px] text-[clamp(10px,1.1vw,16px)] leading-[1.6] text-[#5c726a] dark:text-[#adcdc1] max-[640px]:text-[clamp(7px,1.7vw,10px)]">
            {slide.description}
          </p>
          <div className="mt-[8%] flex items-center gap-1.5 text-[clamp(8px,.8vw,12px)] font-semibold text-[#16796b] dark:text-[#8be0c5]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {slide.tag}
          </div>
          <p className="mt-[9%] text-[clamp(6px,.65vw,10px)] font-semibold uppercase tracking-[.14em] text-[#9aafa4]">
            Community presentation · 2026
          </p>
        </div>
        <div className="relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#09262c] via-[#135350] to-[#0b3734]">
          <div className="absolute left-[7%] top-[4%] flex items-center gap-2 text-[clamp(6px,.65vw,10px)] font-bold tracking-[.13em] text-[#e4fff6]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#bdf98e]" /> LIVE GUIDE
          </div>
          <div className="h-[83%] w-[72%] overflow-hidden rounded-xl border-[5px] border-[#0a2328] bg-white shadow-2xl max-[640px]:rounded-md max-[640px]:border-[3px]">
            <iframe title="Explore Guraidhoo live visitor guide" src={slide.appPath ?? "/"} loading="lazy" className="h-full w-full border-0 bg-white" />
          </div>
          <span className="absolute bottom-[3%] text-[clamp(6px,.75vw,11px)] tracking-wide text-[#b3d5c7]">ai.devemm.com</span>
        </div>
        <SlideCounter slide={slide} />
      </div>
    );
  }

  if (slide.layout === "app") {
    return (
      <div className="relative grid h-full grid-cols-[.81fr_1.19fr] gap-[4%] overflow-hidden bg-[#f5f8f4] px-[6%] py-[5%] dark:bg-[#122721]">
        <div className="flex min-w-0 flex-col justify-center">
          <Eyebrow>{slide.eyebrow}</Eyebrow>
          <h2 className="mt-[6%] text-[clamp(19px,2.8vw,40px)] font-semibold leading-[1.08] tracking-tight text-[#133a37] dark:text-[#eef9f4] max-[640px]:text-[clamp(13px,3.4vw,20px)]">
            {slide.title}
          </h2>
          <p className="mt-[5%] text-[clamp(9px,.95vw,14px)] leading-[1.6] text-[#5e766b] dark:text-[#b2ccc0] max-[640px]:text-[clamp(6px,1.5vw,9px)]">
            {slide.description}
          </p>
          <div className="mt-[6%] grid gap-2 max-[640px]:gap-1">
            {(slide.stages ?? []).map((stage, i) => (
              <div key={stage.title} className="grid grid-cols-[22px_1fr] gap-2 border-t border-[#d4e4dc] pt-2 dark:border-[#315449] max-[640px]:grid-cols-[12px_1fr] max-[640px]:gap-1 max-[640px]:pt-1">
                <span className="text-[clamp(7px,.72vw,10px)] font-bold text-[#128272]">{slideNo(i)}</span>
                <div>
                  <b className="text-[clamp(9px,.88vw,12px)] text-[#1b493c] dark:text-[#e3f5ed] max-[640px]:text-[7px]">{stage.title}</b>
                  <p className="mt-1 text-[clamp(7px,.72vw,10px)] leading-relaxed text-[#657c71] dark:text-[#a8c6ba] max-[640px]:mt-0 max-[640px]:text-[5px]">{stage.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <figure className="flex min-h-0 min-w-0 flex-col justify-center">
          <div className="min-h-0 flex-1 overflow-hidden rounded-lg border-[5px] border-[#143632] bg-white shadow-xl max-[640px]:rounded-md max-[640px]:border-[2px]">
            <iframe title={`${slide.section} live application`} src={slide.appPath ?? "/"} loading="eager" className="h-full w-full border-0 bg-white" />
          </div>
          <figcaption className="pt-[5px] text-[clamp(6px,.65vw,10px)] text-[#658275] dark:text-[#adc9bd] max-[640px]:text-[5px]">
            <span className="font-bold text-[#138775]">LIVE</span> · {slide.frameCaption}
          </figcaption>
        </figure>
        <SlideCounter slide={slide} />
      </div>
    );
  }

  if (slide.layout === "closing") {
    return (
      <div className="relative flex h-full flex-col justify-center overflow-hidden bg-gradient-to-br from-[#0a342f] via-[#0b6055] to-[#113e3b] px-[8%] py-[6%]">
        <div className="absolute -right-[10%] -top-[35%] h-[100%] w-[55%] rounded-full border-[60px] border-[#63cfa1]/10" />
        <div className="relative z-10 max-w-[82%]">
          <p className="text-[clamp(7px,.75vw,11px)] font-bold uppercase tracking-[.17em] text-[#b3f7d7]">{slide.eyebrow}</p>
          <h2 className="mt-[3%] max-w-[940px] text-[clamp(22px,3.9vw,59px)] font-semibold leading-[1.07] tracking-tight text-white max-[640px]:text-[clamp(17px,4.5vw,26px)]">{slide.title}</h2>
          <p className="mt-[3%] max-w-[750px] text-[clamp(9px,1.05vw,16px)] leading-relaxed text-[#cae9df] max-[640px]:text-[clamp(6px,1.55vw,9px)]">{slide.description}</p>
          <div className="mt-[5%] grid grid-cols-3 gap-3 max-[640px]:gap-1">
            {(slide.stages ?? []).map((stage) => (
              <div key={stage.title} className="rounded-lg border border-[#a4ead5]/25 bg-white/10 p-[7%] max-[640px]:rounded-md">
                <b className="text-[clamp(10px,1.13vw,16px)] text-white max-[640px]:text-[7px]">{stage.title}</b>
                <p className="mt-1 text-[clamp(7px,.77vw,11px)] leading-relaxed text-[#cce8db] max-[640px]:text-[5px]">{stage.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-[3%] text-[clamp(10px,1.15vw,17px)] font-bold text-[#c7ffe2]">ai.devemm.com</div>
        </div>
        <SlideCounter slide={slide} />
      </div>
    );
  }

  const roadmap = slide.layout === "roadmap";
  return (
    <div className="relative flex h-full flex-col justify-center overflow-hidden bg-[#f5f8f4] px-[7%] py-[5%] dark:bg-[#132722]">
      <div className="absolute -right-[15%] -top-[60%] h-[105%] w-[60%] rounded-full bg-[#d6ece1]/60 blur-3xl dark:bg-[#33715e]/15" />
      <div className="relative z-10">
        <Eyebrow>{slide.eyebrow}</Eyebrow>
        <h2 className={headingClass}>{slide.title}</h2>
        <p className={descriptionClass}>{slide.description}</p>
        {slide.stages && <Steps items={slide.stages} roadmap={roadmap} />}
        {slide.takeaway && (
          <p className="mt-[2.8%] max-w-[85%] border-l-[3px] border-[#15917a] pl-3 text-[clamp(9px,1vw,15px)] font-medium italic leading-[1.4] text-[#276858] dark:text-[#b0efda] max-[640px]:pl-2 max-[640px]:text-[6px]">
            {slide.takeaway}
          </p>
        )}
        <VisitLinks actions={slide.actions} />
      </div>
      <SlideCounter slide={slide} />
    </div>
  );
}

function SpeakerNotes({ slide }: { slide: Slide }) {
  return (
    <div className="min-h-0 border-t border-[#dce9e2] bg-white/95 px-6 py-4 dark:border-[#355146] dark:bg-[#13251f] max-[640px]:px-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#194a3e] dark:text-[#dff6ea]">
          <BookOpen className="h-4 w-4" aria-hidden="true" /> Speaker notes — slide {slide.id}
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-[#e8f5ed] px-2.5 py-1 text-xs font-semibold text-[#277360] dark:bg-[#244337] dark:text-[#b5ebd4]">
          <Clock3 className="h-3 w-3" aria-hidden="true" /> Suggested: {formatClock(slide.durationSeconds)}
        </span>
      </div>
      {slide.presenterCue && (
        <p className="mb-3 border-l-2 border-[#24a37e] bg-[#f0f9f4] px-3 py-2 text-xs font-medium text-[#2b6b57] dark:bg-[#1b392d] dark:text-[#b0e2d0]">
          Presenter cue: {slide.presenterCue}
        </p>
      )}
      <div className="space-y-3 text-[13px] leading-[1.7] text-[#405f52] dark:text-[#bed1c5]">
        {slide.notes.split(/\n\s*\n/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}
      </div>
      {slide.sources?.length ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#e6eee8] pt-3 text-xs dark:border-[#31453c]">
          <span className="font-semibold text-[#537669] dark:text-[#b1d5c3]">Primary references:</span>
          {slide.sources.map((source) => (
            <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#0c8069] underline underline-offset-2 dark:text-[#9ce3ce]">
              {source.label} <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function PresentationPage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dark, setDark] = useState(false);
  const [isPresenting, setIsPresenting] = useState(false);
  const [notesVisible, setNotesVisible] = useState(true);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const shellRef = useRef<HTMLElement>(null);
  const activeSlide = slides[activeIndex];

  const elapsedPlanned = useMemo(
    () => slides.slice(0, activeIndex).reduce((total, slide) => total + slide.durationSeconds, 0),
    [activeIndex],
  );
  const goTo = useCallback((index: number) => setActiveIndex(Math.max(0, Math.min(slides.length - 1, index))), []);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (shellRef.current) {
        await shellRef.current.requestFullscreen();
        setRunning(true);
      }
    } catch (error) {
      console.warn("Fullscreen unavailable", error);
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => setIsPresenting(Boolean(document.fullscreenElement));
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(event.key)) {
        event.preventDefault();
        goTo(activeIndex + 1);
      } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) {
        event.preventDefault();
        goTo(activeIndex - 1);
      } else if (event.key === "Home") {
        goTo(0);
      } else if (event.key === "End") {
        goTo(slides.length - 1);
      } else if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        void toggleFullscreen();
      } else if (event.key.toLowerCase() === "n" && !document.fullscreenElement) {
        setNotesVisible((visible) => !visible);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, goTo, toggleFullscreen]);

  return (
    <main
      ref={shellRef}
      className={`${dark ? "dark bg-[#0d1c19] text-[#e8f6ee]" : "bg-[#edf3ee] text-[#193b32]"} flex h-dvh min-h-dvh w-full flex-col overflow-hidden font-sans`}
    >
      {!isPresenting && (
        <header className="flex h-[62px] shrink-0 items-center justify-between border-b border-[#d6e5dc] bg-[#fbfdfb] px-5 dark:border-[#315247] dark:bg-[#12251e]">
          <Link href="/" className="flex min-w-0 items-center gap-2.5 text-[#183e34] no-underline dark:text-[#e7f8ed]">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#0e7164] text-sm font-extrabold text-white">G.</span>
            <span className="truncate text-sm font-semibold">Explore Guraidhoo <span className="font-normal text-[#749187]">/ Community talk</span></span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] font-medium text-[#6b8c7a] md:inline">{formatClock(plannedSeconds)} planned</span>
            <button onClick={() => setDark((value) => !value)} className="grid h-9 w-9 place-items-center rounded-lg border border-[#d5e4da] bg-white dark:border-[#426052] dark:bg-[#21382e]" aria-label="Toggle theme">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={() => setNotesVisible((value) => !value)} className="rounded-lg border border-[#d5e4da] bg-white px-3 py-2 text-xs font-semibold dark:border-[#426052] dark:bg-[#21382e]">
              {notesVisible ? "Hide notes" : "Show notes"}
            </button>
            <button onClick={() => void toggleFullscreen()} className="flex items-center gap-1.5 rounded-lg bg-[#0f7968] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#0a6153]">
              <Expand className="h-4 w-4" /> Present
            </button>
          </div>
        </header>
      )}

      <div className="flex min-h-0 flex-1">
        {!isPresenting && (
          <aside className="hidden w-[240px] shrink-0 flex-col border-r border-[#d5e4da] bg-[#fafcf9] dark:border-[#315247] dark:bg-[#12251e] lg:flex">
            <div className="flex items-center justify-between px-4 pb-3 pt-5 text-[11px] font-bold uppercase tracking-[.12em] text-[#699183]">
              <span>Presentation flow</span><span>{slides.length} slides</span>
            </div>
            <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" aria-label="Slide navigation">
              {slides.map((slide, index) => (
                <button
                  type="button"
                  key={slide.id}
                  onClick={() => goTo(index)}
                  aria-current={activeIndex === index ? "step" : undefined}
                  className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${activeIndex === index ? "bg-[#dff1e6] text-[#145949] dark:bg-[#255140] dark:text-[#c2f1db]" : "text-[#47675b] hover:bg-[#edf4ec] dark:text-[#bad0c2] dark:hover:bg-[#1b392d]"}`}
                >
                  <span className="w-6 shrink-0 text-[10px] font-bold tabular-nums opacity-70">{slide.id}</span>
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold">{slide.section}</span>
                  <span className="shrink-0 text-[10px] tabular-nums opacity-60">{formatClock(slide.durationSeconds)}</span>
                </button>
              ))}
            </nav>
            <div className="border-t border-[#dbe8df] p-4 text-xs text-[#628073] dark:border-[#315247] dark:text-[#a8c4b5]">
              <p className="font-semibold">Total: {formatClock(plannedSeconds)}</p>
              <p className="mt-1 text-[11px]">Includes a 3:30 live demonstration. Allow extra time for Q&amp;A.</p>
            </div>
          </aside>
        )}

        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" aria-label="Presentation">
          {!isPresenting && (
            <div className="flex h-10 shrink-0 items-center justify-between px-4 text-[11px] text-[#688778] dark:text-[#b2cabd] sm:px-6">
              <span className="truncate"><b className="text-[#187d6c] dark:text-[#90e6c9]">{activeSlide.section}</b> · {activeSlide.title}</span>
              <span className="ml-3 shrink-0 tabular-nums">{slideNo(activeIndex)} / {slides.length}</span>
            </div>
          )}

          <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 py-3 sm:px-6">
            <div
              key={activeSlide.id}
              className="aspect-video w-full overflow-hidden rounded-lg bg-white shadow-[0_16px_60px_#173e302b] dark:shadow-[0_16px_60px_#0005]"
              style={{ maxWidth: isPresenting ? "min(96vw, calc(177.78dvh - 155px))" : notesVisible ? "min(100%, calc(177.78dvh - 850px))" : "min(100%, calc(177.78dvh - 415px))" }}
            >
              <SlideContent slide={activeSlide} />
            </div>
          </div>

          {!isPresenting && notesVisible && (
            <div className="h-[260px] shrink-0 overflow-y-auto sm:h-[280px]">
              <SpeakerNotes slide={activeSlide} />
            </div>
          )}

          <footer className="shrink-0 border-t border-[#d9e7df] bg-[#fbfdfb] px-4 pb-2 pt-2 dark:border-[#315247] dark:bg-[#14271f] sm:px-6">
            <div className="h-1 overflow-hidden rounded-full bg-[#dce9df] dark:bg-[#2f5142]">
              <div className="h-full bg-[#15977d] transition-[width] duration-200" style={{ width: `${((activeIndex + 1) / slides.length) * 100}%` }} />
            </div>
            <div className="mt-2 flex h-[36px] items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-[11px] text-[#658577] dark:text-[#aed0bc]">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="whitespace-nowrap">{formatClock(elapsed)} / {formatClock(plannedSeconds)}</span>
                <button className="grid h-7 w-7 place-items-center rounded-md border border-[#d7e5dc] dark:border-[#426250]" aria-label={running ? "Pause timer" : "Start timer"} onClick={() => setRunning((value) => !value)}>
                  {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button className="grid h-7 w-7 place-items-center rounded-md border border-[#d7e5dc] dark:border-[#426250]" aria-label="Reset timer" onClick={() => { setElapsed(0); setRunning(false); }}>
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                {!isPresenting && <span className="hidden whitespace-nowrap text-[10px] md:inline">Target at this slide: {formatClock(elapsedPlanned + activeSlide.durationSeconds)}</span>}
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <button onClick={() => goTo(activeIndex - 1)} disabled={activeIndex === 0} className="grid h-8 w-8 place-items-center rounded-md border border-[#d7e5dc] disabled:opacity-30 dark:border-[#426250]" aria-label="Previous slide"><ChevronLeft className="h-4 w-4" /></button>
                <span className="w-[54px] text-center tabular-nums">{slideNo(activeIndex)} / {slides.length}</span>
                <button onClick={() => goTo(activeIndex + 1)} disabled={activeIndex === slides.length - 1} className="grid h-8 w-8 place-items-center rounded-md border border-[#d7e5dc] disabled:opacity-30 dark:border-[#426250]" aria-label="Next slide"><ChevronRight className="h-4 w-4" /></button>
                {isPresenting && <button onClick={() => void toggleFullscreen()} className="ml-2 flex items-center gap-1 rounded-md border border-[#426250] px-2 py-1.5 text-[10px]"><Minimize className="h-3.5 w-3.5" /> Exit</button>}
              </div>
            </div>
          </footer>
        </section>
      </div>
    </main>
  );
}
