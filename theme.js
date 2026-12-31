// Keep the first paint on the same horizon while the module graph loads.
// Only the public heading and its decorative light are present at this stage.
const opening=document.documentElement;
const routeAtEntry=location.hash;
const landingAtEntry=!routeAtEntry||routeAtEntry==='#overview'||
 (/^#(?:markets?|macro)\/?$/.test(routeAtEntry)&&document.querySelector('meta[http-equiv="Content-Security-Policy"]'));
opening.dataset.arrival=landingAtEntry?'home':'room';
if(landingAtEntry){
 // Begin decoding the shared light before the stylesheet graph completes.
 // A deep link into research should not download the home artwork.
 const sunrise=new Image();
 sunrise.fetchPriority='high';
 sunrise.src='office-sunrise.webp';
 sunrise.decode?.().catch(()=>{});
}
const restoredThemeScope=new URLSearchParams(location.search).get('restored-workspace')||'';
const themeKey='longhand-office.theme'+(restoredThemeScope?'.'+restoredThemeScope:'');
let preference;try{preference=localStorage.getItem(themeKey);}catch{}
function applyTheme(value){document.documentElement.dataset.theme=value;document.documentElement.style.colorScheme=value;const button=document.querySelector('#theme-toggle');if(button){button.textContent=value==='dark'?'☼ Light mode':'◐ Dark mode';button.setAttribute('aria-pressed',String(value==='dark'));button.setAttribute('aria-label',value==='dark'?'Switch to light mode':'Switch to dark mode');}document.querySelector('meta[name="theme-color"]')?.setAttribute('content',value==='dark'?'#010102':'#f6f7fa');}
applyTheme(['light','dark'].includes(preference)?preference:'dark');
document.addEventListener('DOMContentLoaded',()=>applyTheme(document.documentElement.dataset.theme));
document.addEventListener('click',event=>{if(!event.target.closest('#theme-toggle'))return;preference=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem(themeKey,preference);}catch{}applyTheme(preference);});
window.addEventListener('storage',event=>{if(event.key===themeKey){preference=event.newValue;applyTheme(['light','dark'].includes(preference)?preference:'dark');}});

document.addEventListener('office:preferences-restored',e=>{preference=e.detail.theme;applyTheme(preference||'dark');});
