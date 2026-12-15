// "use client";

// import {
//   ArrowUpRight,
//   Building2,
//   Check,
//   ClipboardCheck,
//   ChevronLeft,
//   ChevronRight,
//   Command,
//   Expand,
//   FileText,
//   LayoutDashboard,
//   LockKeyhole,
//   MapPin,
//   MessageCircle,
//   Minimize,
//   Moon,
//   SlidersHorizontal,
//   Sun,
//   X,
// } from "lucide-react";
// import Link from "next/link";
// import { useEffect, useRef, useState } from "react";
// import slideData from "./slides.json";

// type Slide = {
//   id: string;
//   section: string;
//   layout: "cover" | "app";
//   eyebrow: string;
//   title: string;
//   description: string;
//   appPath: string;
//   tag?: string;
//   frameCaption?: string;
//   route?: string;
//   stages?: { title: string; text: string }[];
//   actions?: { label: string; href: string; primary?: boolean }[];
// };

// const slides = slideData as Slide[];

// const eyebrowClass = "flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.11em] text-[#0d7165] dark:text-[#80d8bf] max-[640px]:text-[6px]";
// const eyebrowRuleClass = "h-px w-4 bg-[#0d7165] dark:bg-[#80d8bf] max-[640px]:w-[10px]";
// const slideNumberClass = "absolute bottom-[3%] right-[3%] text-[9px] font-bold tabular-nums text-[#557069] dark:text-[#b7c9c1] max-[640px]:bottom-[2%] max-[640px]:right-[2%] max-[640px]:text-[7px]";
// const actionBaseClass = "inline-flex min-h-8 items-center gap-2 rounded border px-2.5 text-[9px] font-semibold no-underline transition-colors max-[640px]:min-h-[22px] max-[640px]:gap-1 max-[640px]:px-[5px] max-[640px]:text-[5px]";

// const slideIcons = [
//   <ArrowUpRight key="cover" />,
//   <MessageCircle key="chat" />,
//   <LayoutDashboard key="admin" />,
//   <Building2 key="listings" />,
//   <SlidersHorizontal key="metadata" />,
//   <LockKeyhole key="public-access" />,
//   <FileText key="public-editor" />,
//   <ClipboardCheck key="review" />,
//   <Check key="published" />,
// ];

