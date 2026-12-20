"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, ArrowRight, ArrowLeft, ChevronsLeftRight, Rotate3D, Pause, Play, Plus } from "lucide-react";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { PRESETS } from "@/lib/presets";
import { landmarks } from "./landmarks";
import s from "./Landing.module.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);
const titles = ["Gaming", "Travel", "Science", "Audio"];

function Plate({ atlas = false }: { atlas?: boolean }) {
  return <div className={s.plate} data-plate={atlas ? "atlas" : "hero"}>
    <div className={s.model} data-stage="" role="img" aria-label={atlas ? "Cortical atlas of the left hemisphere" : "Interactive 3D model of the human cerebral cortex"}>
      <Image src="/landing/cobalt.webp" alt="" width={1440} height={1152} loading={atlas ? "lazy" : "eager"} />
    </div>
    {!atlas && <div className={s.rotate} data-vanish="">
      <button data-rotate="-.6" aria-label="Rotate brain left"><ArrowLeft size={17}/></button>
      <span><Rotate3D size={17} strokeWidth={1.5}/> Drag to rotate</span>
      <button data-rotate=".6" aria-label="Rotate brain right"><ArrowRight size={17}/></button>
    </div>}
  </div>;
}

function Comparison() {
  const topImageRef = useRef<HTMLImageElement>(null);
  const handleTrackRef = useRef<HTMLDivElement>(null);
  const onSplitChange = (val: number, input: HTMLInputElement) => {
    if (topImageRef.current) {
      topImageRef.current.style.clipPath = `inset(0 ${100 - val}% 0 0)`;
    }
    if (handleTrackRef.current) {
      handleTrackRef.current.style.transform = `translate3d(${val}%, 0, 0)`;
    }
    input.setAttribute("aria-valuetext", `${val}% of design A visible`);
  };
  return <figure className={s.figure}>
    <div className={s.compare}>
      <Image width={1280} height={720} alt="Thumbnail B, 72 hours in the Alps" src="/presets/portrait/b.webp"/>
      <Image ref={topImageRef} width={1280} height={720} alt="Thumbnail A, a lone hiker at sunrise" src="/presets/portrait/a.webp"
        style={{ clipPath: "inset(0 52% 0 0)" }} />
      <div ref={handleTrackRef} className={s.handleTrack} style={{ transform: "translate3d(48%, 0, 0)" }}>
        <span><ChevronsLeftRight size={22}/></span>
      </div>
      <div className={s.shutters} aria-hidden="true">
        {Array.from({length:10}, (_,i)=><i key={i} data-shutter="" />)}
      </div>
      <input type="range" min={0} max={100} defaultValue={48}
        onChange={e => onSplitChange(+e.target.value, e.currentTarget)}
        aria-label="Reveal design A" aria-valuetext="48% of design A visible" />
    </div>
    <figcaption className={s.micro}><span>A &nbsp; One word</span><span>B &nbsp; Story headline</span></figcaption>
  </figure>;
}

