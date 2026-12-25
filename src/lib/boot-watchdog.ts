/**
 * The boot watchdog: an inline script (it runs before the app's code, see
 * SplashScreen.tsx) that reloads the page when the app never starts.
 *
 * It used to reload 8 seconds after the page started loading, whatever was
 * happening. On a slow connection the app's code can still be arriving then,
 * and a reload throws those downloads away and starts the wait again. Now it
 * reloads only when nothing is progressing:
 *  - something broke (one of the app's own scripts or stylesheets failed to load, or the app's code
 *    threw before it could start): reload once the first 8 seconds have passed,
 *    as before;
 *  - or no file has finished arriving for BOOT_STALL_MS.
 * Never while offline, never once the app has mounted, and at most once a
 * minute (BOOT_RELOAD_KEY), exactly as before.
 */
export const BOOT_RELOAD_KEY = "__pactara_boot_reload_at";
export const BOOT_RELOAD_GUARD_MS = 60_000;
/** Nothing is judged before this, counted from the start of the page load. */
export const BOOT_FIRST_CHECK_MS = 8000;
/** No file finished for this long (and the app still hasn't started): the launch is stuck. */
export const BOOT_STALL_MS = 12_000;
export const BOOT_TICK_MS = 1000;

export type BootState = {
  mounted: boolean;
  online: boolean;
  /** A script/stylesheet failed to load or the app's code threw. */
  failed: boolean;
  /** Since the page started loading. */
  elapsedMs: number;
  /** Since a file last finished arriving. */
  quietMs: number;
  lastReloadAt: number | null;
  now: number;
};

/** The rule the inline script follows (kept in step by boot-watchdog.test.ts, which runs the script itself). */
export function bootStep(o: BootState): "stop" | "wait" | "reload" {
  if (o.mounted) return "stop";
  if (!o.online) return "wait";
  if (o.elapsedMs < BOOT_FIRST_CHECK_MS) return "wait";
  if (!o.failed && o.quietMs < BOOT_STALL_MS) return "wait";
  if (o.lastReloadAt && o.now - o.lastReloadAt < BOOT_RELOAD_GUARD_MS) return "stop";
  return "reload";
}

/** Plain ES5 on purpose: it is inlined as text and must not depend on anything the build adds. */
export const BOOT_WATCHDOG_SCRIPT = `(function(w){try{
var failed=false,seen=0,last=0,counted=-1;
function now(){return w.performance.now();}
try{w.addEventListener('error',function(e){var t=e&&e.target;if(!t||t===w){failed=true;return;}if(t.tagName!=='SCRIPT'&&t.tagName!=='LINK')return;var u=String(t.src||t.href||'');if(u.indexOf(w.location.origin)===0||u.charAt(0)==='/')failed=true;},true);w.addEventListener('unhandledrejection',function(){failed=true;});}catch(e){}
try{new w.PerformanceObserver(function(l){seen+=l.getEntries().length;}).observe({type:'resource',buffered:true});}catch(e){seen=-1;}
function files(){if(seen>=0)return seen;try{return w.performance.getEntriesByType('resource').length;}catch(e){return 0;}}
function tick(){
if(w.__pactaraMounted===true)return;
var t=now(),n=files();
if(n!==counted){counted=n;last=t;}
if(w.navigator.onLine===false){last=t;}
else if(t>=${BOOT_FIRST_CHECK_MS}&&(failed||t-last>=${BOOT_STALL_MS})){
try{var k='${BOOT_RELOAD_KEY}';var at=Number(w.sessionStorage.getItem(k)||0);var d=Date.now();if(at&&d-at<${BOOT_RELOAD_GUARD_MS})return;w.sessionStorage.setItem(k,String(d));}catch(e){return;}
w.location.reload();return;}
w.setTimeout(tick,${BOOT_TICK_MS});}
w.setTimeout(tick,${BOOT_TICK_MS});
}catch(e){}})(window);`;