// function SlideContent({ slide }: { slide: Slide }) {
//   if (slide.layout === "cover") {
//     return (
//       <div className="relative grid h-full w-full grid-cols-[1.08fr_.92fr] overflow-hidden bg-[#f6f7f0] dark:bg-[#162321] max-[640px]:grid-cols-[1.08fr_.92fr]">
//         <div className="z-[1] flex flex-col items-start justify-center px-[10%] py-[6%] max-[640px]:px-[5%] max-[640px]:py-[4%]">
//           <div className={eyebrowClass}><span className={eyebrowRuleClass} />{slide.eyebrow}</div>
//           <h1 className="mb-3 mt-4 max-w-[520px] text-[clamp(29px,4.25vw,64px)] font-semibold leading-[1.04] text-[#142c2b] dark:text-[#e5f0ec] max-[640px]:my-[9px] max-[640px]:text-[clamp(15px,4.7vw,20px)]">{slide.title}</h1>
//           <p className="m-0 max-w-[400px] text-[clamp(10px,1.05vw,15px)] leading-[1.65] text-[#60736c] dark:text-[#a4b7af] max-[640px]:text-[clamp(7px,2.2vw,10px)]">{slide.description}</p>
//           <div className="mt-6 flex items-center gap-[7px] text-[clamp(8px,.75vw,11px)] font-semibold text-[#314c45] dark:text-[#c1d9cf] max-[640px]:mt-2 max-[640px]:gap-[3px] max-[640px]:text-[6px]"><MapPin aria-hidden="true" className="h-[13px] w-[13px] text-[#0d7165] dark:text-[#80d8bf] max-[640px]:h-[9px] max-[640px]:w-[9px]" />{slide.tag}</div>
//           <div className="mt-[30px] text-[8px] font-semibold tracking-[0.12em] text-[#99a59d] dark:text-[#849a91] max-[640px]:mt-[10px] max-[640px]:text-[6px]">PROJECT BRIEF <b className="px-[5px] text-[#ff765e]">·</b> 2026</div>
//         </div>
//         <div className="relative isolate flex min-w-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#0c202a] to-[#174c51]">
//           <div className="absolute left-[7%] top-[3%] z-[2] flex items-center gap-[7px] text-[clamp(6px,.62vw,9px)] font-bold tracking-[0.1em] text-[#f4fffb] max-[640px]:left-[5%] max-[640px]:top-[4%] max-[640px]:text-[5px]"><span className="h-[7px] w-[7px] rounded-full bg-[#e4fa71]" />LIVE PRODUCT SCREEN</div>
//           <div className="relative z-[1] h-[82%] w-[min(74%,310px)] overflow-hidden rounded-lg border-[5px] border-[#0b1922] bg-[#030817] shadow-[0_16px_38px_#03101666] max-[640px]:w-[min(76%,210px)] max-[640px]:border-[3px]">
//             <iframe
//               src={slide.appPath}
//               title="Explore Guraidhoo visitor chat"
//               loading="eager"
//               className="block h-full w-full border-0 bg-white"
//             />
//           </div>
//           <div className="absolute inset-x-0 bottom-[3%] z-[1] text-center text-[clamp(7px,.68vw,10px)] tracking-[0.02em] text-[#c1d9d3] max-[640px]:bottom-[2%] max-[640px]:text-[5px]">Visitor chat · announcements · local discovery</div>
//         </div>
//         <span className={slideNumberClass}>{slide.id} <i className="font-normal not-italic text-[#9daaa4] dark:text-[#668078]">/ {String(slides.length).padStart(2, "0")}</i></span>
//       </div>
//     );
//   }

