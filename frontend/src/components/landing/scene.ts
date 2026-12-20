import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { fetchBrainMesh } from "@/components/brain/brainMesh";
import { createEngraving } from "./engraving";
import { landmarks } from "./landmarks";

export async function mountScene(page: HTMLElement, reduced: boolean, signal: AbortSignal) {
  const mesh = await fetchBrainMesh(undefined, signal);
  if (signal.aborted) return;
  const canvas = document.createElement("canvas");
  const renderer = createEngraving(canvas, mesh);
  if (!renderer) return;
  const [hero, atlas] = page.querySelectorAll<HTMLElement>("[data-stage]");
  const pose = { yaw: 1.64, tilt: .2, scatter: 0, spin: 0, assemble:0 };
  let selected = 0;
  let active = hero;
  let frame = 0;
  const draw = () => {
    frame = 0;
    if (active === atlas) {
      renderer.draw(atlasPose.yaw, atlasPose.tilt, atlasPose.scatter, selected);
    } else {
      renderer.draw(pose.yaw + pose.spin,pose.tilt,pose.scatter,-1,pose.assemble);
    }
  };
  const request = () => { frame ||= requestAnimationFrame(draw); };
  const resize = () => { renderer.resize(); request(); };
  const atlasPose = { yaw: landmarks[0].yaw, tilt: landmarks[0].tilt, scatter: 0 };
  const show = (stage: HTMLElement) => {
    active = stage;
    stage.append(canvas);
    resize();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(hero);
  observer.observe(atlas);
  const listening = { signal };
  const canvasRestored = () => {
    page.dataset.rendering = "webgl";
    canvas.hidden = false;
    request();
  };
  canvas.addEventListener("webglcontextlost", () => {
    page.dataset.rendering = "static";
    canvas.hidden = true;
  }, listening);
  canvas.addEventListener("webglcontextrestored", canvasRestored, listening);
  canvasRestored();

  // Move one renderer between plates while the comparison occupies the viewport.
  const swap = ScrollTrigger.create({
    trigger: atlas,
    start: "top bottom",
    onEnter: () => show(atlas),
    onLeaveBack: () => show(hero),
  });
  show(swap.progress > 0 ? atlas : hero);

  const motion = gsap.context(() => {
    if (reduced) return;
    const journey = page.querySelector<HTMLElement>("[data-journey]")!;
    const panel = page.querySelector<HTMLElement>("[data-panel]")!;
    ScrollTrigger.create({
      trigger: journey, start:"top top", end:()=> "+=" + (journey.offsetHeight - panel.offsetHeight),
      onUpdate: ({progress}) => {
        pose.spin = progress * 3.7;
        pose.scatter = gsap.utils.clamp(0, 1, (progress - .10) / .24);
        pose.assemble = gsap.utils.clamp(0, 1, (progress - .23) / .31);
        request();
      }
    });
    gsap.from(atlasPose,{
      scatter: .93, ease: "none", onUpdate: request,
      scrollTrigger: { trigger: atlas, start: "top bottom", end: "center 65%", scrub: .4 },
    });
  });
  let drag: { x: number; y: number; yaw: number; tilt: number } | undefined;
  hero.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    hero.setPointerCapture(e.pointerId);
    gsap.killTweensOf(pose,"yaw,tilt");
    drag = { x:e.clientX, y:e.clientY, yaw:pose.yaw, tilt:pose.tilt };
  }, listening);
  hero.addEventListener("pointermove",(e) => {
    if (!drag || !hero.hasPointerCapture(e.pointerId)) return;
    pose.yaw = drag.yaw + (e.clientX-drag.x)*.008;
    pose.tilt = gsap.utils.clamp(-1.45,1.45,drag.tilt+(e.clientY-drag.y)*.008);
    request();
  },listening);
  hero.addEventListener("lostpointercapture",()=> { drag = undefined; },listening);
  page.querySelectorAll<HTMLButtonElement>("[data-rotate]").forEach((button) => {
    button.addEventListener("click",()=>{
      const step = Number(button.dataset.rotate);
      gsap.to(pose,{ yaw: step ? pose.yaw+step : 1.64, tilt: step ? pose.tilt : .2,
        duration: reduced ? 0 : .52, ease: "power2.out", overwrite:"auto", onUpdate:request });
    },listening);
  });
  const select = (index: number) => {
    selected = index;
    const { yaw, tilt } = landmarks[index];
    gsap.to(atlasPose,{ yaw, tilt, ease:"power2.inOut", overwrite:"auto",
      duration: reduced ? 0 : .68, onUpdate: request });
  };
  page.querySelectorAll<HTMLButtonElement>("[data-lobe]").forEach((button, index) => {
    if (button.getAttribute("aria-pressed") === "true") select(index);
    button.addEventListener("click",()=>select(index),listening);
  });
  signal.addEventListener("abort", () => {
    observer.disconnect();
    swap.kill();
    motion.revert();
    gsap.killTweensOf([pose, atlasPose]);
    cancelAnimationFrame(frame);
    renderer.dispose();
    canvas.remove();
    delete page.dataset.rendering;
  },{ once: true });
}