export function Landing() {
  const container = useRef<HTMLDivElement>(null);
  const [selected,setSelected] = useState(0);
  const { reducedMotion, setOverride } = usePrefersReducedMotion();

  useGSAP(() => {
    if (reducedMotion) return;
    const root = container.current!;
    const journey = root.querySelector<HTMLElement>("[data-journey]")!;
    const panel = root.querySelector<HTMLElement>("[data-panel]")!;
    const plate = root.querySelector<HTMLElement>('[data-plate="hero"]')!;
    const travel = () => journey.offsetHeight - panel.offsetHeight;
    // The arriving comparison moves by the remaining scroll distance, keeping
    // its triangular aperture centred on the particle symbol until it opens.
    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: journey, start: "top top", end: () => "+=" + travel(),
        scrub: true, invalidateOnRefresh: true,
      }
    });
    timeline
      .to("[data-copy]", { clipPath: "inset(0 100% 0 0)", xPercent: -12, duration: .23 }, 0)
      .to("[data-vanish]", { autoAlpha: 0, duration: .13 }, 0)
      .to(plate, {
        x: () => panel.clientWidth / 2 - plate.offsetLeft - plate.offsetWidth / 2,
        y: () => panel.clientHeight / 2 - plate.offsetTop - plate.offsetHeight / 2,
        duration: .35, ease: "power2.inOut",
      }, 0)
      .to("[data-panel-bg]", { opacity: 1, duration: .25 }, .18)
      .fromTo("[data-index]", { autoAlpha:0 }, { autoAlpha:1, duration:.11 },.27)
      .to("[data-index]", { autoAlpha:0, duration:.1 },.63)
      .to("[data-line]", { scaleX: 1, duration: .48 }, .23)
      .fromTo("[data-curtain]", {
        y: () => -.40*travel(),
        clipPath: "polygon(50% 50%, 50% 50%, 50% 50%)",
      }, {
        y: 0, clipPath:"polygon(-72% -110%, 202% 50%, -72% 210%)",
        duration:.40,
      }, .60)
      .fromTo("[data-shutter]", { scaleY:1 }, { scaleY:0, stagger:.012, duration:.13 },.75)
      .fromTo("[data-copy-next]", { clipPath:"inset(0 100% 0 0)" }, { clipPath:"inset(0 0% 0 0)", duration:.17 }, .83);

    gsap.from("[data-folio]", {
      rotationY:-84, transformOrigin:"left center", stagger:.11, ease:"power2.inOut",
      scrollTrigger: { trigger:"#examples", start:"top 95%",end:"clamp(center 60%)",scrub:true },
    });
    // Transforming a section can put focused controls behind its clip path.
    const focus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return;
      if (journey.contains(target) && timeline.progress() > 0) {
        window.scrollTo({ top:0, behavior:"instant" });
      } else if (target.closest("#compare") && timeline.progress() < 1) {
        window.scrollTo({ top:travel(), behavior:"instant" });
        target.scrollIntoView({ block:"nearest", behavior:"instant" });
      }
    };
    root.addEventListener("focusin",focus);
    return () => root.removeEventListener("focusin",focus);
  }, { scope:container, dependencies:[reducedMotion], revertOnUpdate:true });

  useEffect(() => {
    const controller = new AbortController();
    const host = container.current!;
    import("./scene").then(({ mountScene })=> {
      if (!controller.signal.aborted) return mountScene(host,reducedMotion,controller.signal);
    }).catch(() => { if(!controller.signal.aborted) host.dataset.rendering="static"; });
    return ()=>controller.abort();
  },[reducedMotion]);

  return <div ref={container} className={s.page} data-reduced-motion={reducedMotion} id="overview">
    <main>
      <section className={s.hero} data-journey="" aria-labelledby="intro-heading">
        <div className={s.panel} data-panel="">
          <div className={s.panelBg} data-panel-bg="" aria-hidden="true" />
          <header className={s.header} data-vanish="">
            <a className={s.brand} href="#overview"><Image width={40} height={40} alt="" src="/landing/mark.svg"/>CortexLab</a>
            <nav aria-label="Chapters" className={s.nav}>
              <a href="#compare">How it works</a>
              <a href="#atlas">Brain atlas</a>
              <a href="#examples">Examples</a>
            </nav>
            <button className={s.motion} onClick={()=>setOverride(!reducedMotion)} aria-pressed={!reducedMotion}>
              {reducedMotion ? <Play size={12} fill="currentColor"/> : <Pause size={12} fill="currentColor"/>}
              Motion {reducedMotion ? "off" : "on"}
            </button>
          </header>
          <div className={s.body}>
            <div className={s.copy} data-copy="">
              <div className={s.micro}><span className={s.wave} aria-hidden="true">
                {[5,12,20,9,16,24,14,8,3].map(h=><i key={h} style={{height:h}}/>)}
              </span>YouTube thumbnail studio</div>
              <h1 id="intro-heading">Which one<br/><em>gets the click<span>?</span></em></h1>
              <p>Compare two thumbnails at feed size. See what stands out before you publish.</p>
              <a href="/studio" className={s.cta}>Open studio <ArrowUpRight size={20}/></a>
            </div>
            <Plate/>
          </div>
          <div className={s.bottom} data-vanish="">
            <a href="#compare"><ArrowDown size={17}/> Scroll to explore</a>
            <div className={s.ruler} aria-hidden="true"/>
            <span className={s.micro}><b>Fig. 01</b> Cerebral cortex</span>
          </div>
          <div className={s.index} data-index="" aria-hidden="true">
            <span>20,484 vertices</span><span data-line="" /><span>16 : 9</span>
          </div>
        </div>
      </section>
      <section id="compare" className={s.experiment} aria-labelledby="compare-heading">
        <div className={s.curtain} data-curtain="">
          <div className={s.chapter}>
            <div data-copy-next="" className={s.details}>
              <div className={s.micro}>02 / Comparison</div>
              <h2 id="compare-heading">One climb.<br/><em>Two stories.</em></h2>
              <p>Drag the divider. Does the single word “Alone” tell a stronger story than the promise of 72 hours in the Alps?</p>
              <a className={s.inline} href="/studio?preset=portrait">Compare in studio <ArrowUpRight size={18}/></a>
            </div>
            <Comparison/>
          </div>
        </div>
      </section>
      <section id="atlas" className={s.chapter} aria-labelledby="atlas-heading">
        <Plate atlas/>
        <div className={s.details}>
          <div className={s.micro}>03 / Brain atlas</div>
          <h2 id="atlas-heading">Inside the<br/><em>cortex.</em></h2>
          <p>Explore four landmarks on the 3D brain. The studio’s cortical map is a simulation. It never decides which thumbnail wins.</p>
          <div className={s.lobes}>
            {landmarks.map(({ name },i)=><button key={name} data-lobe="" aria-pressed={selected===i} onClick={()=>setSelected(i)}>{name}</button>)}
          </div>
          <div aria-live="polite" className={s.info}>
            <strong>{landmarks[selected].label}</strong>
            <p>{landmarks[selected].description}</p>
          </div>
        </div>
      </section>
      <section id="examples" className={s.examples} aria-labelledby="examples-heading">
        <div className={s.micro}>04 / Examples</div>
        <div className={s.choose}>
          <h2 id="examples-heading">Pick a <em>pair.</em></h2>
          <a href="/studio?upload=1" className={s.cta}>Upload your own <Plus size={20}/></a>
        </div>
        <div className={s.folios}>
          {PRESETS.map((preset,i)=><a data-folio="" key={preset.id} href={"/studio?preset="+preset.id}>
            <div>
              <Image src={preset.assets.design_a.replace(".png",".webp")} width={1280} height={720} alt=""/>
              <Image src={preset.assets.design_b.replace(".png",".webp")} width={1280} height={720} alt=""/>
            </div>
            <span>{titles[i]}<ArrowUpRight size={20}/></span>
          </a>)}
        </div>
        <p>Try four thumbnail pairs or upload your own. Test your final choice with your audience.</p>
      </section>
    </main>
    <footer className={s.footer}>
      <span>CortexLab</span>
      <a href="/notices/THIRD_PARTY_NOTICES.md">Credits &amp; licences</a>
      <a href="#overview">Back to top <ArrowUp size={16}/></a>
    </footer>
  </div>;
}