//   if (slide.layout === "app") {
//     return (
//       <div className="relative grid h-full w-full grid-cols-[minmax(0,.78fr)_minmax(0,1.22fr)] grid-rows-[minmax(0,1fr)] items-stretch gap-[4.5%] overflow-hidden bg-[#f2f5f0] px-[6%] py-[5.5%] dark:bg-[#152321] max-[850px]:gap-[3%] max-[850px]:p-[5%] max-[640px]:grid-cols-[minmax(0,.78fr)_minmax(0,1.22fr)] max-[640px]:gap-[3%] max-[640px]:p-[4%]">
//         <div className="flex min-w-0 flex-col justify-center">
//           <div className={eyebrowClass}><span className={eyebrowRuleClass} />{slide.eyebrow}</div>
//           <h2 className="my-3 mt-[17px] text-[clamp(24px,2.8vw,40px)] font-semibold leading-[1.07] text-[#172f2c] dark:text-[#e5f0ec] max-[850px]:text-[clamp(21px,3vw,30px)] max-[640px]:my-[5px] max-[640px]:mt-[7px] max-[640px]:text-[clamp(12px,3.8vw,18px)]">{slide.title}</h2>
//           <p className="m-0 max-w-[390px] text-[clamp(9px,.88vw,13px)] leading-[1.6] text-[#687a73] dark:text-[#a4b7af] max-[640px]:text-[clamp(6px,1.65vw,8px)] max-[640px]:leading-[1.35]">{slide.description}</p>
//           {slide.route && <div className="mt-3 self-start rounded border border-[#cbd9d1] px-2 py-[5px] font-mono text-[clamp(7px,.62vw,9px)] text-[#527168] dark:border-[#3c5950] dark:bg-[#1a302b] dark:text-[#a8c9bc] max-[640px]:mt-[5px] max-[640px]:px-[5px] max-[640px]:py-[3px] max-[640px]:text-[5px]">{slide.route}</div>}
//           {slide.stages && (
//             <ol className="mt-3 grid list-none gap-1.5 p-0 max-[640px]:mt-[5px] max-[640px]:flex max-[640px]:flex-wrap max-[640px]:gap-x-[6px] max-[640px]:gap-y-[2px]">
//               {slide.stages.map((stage, index) => (
//                 <li className="grid grid-cols-[24px_1fr] gap-2 border-t border-[#dce5df] pt-2 dark:border-[#30453f] max-[640px]:flex max-[640px]:items-baseline max-[640px]:gap-[3px] max-[640px]:border-0 max-[640px]:pt-[2px]" key={stage.title}>
//                   <span className="pt-px text-[8px] font-bold text-[#0d7165] dark:text-[#7bdac0] max-[640px]:text-[5px]">{String(index + 1).padStart(2, "0")}</span>
//                   <div><b className="text-[clamp(9px,.78vw,11px)] font-bold text-[#263f38] dark:text-[#dce9e3] max-[640px]:whitespace-nowrap max-[640px]:text-[6px]">{stage.title}</b><p className="mb-0 mt-[3px] text-[clamp(7px,.68vw,10px)] leading-[1.45] text-[#75847d] dark:text-[#9aada5] max-[640px]:hidden">{stage.text}</p></div>
//                 </li>
//               ))}
//             </ol>
//           )}
//           {slide.actions && (
//             <div className="mt-[18px] flex flex-wrap gap-[7px] max-[640px]:mt-[7px] max-[640px]:gap-1">
//               {slide.actions.map((action) => {
//                 const className = action.primary
//                   ? `${actionBaseClass} border-[#0d7165] bg-[#0d7165] text-white dark:border-[#74d6bd] dark:bg-[#74d6bd] dark:text-[#15312a]`
//                   : `${actionBaseClass} border-[#aebfb5] text-[#40594e] hover:bg-[#e8f1eb] dark:border-[#3a514b] dark:text-[#d7e6df] dark:hover:bg-[#243a35]`;
//                 const content = <>{action.label}<ArrowUpRight aria-hidden="true" /></>;

//                 return action.href.startsWith("http") ? (
//                   <a className={className} href={action.href} key={action.label} target="_blank" rel="noreferrer">{content}</a>
//                 ) : (
//                   <Link className={className} href={action.href} key={action.label}>{content}</Link>
//                 );
//               })}
//             </div>
//           )}
//         </div>
//         <figure className="m-0 flex min-h-0 min-w-0 flex-col justify-center">
//           <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded border border-[#344d4a] bg-[#12282d] shadow-[0_14px_35px_#19382c1a] dark:border-[#344c45] dark:bg-[#0e1716]">
//             <iframe
//               src={slide.appPath}
//               title={`${slide.section} live application view`}
//               loading="lazy"
//               className="block h-full w-full border-0 bg-white"
//             />
//           </div>
//           <figcaption className="flex min-h-5 items-center gap-[9px] pt-[5px] text-[clamp(6px,.62vw,9px)] text-[#74857d] dark:text-[#9aada5] max-[640px]:min-h-[13px] max-[640px]:gap-1 max-[640px]:pt-[3px] max-[640px]:text-[5px]"><span className="whitespace-nowrap text-[7px] font-bold tracking-[0.08em] text-[#0c7568] dark:text-[#83d8c0] max-[640px]:text-[5px]">LIVE / {slide.id}</span>{slide.frameCaption}</figcaption>
//         </figure>
//         <span className={slideNumberClass}>{slide.id} <i className="font-normal not-italic text-[#9daaa4] dark:text-[#668078]">/ {String(slides.length).padStart(2, "0")}</i></span>
//       </div>
//     );
//   }

//   return null;
// }

