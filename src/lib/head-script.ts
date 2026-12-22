import { sectionIds } from "@/lib/content-schema";
import { COCKPIT_QUERY, LAYOUT_EVENT } from "@/scripts/layout";

// Both scripts run inline in <head> before first paint, so the page never flashes the wrong theme or layout.

/** Keep in sync with the resolution rules in src/scripts/theme.ts. */
export const headScript = `(()=>{let t;try{t=localStorage.getItem("theme")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t})()`;

/**
 * Marks the transition to a page that Back leads to, so that it moves the other way (src/styles/site.css). Inline,
 * because `pagereveal` comes with the first frame. Browsers without it or without the Navigation API do nothing.
 */
export const backScript = `addEventListener("pagereveal",e=>{const a=globalThis.navigation?.activation;if(e.viewTransition&&a?.navigationType==="traverse"&&a.from&&a.entry.index<a.from.index)e.viewTransition.types?.add("back")})`;

/**
 * Homepage only: the theme plus `data-layout="cockpit"` and its two scales on <html>.
 *  --k   the car interior, 1 in the 1440x900 design, 0.85 to 1.35
 *  --ks  text on the screen, never below its nominal size
 * A larger default font in the browser multiplies both, so the cockpit then behaves like a zoomed page.
 * An address like /#kontakt sets `data-from-hash`: the cockpit then shows that section from the start,
 * until src/scripts/sections.ts takes over.
 * Crossing the threshold later sends LAYOUT_EVENT, so the modules never see the change before it is made.
 * Without JavaScript nothing is set and the road layout applies.
 */
export const homeHeadScript = `${headScript};(()=>{
const r=document.documentElement,s=r.style,q=matchMedia("${COCKPIT_QUERY}");
s.fontSize="medium";const f=parseFloat(getComputedStyle(r).fontSize)/16||1;s.fontSize="";
const set=()=>{
const was=r.dataset.layout;
if(q.matches){
const k=Math.max(.85*f,Math.min(innerWidth/1440,innerHeight/900,1.35*f));
r.dataset.layout="cockpit";s.setProperty("--k",k);s.setProperty("--ks",Math.max(f,k))
}else{delete r.dataset.layout;s.removeProperty("--k");s.removeProperty("--ks")}
return was!==r.dataset.layout
},update=()=>{if(set())dispatchEvent(new Event("${LAYOUT_EVENT}"))};
if(${JSON.stringify(sectionIds)}.includes(location.hash.slice(1)))r.dataset.fromHash="";
set();addEventListener("resize",update);q.addEventListener("change",update)
})()`;

/** A panorama for the layout whose media query matches first; the last one has none and always matches. */
export type PanoramaSource = { query?: string; dark: string; light: string };

/**
 * Starts the download of the one panorama the page is going to show, in its theme, before the style sheet asks
 * for it. Runs after the theme script. Only AVIF: a browser without it skips the preload, and every browser
 * that can preload one also shows it. The URLs must be the ones the CSS ends up with, see home-view.astro.
 */
export const panoramaPreload = (sources: PanoramaSource[]): string =>
  `(()=>{const p=${JSON.stringify(sources)}.find(s=>!s.query||matchMedia(s.query).matches);if(!p)return;const l=document.createElement("link");l.rel="preload";l.as="image";l.type="image/avif";l.fetchPriority="high";l.href=document.documentElement.dataset.theme==="light"?p.light:p.dark;document.head.append(l)})()`;

/** The token of the site in Cloudflare Web Analytics; it is public, every page shows it. */
const ANALYTICS_TOKEN = "63c96f525bd5458a89f924bbb63ea708";

/**
 * Cloudflare Web Analytics (no cookies), only on the published site, so local builds, previews and tests count
 * no visits. Cloudflare's automatic setup does not inject the beacon into pages served by Workers.
 */
export const analyticsScript = `if(location.hostname==="jakubsoboczynski.pl"){const b=document.createElement("script");b.type="module";b.src="https://static.cloudflareinsights.com/beacon.min.js";b.dataset.cfBeacon=${JSON.stringify(JSON.stringify({ token: ANALYTICS_TOKEN }))};document.head.append(b)}`;
