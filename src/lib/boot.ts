/**
 * Scripts that run in <head> before first paint. Kept out of client modules: a server
 * component importing a string from a 'use client' file gets a reference, not the string.
 */
export const MOTION_STORAGE_KEY = 'dg-motion';

/** Sets html[data-motion] from the stored choice, else the system setting. */
const motion = `try{var s=null;try{s=localStorage.getItem('${MOTION_STORAGE_KEY}')}catch(e){}var r=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;h.dataset.motion=(s?s==='on':!r)?'on':'off'}catch(e){}`;

/** Shows the opening seal (the logo drawing itself) on every load, only when motion is on. */
const seal = `if(h.dataset.motion==='on')h.dataset.seal='on';`;

export const bootScript = `(function(){var h=document.documentElement;${motion}${seal}})();`;