// export default function PresentationPage() {
//   const [activeIndex, setActiveIndex] = useState(0);
//   const [isPresenting, setIsPresenting] = useState(false);
//   const [isDark, setIsDark] = useState(false);
//   const shellRef = useRef<HTMLElement>(null);
//   const activeSlide = slides[activeIndex];

//   const goTo = (index: number) => {
//     setActiveIndex(Math.max(0, Math.min(slides.length - 1, index)));
//   };

//   useEffect(() => {
//     const handleKeyDown = (event: KeyboardEvent) => {
//       if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(event.key)) {
//         event.preventDefault();
//         goTo(activeIndex + 1);
//       } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) {
//         event.preventDefault();
//         goTo(activeIndex - 1);
//       } else if (event.key === "Home") {
//         goTo(0);
//       } else if (event.key === "End") {
//         goTo(slides.length - 1);
//       } else if (event.key.toLowerCase() === "f") {
//         void togglePresentMode();
//       }
//     };

//     const handleFullscreenChange = () => setIsPresenting(Boolean(document.fullscreenElement));
//     window.addEventListener("keydown", handleKeyDown);
//     document.addEventListener("fullscreenchange", handleFullscreenChange);
//     return () => {
//       window.removeEventListener("keydown", handleKeyDown);
//       document.removeEventListener("fullscreenchange", handleFullscreenChange);
//     };
//   }, [activeIndex]);

//   async function togglePresentMode() {
//     if (document.fullscreenElement) {
//       await document.exitFullscreen();
//       setIsPresenting(false);
//     } else {
//       const shell = shellRef.current;
//       if (shell) {
//         await shell.requestFullscreen();
//         setIsPresenting(true);
//       }
//     }
//   }

//   return (
//     <main className={`relative flex h-dvh min-h-dvh w-full flex-col overflow-hidden font-sans ${isDark ? "dark bg-[#101718] text-[#e5f0ec]" : "bg-[#f2f5f3] text-[#122a29]"} ${isPresenting ? "fixed inset-0 z-50" : ""}`} ref={shellRef}>
//       <header className={`${isPresenting ? "hidden" : "flex"} relative z-[3] h-[68px] shrink-0 items-center justify-between border-b border-[#dce5e1] bg-[#fbfcfb] px-7 dark:border-[#2b403c] dark:bg-[#111d1d] max-[640px]:h-[58px] max-[640px]:px-[15px]`}>
//         <Link href="/" className="flex items-center gap-[10px] text-[#122a29] no-underline dark:text-[#e5f0ec]" aria-label="Explore Guraidhoo home">
//           <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-[#122a29] text-[15px] font-bold text-[#fbfffd] dark:bg-[#e5f0ec] dark:text-[#122a29]">G<span className="text-[#a7f2d5]">.</span></span>
//           <span className="text-[13px] font-normal max-[640px]:text-xs">Explore <b className="font-bold">Guraidhoo</b></span>
//         </Link>
//         <div className="flex items-center gap-[9px] text-[9px] font-bold tracking-[0.11em] text-[#798783] dark:text-[#91a59d] max-[640px]:hidden"><span className="h-[7px] w-[7px] rounded-full bg-[#44cda3] shadow-[0_0_0_3px_#44cda31a]" />PROJECT SHOWCASE <span className="text-[#c4cfca]">/</span> 2026</div>
//         <div className="flex items-center gap-[10px] sm:gap-[18px]">
//           <span className="text-[9px] font-bold tracking-[0.12em] text-[#9aa6a1] dark:text-[#91a59d] max-[640px]:hidden">PRESENTATION</span>
//           <button
//             type="button"
//             className="inline-flex min-h-9 items-center gap-[7px] rounded-md border border-[#d5dfda] bg-white px-[10px] text-[10px] font-semibold text-[#415b53] transition-colors hover:border-[#9cbdb2] hover:bg-[#f1f8f5] dark:border-[#3a514b] dark:bg-[#1a2927] dark:text-[#d7e6df] dark:hover:border-[#5c8274] dark:hover:bg-[#243a35]"
//             onClick={() => setIsDark((current) => !current)}
//             aria-pressed={isDark}
//             aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
//             title={`Switch to ${isDark ? "light" : "dark"} theme`}
//           >
//             {isDark ? <Sun aria-hidden="true" className="h-[14px] w-[14px]" /> : <Moon aria-hidden="true" className="h-[14px] w-[14px]" />}
//             <span>{isDark ? "Dark" : "Light"}</span>
//           </button>
//           <button type="button" className="inline-flex min-h-9 items-center gap-2 rounded-md border border-[#d5dfda] bg-white px-[13px] text-[11px] font-semibold transition-colors hover:border-[#9cbdb2] hover:bg-[#f1f8f5] dark:border-[#3a514b] dark:bg-[#1a2927] dark:hover:border-[#5c8274] dark:hover:bg-[#243a35] max-[640px]:px-[10px] max-[640px]:py-2" onClick={() => void togglePresentMode()}>
//             {isPresenting ? <Minimize aria-hidden="true" className="h-[15px] w-[15px]" /> : <Expand aria-hidden="true" className="h-[15px] w-[15px]" />}
//             <span>{isPresenting ? "Exit" : "Present"}</span>
//           </button>
//         </div>
//       </header>

