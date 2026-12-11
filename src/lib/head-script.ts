// Runs inline in <head> before first paint, so the page never flashes the wrong theme.
// Keep in sync with the resolution rules in src/scripts/theme.ts.
export const headScript = `(()=>{let t;try{t=localStorage.getItem("theme")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t})()`;
