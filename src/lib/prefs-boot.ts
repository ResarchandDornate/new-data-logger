/**
 * Appearance preferences (this browser only), shared by the <head> boot script
 * and the Settings page so both apply exactly the same rules.
 *
 *  hw_theme: "light" | "dark" | "system"      (default "light")
 *  hw_scale: "auto" | "100" | "90" | "80" | "67"   (default "auto")
 *
 * The sign-in page is always light, whatever the saved theme.
 *
 * Auto display size: 90% from 1440px, 85% from 1680px, 80% from 1920px, 67% on
 * smart-TV browsers. `?scale=80` in the URL sets the size (handy from a TV remote).
 */
export const THEME_KEY = "hw_theme";
export const SCALE_KEY = "hw_scale";
export const DEFAULT_THEME = "light";
/** Routes that always render in the light theme. */
export const LIGHT_ONLY_PATHS = ["/login"];

/** Runs before first paint: no flash of the wrong theme or size. Keep it dependency-free. */
export const PREFS_BOOT_SCRIPT = `(function(){try{
var d=document.documentElement,ls=localStorage;
var q=new URLSearchParams(location.search).get("scale");
if(q){q=q.toLowerCase();if(q==="auto"||/^(\\d{2,3})$/.test(q)&&+q>=50&&+q<=150)ls.setItem("${SCALE_KEY}",q);}
var t=ls.getItem("${THEME_KEY}")||"${DEFAULT_THEME}";
if(${JSON.stringify(LIGHT_ONLY_PATHS)}.some(function(p){return location.pathname.indexOf(p)===0}))t="light";
else if(t==="system")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
d.dataset.theme=t;
var s=ls.getItem("${SCALE_KEY}")||"auto",z=100;
if(s==="auto"){var w=innerWidth,tv=/smart-?tv|tizen|web0s|webos|netcast|hbbtv|bravia|googletv|android tv|aftb|aftt|aftm|crkey/i.test(navigator.userAgent);
z=tv?67:w>=1920?80:w>=1680?85:w>=1440?90:100;}else z=+s;
if(z!==100){d.style.zoom=String(z/100);d.style.setProperty("--zoom",String(z/100));}
}catch(e){}})();`;