//       <div className="flex min-h-0 flex-1 max-[640px]:min-h-[calc(100dvh-58px)] max-[640px]:flex-col">
//         <aside className={`${isPresenting ? "hidden" : "flex"} w-[244px] shrink-0 flex-col border-r border-[#dce5e1] bg-[#fbfcfb] dark:border-[#2b403c] dark:bg-[#111d1d] max-[850px]:w-[205px] max-[640px]:w-full max-[640px]:border-b max-[640px]:border-r-0`} aria-label="Slide navigation">
//           <div className="flex justify-between px-5 pb-[13px] pt-[22px] text-[9px] font-bold tracking-[0.13em] text-[#87948f] dark:text-[#91a59d] max-[640px]:px-[14px] max-[640px]:pb-[5px] max-[640px]:pt-[10px]"><span>SLIDES</span><span className="text-[#b0bbb6]">{String(slides.length).padStart(2, "0")}</span></div>
//           <nav className="flex-1 overflow-auto px-[10px] pb-3 max-[640px]:flex max-[640px]:gap-[3px] max-[640px]:overflow-x-auto max-[640px]:overflow-y-hidden max-[640px]:px-[9px] max-[640px]:pb-[9px]">
//             {slides.map((slide, index) => (
//               <button
//                 type="button"
//                 key={slide.id}
//                 className={`flex w-full items-center gap-3 rounded-[7px] border p-[9px] text-left transition-colors hover:bg-[#f3f7f5] dark:hover:bg-[#1a2a28] ${activeIndex === index ? "border-[#d7e5df] bg-[#edf5f1] dark:border-[#34574e] dark:bg-[#1b302c]" : "border-transparent bg-transparent"} max-[640px]:w-[112px] max-[640px]:shrink-0 max-[640px]:flex-col max-[640px]:items-stretch max-[640px]:gap-1 max-[640px]:p-[5px]`}
//                 onClick={() => goTo(index)}
//                 aria-current={activeIndex === index ? "step" : undefined}
//                 aria-label={`Go to slide ${index + 1}: ${slide.section}`}
//               >
//                 <span className="block w-[84px] shrink-0 aspect-[16/10] rounded border border-[#e4eae7] bg-white p-1 dark:border-[#354b46] dark:bg-[#152322] max-[640px]:w-full">
//                   <span className={`relative flex h-full w-full items-center overflow-hidden p-[7px] ${slide.layout === "cover" ? "bg-[#daeee7] dark:bg-[#203330]" : "bg-[#e2eee8] dark:bg-[#203330]"}`}>
//                     <i className="mr-[5px] grid h-4 w-4 place-items-center rounded bg-[#0d7165] text-white">{slideIcons[index]}</i><b className="overflow-hidden text-ellipsis whitespace-nowrap text-[7px] font-semibold text-[#405652] dark:text-[#d4e5dd]">{slide.section}</b><small className="absolute right-[5px] top-1 text-[6px] text-[#7d8b86] dark:text-[#9db1a8]">{String(index + 1).padStart(2, "0")}</small>
//                   </span>
//                 </span>
//                 <span className="grid min-w-0 gap-1 max-[640px]:flex max-[640px]:items-baseline max-[640px]:justify-between max-[640px]:px-[2px]"><b className="overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-semibold text-[#122a29] dark:text-[#dce9e3] max-[640px]:max-w-[72px] max-[640px]:text-[9px]">{slide.section}</b><small className="text-[9px] text-[#96a19c] max-[640px]:text-[7px]">{String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</small></span>
//               </button>
//             ))}
//           </nav>
//           <div className="flex items-center gap-[9px] border-t border-[#dce5e1] px-[14px] py-[15px] dark:border-[#2b403c] max-[640px]:hidden"><span className="grid h-[29px] w-[29px] place-items-center rounded-full bg-[#d9eee5] text-[9px] font-extrabold text-[#0d7165]">EG</span><span className="grid flex-1 gap-[2px]"><b className="text-[10px] font-semibold">Explore Guraidhoo</b><small className="text-[9px] text-[#8d9994]">Project deck</small></span><button aria-label="Close presentation" type="button" className="grid h-7 w-7 place-items-center rounded hover:bg-[#eef4f1] dark:hover:bg-[#1a2a28]" onClick={() => window.location.assign("/")}><X aria-hidden="true" className="h-[15px] w-[15px]" /></button></div>
//         </aside>

