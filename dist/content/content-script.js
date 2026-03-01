try{chrome.runtime.onMessage.addListener((t,n,e)=>{switch(t.type){case"EXTRACT_DOM":w(t.selectors,t.highlightStyle),e(C(t.selectors));break;case"HIGHLIGHT_SELECTORS":w(t.selectors,t.highlightStyle),e({type:"DOM_RESULT",data:{}});break;case"CLEAR_HIGHLIGHTS":x(),e({type:"DOM_RESULT",data:{}});break;case"START_ELEMENT_PICKER":return I(e),!0;case"STOP_ELEMENT_PICKER":y(),e({ok:!0});break}return!1})}catch{}function C(t){const n={};for(const e of t)if(e.multiple)n[e.name]=Array.from(document.querySelectorAll(e.selector)).map(o=>o.outerHTML);else{const o=document.querySelector(e.selector);n[e.name]=o?o.outerHTML:""}return{type:"DOM_RESULT",data:n}}const b="__cwl_overlay__",f="__cwl_toast__";let _=null;function h(t){const n=t.replace("#",""),e=parseInt(n.slice(0,2),16),o=parseInt(n.slice(2,4),16),i=parseInt(n.slice(4,6),16);return`${e},${o},${i}`}function L(t,n){var i;(i=document.getElementById("__cwl_styles__"))==null||i.remove();const e=h(t),o=document.createElement("style");o.id="__cwl_styles__",o.textContent=`
    @keyframes __cwl_glow__ {
      0%,100% { box-shadow: 0 0 0 2px rgba(${e},1), 0 0 12px 4px rgba(${e},0.5); }
      50%      { box-shadow: 0 0 0 2px rgba(${e},1), 0 0 24px 10px rgba(${e},0.8); }
    }
    @keyframes __cwl_pulse__ {
      0%,100% { opacity: ${n}; transform: scale(1); }
      50%      { opacity: ${Math.min(n*3,.7)}; transform: scale(1.01); }
    }
    @keyframes __cwl_scan__ {
      0%   { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    @keyframes __cwl_fadein__ {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .__cwl_glow__  { animation: __cwl_glow__ 1.2s ease-in-out infinite; }
    .__cwl_pulse__ { animation: __cwl_pulse__ 1.2s ease-in-out infinite; }
    .__cwl_scan__  {
      background: linear-gradient(90deg,
        transparent 0%, rgba(${e},0.5) 50%, transparent 100%) !important;
      background-size: 200% 100% !important;
      animation: __cwl_scan__ 1.4s linear infinite;
    }
    .__cwl_solid__ { /* static, no animation */ }
    .${b} {
      position: absolute;
      pointer-events: none;
      z-index: 2147483640;
      border-radius: 3px;
      transition: opacity 0.3s;
    }
    .__cwl_label__ {
      position: absolute;
      z-index: 2147483641;
      background: rgba(${e},0.92);
      color: #fff;
      font: 600 11px/1 -apple-system, sans-serif;
      padding: 2px 6px;
      border-radius: 3px;
      pointer-events: none;
      white-space: nowrap;
      box-shadow: 0 1px 4px rgba(0,0,0,0.3);
    }
    #${f} {
      position: fixed;
      bottom: 20px; right: 20px;
      z-index: 2147483647;
      background: rgba(17,24,39,0.92);
      color: #f9fafb;
      font: 13px/1.5 -apple-system, sans-serif;
      padding: 10px 16px;
      border-radius: 10px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      backdrop-filter: blur(6px);
      max-width: 320px;
      animation: __cwl_fadein__ 0.2s ease;
    }
  `,document.head.appendChild(o)}function w(t,n){x(),L(n.color,n.opacity);const e=[];for(const o of t){const i={...n,...o.highlight??{}},r=o.multiple?Array.from(document.querySelectorAll(o.selector)):(()=>{const c=document.querySelector(o.selector);return c?[c]:[]})();r.length!==0&&(e.push(`${o.name} ×${r.length}`),r.forEach((c,s)=>S(c,o.name,s,r.length,i)))}e.length>0&&A(e,n.color),_&&clearTimeout(_),_=setTimeout(x,3500)}function S(t,n,e,o,i){const r=t.getBoundingClientRect(),c=window.scrollX,s=window.scrollY,g=document.createElement("div");if(g.className=`${b} __cwl_${i.effect}__`,g.style.cssText=`
    top: ${r.top+s}px;
    left: ${r.left+c}px;
    width: ${r.width}px;
    height: ${r.height}px;
    background: rgba(${h(i.color)},${i.opacity});
    border: 1.5px solid rgba(${h(i.color)},0.7);
  `,document.body.appendChild(g),e===0){const p=document.createElement("div");p.className="__cwl_label__",p.textContent=`${n}${i.showCount&&o>1?` ×${o}`:""}`;const u=i.labelPosition;if(u==="center")p.style.top=`${r.top+s+r.height/2-10}px`,p.style.left=`${r.left+c+r.width/2-30}px`;else{const k=u==="top-left"||u==="top-right",T=u==="top-right";p.style.top=k?`${r.top+s-20}px`:`${r.bottom+s+4}px`,p.style.left=T?`${r.right+c-80}px`:`${r.left+c}px`}document.body.appendChild(p)}}function A(t,n){var i;(i=document.getElementById(f))==null||i.remove();const e=document.createElement("div");e.id=f;const o=`<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${n};margin-right:6px;vertical-align:middle;"></span>`;e.innerHTML=`${o}<strong>Extracting…</strong><br>${t.map(r=>`<span style="opacity:0.75">• ${r}</span>`).join("<br>")}`,document.body.appendChild(e)}function x(){var t;document.querySelectorAll(`.${b}, .__cwl_label__`).forEach(n=>n.remove()),(t=document.getElementById(f))==null||t.remove(),_&&(clearTimeout(_),_=null)}let m=!1,a=null,l=null,d=null;function I(t){m||(m=!0,d=t,l=document.createElement("div"),l.id="__crawler_highlight__",l.style.cssText=`
    position: fixed; pointer-events: none; z-index: 2147483647;
    border: 2px solid #3b82f6; background: rgba(59,130,246,0.1);
    border-radius: 3px; transition: all 60ms; box-sizing: border-box;
  `,document.body.appendChild(l),a=document.createElement("div"),a.id="__crawler_picker_hint__",a.style.cssText=`
    position: fixed; top: 8px; left: 50%; transform: translateX(-50%);
    z-index: 2147483647; background: #1e40af; color: white;
    padding: 6px 14px; border-radius: 20px; font-size: 13px;
    font-family: sans-serif; pointer-events: none;
  `,a.textContent="🎯 Click an element to select it. Press Esc to cancel.",document.body.appendChild(a),document.addEventListener("mouseover",E,!0),document.addEventListener("click",$,!0),document.addEventListener("keydown",v,!0))}function y(){m&&(m=!1,d=null,document.removeEventListener("mouseover",E,!0),document.removeEventListener("click",$,!0),document.removeEventListener("keydown",v,!0),l==null||l.remove(),l=null,a==null||a.remove(),a=null)}function E(t){if(!l)return;const n=t.target;if(n.id==="__crawler_highlight__"||n.id==="__crawler_picker_hint__")return;const e=n.getBoundingClientRect();Object.assign(l.style,{top:`${e.top}px`,left:`${e.left}px`,width:`${e.width}px`,height:`${e.height}px`})}function $(t){t.preventDefault(),t.stopPropagation();const n=t.target;n.id==="__crawler_highlight__"||n.id==="__crawler_picker_hint__"||(d&&d({type:"ELEMENT_PICKED",selector:R(n)}),y())}function v(t){t.key==="Escape"&&(d&&d({type:"ERROR",message:"Picker cancelled"}),y())}function R(t){if(t.id)return`#${CSS.escape(t.id)}`;const n=[];let e=t;for(;e&&e!==document.body&&n.length<5;){let o=e.tagName.toLowerCase();const i=Array.from(e.classList).filter(r=>!["active","hover","focus","selected","open","visible"].includes(r)).slice(0,2);if(i.length>0)o+="."+i.map(r=>CSS.escape(r)).join(".");else{const r=e.parentElement;if(r){const c=Array.from(r.children).filter(s=>s.tagName===e.tagName);c.length>1&&(o+=`:nth-of-type(${c.indexOf(e)+1})`)}}n.unshift(o),e=e.parentElement}return n.join(" > ")}