//         <section className="flex min-w-0 flex-1 flex-col px-[clamp(20px,4vw,58px)] max-[850px]:px-5 max-[640px]:min-h-0 max-[640px]:px-[11px]" aria-label="Presentation canvas">
//           <div className={`${isPresenting ? "hidden" : "flex"} h-[62px] shrink-0 items-center justify-between max-[640px]:h-[43px]`}><div className="grid gap-[3px]"><span className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#0d7165] dark:text-[#87ddc4] max-[640px]:text-[8px]">{activeSlide.section}</span><span className="max-w-[min(60vw,600px)] overflow-hidden text-ellipsis whitespace-nowrap text-[11px] text-[#687772] dark:text-[#91a59d] max-[850px]:max-w-[48vw] max-[640px]:max-w-[63vw] max-[640px]:text-[9px]">{activeSlide.layout === "cover" ? "Project overview" : activeSlide.title}</span></div><span className="text-[10px] tabular-nums text-[#7f8e88] dark:text-[#91a59d] max-[640px]:text-[9px]">{String(activeIndex + 1).padStart(2, "0")} <i className="px-[5px] not-italic text-[#b9c3be]">/</i> {String(slides.length).padStart(2, "0")}</span></div>
//           <div className={`${isPresenting ? "p-[2vh_4vw_0] max-[640px]:px-[2vw]" : ""} grid min-h-0 flex-1 place-items-center max-[640px]:items-start max-[640px]:pt-[5px]`}>
//             <div className={`aspect-video overflow-hidden rounded-xl bg-white shadow-[0_12px_45px_#29453b12,0_2px_6px_#29453b0b] ${isPresenting ? "w-[min(100%,max(320px,calc((100dvh_-_110px)_*_1.7778)))]" : "w-[min(100%,max(320px,calc((100dvh_-_211px)_*_1.7778)))] max-[850px]:w-[min(100%,calc((100dvh_-_190px)_*_1.7778))] max-[640px]:w-full"}`} key={activeSlide.id}>
//               <SlideContent slide={activeSlide} />
//             </div>
//           </div>
//           <footer className={`${isPresenting ? "flex-[0_0_50px]" : "flex-[0_0_72px]"}`}>
//             <div className={`${isPresenting ? "mt-[6px]" : "mt-[14px]"} h-[2px] bg-[#dce5e0] dark:bg-[#2c413c]`} aria-hidden="true"><span className="block h-full bg-[#0d7165] transition-[width] duration-300 dark:bg-[#7bdac0]" style={{ width: `${((activeIndex + 1) / slides.length) * 100}%` }} /></div>
//             <div className={`${isPresenting ? "h-[42px]" : "h-14"} grid grid-cols-3 items-center max-[640px]:h-[43px] max-[640px]:grid-cols-2`}>
//               <div className={`${isPresenting ? "hidden" : "flex"} items-center gap-[7px] text-[10px] text-[#8b9792] dark:text-[#91a59d] max-[640px]:hidden`}><Command aria-hidden="true" className="h-[13px] w-[13px]" /><span>Use arrow keys to navigate</span></div>
//               <div className="flex items-center justify-center gap-[11px] text-[10px] tabular-nums max-[640px]:col-start-2 max-[640px]:justify-end">
//                 <button type="button" className="grid h-[30px] w-[30px] place-items-center rounded border border-[#dbe3df] bg-white transition-colors hover:border-[#b4cbc1] hover:bg-[#eaf3ef] disabled:cursor-default disabled:text-[#c1cbc6] dark:border-[#3a514b] dark:bg-[#1a2927] dark:hover:border-[#5c8274] dark:hover:bg-[#243a35] dark:disabled:text-[#667871]" onClick={() => goTo(activeIndex - 1)} disabled={activeIndex === 0} aria-label="Previous slide"><ChevronLeft aria-hidden="true" className="h-[15px] w-[15px]" /></button>
//                 <span className="min-w-[42px] text-center">{String(activeIndex + 1).padStart(2, "0")} <i className="px-[5px] not-italic text-[#b9c3be]">/</i> {String(slides.length).padStart(2, "0")}</span>
//                 <button type="button" className="grid h-[30px] w-[30px] place-items-center rounded border border-[#dbe3df] bg-white transition-colors hover:border-[#b4cbc1] hover:bg-[#eaf3ef] disabled:cursor-default disabled:text-[#c1cbc6] dark:border-[#3a514b] dark:bg-[#1a2927] dark:hover:border-[#5c8274] dark:hover:bg-[#243a35] dark:disabled:text-[#667871]" onClick={() => goTo(activeIndex + 1)} disabled={activeIndex === slides.length - 1} aria-label="Next slide"><ChevronRight aria-hidden="true" className="h-[15px] w-[15px]" /></button>
//               </div>
//               <div className={`${isPresenting ? "flex" : "flex max-[640px]:hidden"} justify-end`}><button type="button" aria-label={isPresenting ? "Exit presentation" : "Start presentation"} className="inline-flex min-h-[30px] items-center gap-2 rounded-md border border-[#d5dfda] bg-white px-[10px] text-[10px] font-semibold text-[#6f7d77] transition-colors hover:border-[#9cbdb2] hover:bg-[#f1f8f5] dark:border-[#3a514b] dark:bg-[#1a2927] dark:text-[#d7e6df] dark:hover:border-[#5c8274] dark:hover:bg-[#243a35]" onClick={() => void togglePresentMode()}>{isPresenting ? <Minimize aria-hidden="true" className="h-[15px] w-[15px]" /> : <Expand aria-hidden="true" className="h-[15px] w-[15px]" />}<span>{isPresenting ? "Exit" : "Present"}</span></button></div>
//             </div>
//           </footer>
//         </section>
//       </div>
//     </main>
//   );
// }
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
