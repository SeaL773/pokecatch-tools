  // The game's own breakpoint: below it, its menu becomes a bar along the bottom
  const PHONE = '(max-width: 640px)';
  // How large the panel's pictures are there (hydrate): their boxes, --pic and the icons' own, follow in the phone's rules
  const PHONE_PIC = 0.8;
  const CSS = `
/* The game's own quiet button (.px .btn.ghost), drawn anew as its look hangs on classes its scripts act on: in dots of 2px an outline with stepped corners, a light top edge, a dark foot (gone when pressed) and a dithered shadow */
#cc-btn,.dexcard .cc-dexadd,#cc-toast button{--cc-fill:var(--panel-2,#252a3d);--cc-hi:color-mix(in srgb,var(--cc-fill) 92%,#fff);--cc-lo:color-mix(in srgb,var(--cc-fill) 15%,#000416);--cc-ring:var(--ink,#1b1b22);--cc-sh:rgba(0,0,0,.9);--cc-foot:2px;--cc-so:4px;border:0;border-radius:0;cursor:pointer;transition:translate .08s steps(2);background:linear-gradient(var(--cc-fill) 0 0) 6px 4px/calc(100% - 12px) calc(100% - 8px - var(--cc-foot)) no-repeat,linear-gradient(var(--cc-fill) 0 0) 4px 6px/calc(100% - 8px) calc(100% - 12px - var(--cc-foot)) no-repeat,linear-gradient(var(--cc-fill) 0 0) 2px 8px/calc(100% - 4px) calc(100% - 16px - var(--cc-foot)) no-repeat,linear-gradient(var(--cc-hi) 0 0) 6px 2px/calc(100% - 12px) calc(100% - 8px) no-repeat,linear-gradient(var(--cc-hi) 0 0) 4px 4px/calc(100% - 8px) calc(100% - 12px) no-repeat,linear-gradient(var(--cc-hi) 0 0) 2px 6px/calc(100% - 4px) calc(100% - 16px) no-repeat,linear-gradient(var(--cc-lo) 0 0) 6px 2px/calc(100% - 12px) calc(100% - 4px) no-repeat,linear-gradient(var(--cc-lo) 0 0) 4px 4px/calc(100% - 8px) calc(100% - 8px) no-repeat,linear-gradient(var(--cc-lo) 0 0) 2px 6px/calc(100% - 4px) calc(100% - 12px) no-repeat,linear-gradient(var(--cc-ring) 0 0) 6px 0/calc(100% - 12px) 100% no-repeat,linear-gradient(var(--cc-ring) 0 0) 2px 2px/calc(100% - 4px) calc(100% - 4px) no-repeat,linear-gradient(var(--cc-ring) 0 0) 0 6px/100% calc(100% - 12px) no-repeat}
:is(#cc-btn,.dexcard .cc-dexadd,#cc-toast button)::before{content:"";position:absolute;inset:var(--cc-so) calc(-1*var(--cc-so)) calc(-1*var(--cc-so)) var(--cc-so);pointer-events:none;background:var(--cc-sh);clip-path:polygon(0 calc(100% - var(--cc-so)),calc(100% - var(--cc-so) - 6px) calc(100% - var(--cc-so)),calc(100% - var(--cc-so) - 6px) calc(100% - var(--cc-so) - 2px),calc(100% - var(--cc-so) - 2px) calc(100% - var(--cc-so) - 2px),calc(100% - var(--cc-so) - 2px) calc(100% - var(--cc-so) - 6px),calc(100% - var(--cc-so)) calc(100% - var(--cc-so) - 6px),calc(100% - var(--cc-so)) 0,100% 0,100% 100%,0 100%);mask:repeating-conic-gradient(#000 0 25%,transparent 0 50%) 0 0/4px 4px,linear-gradient(#000 0 0) 6px 0/calc(100% - 12px) 100% no-repeat,linear-gradient(#000 0 0) 2px 2px/calc(100% - 4px) calc(100% - 4px) no-repeat,linear-gradient(#000 0 0) 0 6px/100% calc(100% - 12px) no-repeat;mask-composite:intersect,add,add,add}
:is(#cc-btn,.dexcard .cc-dexadd,#cc-toast button):active{--cc-hi:var(--cc-lo);--cc-foot:0px;--cc-so:2px;translate:2px 0}
[data-theme=light] :is(#cc-btn,.dexcard .cc-dexadd){--cc-lo:color-mix(in srgb,var(--cc-fill) 84%,#000);--cc-sh:rgba(40,60,130,.3)}
#cc-btn{position:fixed;right:76px;bottom:18px;z-index:99998;width:48px;height:48px;padding:0;display:grid;place-items:center;touch-action:none;-webkit-user-select:none;user-select:none}
#cc-btn:hover,.dexcard .cc-dexadd:hover{--cc-fill:color-mix(in srgb,var(--panel-2,#252a3d) 92%,#fff)}
#cc-btn:focus-visible{outline:2px solid #f6c445;outline-offset:2px}
#cc-btn>img{width:32px;height:32px;image-rendering:pixelated}
#cc-btn.cc-on::after{content:"";position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:50%;background:var(--green,#4cc96a);box-shadow:0 0 0 2px var(--bg,#141826)}
#cc-panel{--bg:#0e121c;--head:#121726;--card:#161b29;--card2:#1e2436;--line:#262d44;--line2:#363f5f;--text:#eef1f8;--soft:#c9cfe2;--dim:#9aa4bc;--faint:#8d98b3;--acc:#f6c445;--ink:#1a1405;--good:#56d27a;--shiny:#ffb648;--bad:#ff7b7b;--ring:#0a0d15;--well:#0a0d15;--gold5:rgba(246,196,69,.55);--pic:44px;--cc-fill:#252a3d;--cc-hi:#363b4d;--cc-lo:#060a1c;--gap:12px;position:fixed;right:76px;bottom:76px;z-index:99999;width:400px;height:600px;max-height:calc(100vh - 96px);overflow:hidden;display:none;flex-direction:column;background:var(--bg);color:var(--text);border-radius:2px;box-shadow:0 -2px var(--line2),0 2px var(--line2),-2px 0 var(--line2),2px 0 var(--line2),0 -4px var(--ring),0 4px var(--ring),-4px 0 var(--ring),4px 0 var(--ring),-2px -2px var(--ring),2px -2px var(--ring),-2px 2px var(--ring),2px 2px var(--ring),6px 8px rgba(0,0,0,.4);font:var(--words);font-synthesis:none;text-align:left;text-autospace:normal}
/* The type, all of it on the pixel grid: Jersey 10 has one dot on one pixel at 18.6667px, the Chinese at 12px, in each
   family with strokes as wide as its Latin's (286-font-build.js). words: running text, its Latin and digits in Jersey 10.
   quiet: small print full of numbers, all of it thin. name: what a row is about. title: a card's. fig: a number that is
   an answer. hero: the one a page is for */
#cc-panel,#cc-toast{--words:400 12px/18px "CC Words",system-ui,sans-serif;--quiet:400 12px/18px "CC Quiet",system-ui,sans-serif;--name:400 12px/18px "CC Words",system-ui,sans-serif;--title:400 24px/28px "CC Title",system-ui,sans-serif;--fig:400 18.6667px/18px "CC Fig",system-ui,sans-serif;--hero:400 37.3333px/36px "CC Fig",system-ui,sans-serif}
/* The edges, in dots of 2px. A corner is border-radius:2px cut square by corner-shape; border, shadow, outline and
   overflow follow it, so nothing is cut off. Browsers without it (Chrome and Edge have it since 139) show it round.
   An edge is a 1px border and 1px of inset shadow in one colour, --e: a state sets --e alone, and as it is inherited
   each edged part sets its own. A button is raised by a light top (--cc-hi) and a dark foot (--cc-lo), in #cc-btn's
   colours; pressed or chosen, both go. A row or tile on a card has the corner alone, its edge says hovered or chosen */
#cc-panel,#cc-panel :not(.type),#cc-panel ::before,#cc-panel ::after{corner-shape:notch}
#cc-panel :is(.cc-sec,.cc-risk,.cc-updchip,.cc-pop,.cc-tip,.cc-sugs,.cc-search,.cc-num,.cc-stepin,.cc-seg,.cc-tog,.cc-qi,.cc-cell,.cc-sdreg,.cc-bet),#cc-panel :is(.cc-dextop,.cc-trybox) select{border:1px solid var(--e);border-radius:2px;box-shadow:inset 0 0 0 1px var(--e)}
#cc-panel :is(.cc-radd,.cc-dexforms,.cc-ptog,.cc-chip){--e:var(--ring);border:1px solid var(--e);border-radius:2px;background:var(--cc-fill);box-shadow:inset 0 0 0 1px var(--e),inset 0 3px var(--cc-hi),inset 0 -3px var(--cc-lo)}
#cc-panel :is(.cc-radd,.cc-dexforms,.cc-ptog,.cc-chip):hover:not(:disabled){--cc-fill:#363b4d;--cc-hi:#4b5065}
#cc-panel :is(.cc-radd,.cc-dexforms,.cc-ptog,.cc-chip):active:not(:disabled){--cc-fill:#1a1e2e;--cc-hi:transparent;--cc-lo:transparent;translate:0 1px}
#cc-panel :is(.cc-radd.cc-in,.cc-dexforms.cc-on,.cc-dexforms:has(input:checked),.cc-ptog.cc-on){--e:var(--gold5);--cc-hi:transparent;--cc-lo:transparent;background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel :is(.cc-radd.cc-in,.cc-dexforms.cc-on,.cc-dexforms:has(input:checked),.cc-ptog.cc-on):hover:not(:disabled){--e:var(--acc);background:rgba(246,196,69,.14)}
/* The room between things, in steps of 4px: 4 between rows, tiles and lines that belong together; 8 between controls and
   under a title; --gap around a card, inside it and at the panel's sides: 12, on a phone 8 */
#cc-panel.cc-open{display:flex}
#cc-panel *{box-sizing:border-box}
#cc-panel img{image-rendering:pixelated}
#cc-panel :is(button,b,small,i,th){font:inherit}
#cc-panel button{color:inherit}
#cc-panel button:focus-visible,#cc-panel select:focus-visible,#cc-panel input:focus-visible,#cc-panel .cc-stepseg:focus-visible,#cc-panel .cc-dexrow:focus-visible,#cc-panel .cc-n:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel [hidden]{display:none!important}
/* 12px beside text, one pixel a dot; 24px alone in a button, two pixels a dot. No other size keeps the dots whole */
#cc-panel .cc-ico{width:12px;height:12px;flex:none;fill:currentColor}
#cc-panel :is(.cc-iconbtn,.cc-qadd,.cc-pages .cc-radd,.cc-trym.cc-new) .cc-ico{width:24px;height:24px}
#cc-panel .cc-px{flex:none}
#cc-panel .cc-spark{width:14px;height:14px;flex:none;vertical-align:-2px}
#cc-panel .cc-glyph{line-height:16px}
#cc-panel .cc-glyph .cc-ico{color:var(--acc)}
#cc-panel .cc-head,#cc-panel .cc-status,#cc-panel .cc-tabs,#cc-panel .cc-qtop,#cc-panel .cc-dextop{flex:none}
#cc-panel .cc-status{padding:0 var(--gap) 8px;background:var(--head)}
#cc-panel .cc-statebar{display:flex;align-items:center;gap:8px}
#cc-panel .cc-state{flex:1;display:flex;align-items:center;gap:8px;min-width:0;margin-left:-4px;padding:2px 4px;border:0;border-radius:2px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
#cc-panel .cc-state:hover{background:rgba(255,255,255,.04)}
#cc-panel .cc-statei{position:relative;display:grid;place-items:center;flex:none;width:32px;height:32px}
#cc-panel .cc-statei .cc-dot{position:absolute;right:0;bottom:0;width:6px;height:6px;border-radius:1px;background:var(--faint);box-shadow:0 0 0 2px var(--head)}
#cc-panel .cc-statebar[data-state="good"] .cc-dot{background:var(--good)}
#cc-panel .cc-statebar[data-state="warn"] .cc-dot,#cc-panel .cc-statebar[data-state="paused"] .cc-dot{background:var(--shiny)}
#cc-panel .cc-statebar[data-state="bad"] .cc-dot{background:var(--bad)}
#cc-panel .cc-statebar[data-state="off"] .cc-statei .cc-px,#cc-panel .cc-statebar[data-state="paused"] .cc-statei .cc-px{filter:grayscale(.75) brightness(.8);opacity:.85}
#cc-panel .cc-statet{display:flex;flex-direction:column;justify-content:center;min-width:0;height:46px}
#cc-panel .cc-statet>b{overflow:hidden;font:var(--name);color:var(--text);white-space:nowrap;text-overflow:ellipsis}
#cc-panel .cc-statet .cc-spark{margin-left:4px}
#cc-panel .cc-statebar[data-state="warn"] .cc-stat,#cc-panel .cc-statebar[data-state="paused"] .cc-stat{color:var(--shiny)}
#cc-panel .cc-statebar[data-state="bad"] .cc-stat{color:var(--bad)}
#cc-panel .cc-power{flex:none}
#cc-panel .cc-head{display:flex;align-items:center;gap:4px;height:44px;padding:0 calc(var(--gap) - 6px) 0 var(--gap);background:var(--head);cursor:move;-webkit-user-select:none;user-select:none;touch-action:none}
#cc-panel .cc-logo{width:32px;height:32px;flex:none;margin-right:4px}
#cc-panel .cc-title{min-width:0;font:var(--title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-head:has(.cc-updchip:not([hidden])) .cc-title{font:var(--words);white-space:normal;word-break:keep-all}
#cc-panel .cc-gap{flex:1;margin-left:-4px}
#cc-panel .cc-updchip{--e:var(--gold5);display:inline-flex;align-items:center;gap:4px;flex:none;height:24px;padding:0 7px 0 6px;background:rgba(246,196,69,.12);color:var(--acc);white-space:nowrap;cursor:pointer}
#cc-panel .cc-updchip::before{content:"";width:6px;height:6px;border-radius:1px;background:var(--acc)}
#cc-panel .cc-iconbtn{display:grid;place-items:center;flex:none;width:32px;height:32px;padding:0;border:0;border-radius:2px;background:none;color:var(--dim);cursor:pointer}
#cc-panel .cc-iconbtn:hover,#cc-panel .cc-iconbtn.cc-on{color:var(--text);background:var(--card2)}
#cc-panel .cc-grab{display:none;flex:none;justify-content:center;align-items:center;width:100%;height:16px;padding:0;border:0;background:var(--head);cursor:grab;touch-action:none}
#cc-panel .cc-grab i{width:38px;height:2px;background:var(--line2)}
#cc-panel .cc-resize{position:absolute;left:14px;right:14px;bottom:0;height:7px;padding:0;border:0;background:none;cursor:ns-resize;touch-action:none;z-index:1}
#cc-panel .cc-resize::after{content:"";position:absolute;left:50%;bottom:2px;width:38px;height:2px;margin-left:-19px;background:var(--line2);opacity:0;transition:opacity .15s}
#cc-panel:hover .cc-resize::after{opacity:1}
#cc-panel .cc-tabs{display:grid;grid-template-columns:repeat(${TABS.length},minmax(min-content,1fr));gap:2px;padding:0 8px 7px;background:var(--head);border-bottom:2px solid var(--line);-webkit-user-select:none;user-select:none}
#cc-panel .cc-tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;height:54px;padding:0 2px;border:0;border-radius:2px;background:none;color:var(--dim);line-height:14px;cursor:pointer;transition:background .15s,color .15s}
#cc-panel .cc-tabi{position:relative;display:grid;place-items:center;width:32px;height:32px;flex:none}
#cc-panel .cc-qbadge{position:absolute;top:-1px;right:-7px;min-width:16px;height:16px;padding:0 4px;border-radius:2px;box-shadow:0 0 0 2px var(--head);box-sizing:content-box;background:var(--acc);color:var(--ink);font:var(--fig);line-height:16px;text-align:center}
#cc-panel .cc-tabs button>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-tabs button:hover{color:var(--text);background:rgba(255,255,255,.04)}
#cc-panel .cc-tabs button.cc-sel{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:var(--line2) transparent;padding:var(--gap) 2px 12px var(--gap);display:flex;flex-direction:column;gap:var(--gap)}
#cc-panel .cc-body>*{flex:none}
#cc-panel .cc-sec{--e:#20273a;padding:var(--gap);background:var(--card)}
/* A list's rows are its cards: no second card around them */
#cc-panel .cc-sec:has(>.cc-q,>.cc-bt){padding:4px 0 0;border:0;background:none;box-shadow:none}
#cc-panel .cc-sec:has(>.cc-q,>.cc-bt)>:is(.cc-label,.cc-eggno,.cc-empty){padding:0 calc(var(--gap) + 1px)}
#cc-panel .cc-label{display:flex;align-items:center;gap:8px;min-height:28px;margin:-4px 0 8px;color:var(--dim)}
#cc-panel .cc-label>span:first-child{flex:1;min-width:0;font:var(--title);color:var(--text)}
#cc-panel .cc-label>.cc-radd{margin:-4px 0}
#cc-panel .cc-meta{flex:none;color:var(--faint);white-space:nowrap}
/* A title keeps its line, and the parts of its meta (lineBits) take what is left of it: one that does not fit wraps under
   it, out of sight, so it goes whole. The empty line-high part before them lets the first go too */
#cc-panel .cc-label:has(>.cc-fit)>span:first-child{flex:none;white-space:nowrap}
#cc-panel .cc-fit{display:flex;flex:1;flex-wrap:wrap;justify-content:flex-end;min-width:0;height:18px;overflow:hidden}
#cc-panel .cc-fit::before{content:"";height:18px}
#cc-panel .cc-fit>.cc-bit{white-space:pre}
#cc-panel .cc-help{display:inline-grid;place-items:center;flex:none;width:24px;height:24px;margin:-2px -6px -2px 0;padding:0;border:0;border-radius:2px;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-help:hover,#cc-panel .cc-help.cc-on{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-sub{margin-top:8px;color:var(--dim)}
#cc-panel .cc-empty{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;color:var(--dim)}
#cc-panel .cc-dim{color:var(--dim)}
#cc-panel .cc-okc{color:var(--good)}
#cc-panel .cc-warn{color:var(--acc)}
#cc-panel .cc-risk{--e:rgba(246,196,69,.4);flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin:var(--gap) var(--gap) 0;padding:var(--gap);background:rgba(246,196,69,.07);color:var(--soft)}
#cc-panel .cc-risk[hidden]{display:none}
#cc-panel .cc-risk b{font:var(--title);color:var(--acc)}
#cc-panel .cc-risk p{margin:0}
#cc-panel .cc-big{font:var(--hero);line-height:24px;color:var(--text)}
#cc-panel .cc-kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0}
#cc-panel .cc-kv>span{color:var(--dim)}
#cc-panel .cc-kv>b{display:inline-flex;align-items:center;gap:6px;text-align:right}
#cc-panel .cc-pill{display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 8px;border-radius:2px;background:rgba(255,255,255,.07);color:var(--dim);white-space:nowrap}
#cc-panel .cc-pill.cc-good{background:rgba(86,210,122,.14);color:var(--good)}
#cc-panel .cc-pill.cc-shiny{background:rgba(255,182,72,.16);color:var(--shiny)}
#cc-panel .cc-pill.cc-gold{background:rgba(246,196,69,.15);color:var(--acc)}
#cc-panel .cc-pill.cc-bad{background:rgba(255,123,123,.14);color:var(--bad)}
#cc-panel .cc-link{display:inline-flex;align-items:center;gap:4px;margin:-4px -6px;padding:4px 6px;border:0;border-radius:2px;background:none;color:var(--acc);text-decoration:none;cursor:pointer}
#cc-panel .cc-link:hover{background:rgba(246,196,69,.1)}
#cc-panel .cc-prog{height:6px;background:var(--well);overflow:hidden}
#cc-panel :is(.cc-prog>i,.cc-bar>i,.cc-sdbar>span){display:block;height:100%;background:linear-gradient(#ffe48f 2px,var(--acc) 2px)}
#cc-panel .cc-pop,#cc-panel .cc-tip{--e:var(--line2);position:absolute;z-index:5;background:#20263a;box-shadow:inset 0 0 0 1px var(--e),0 0 0 2px var(--ring),4px 6px rgba(0,0,0,.4)}
#cc-panel .cc-pop{top:46px;right:8px;width:308px;max-height:calc(100% - 54px);overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:12px}
#cc-panel .cc-pop>b{font:var(--title);color:var(--text)}
#cc-panel .cc-poprow{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--soft)}
#cc-panel .cc-poprow>span:last-child{display:inline-flex;align-items:center;gap:6px}
#cc-panel .cc-poprow .cc-link+.cc-link{margin-left:0}
#cc-panel [data-updrow] .cc-link{white-space:nowrap}
#cc-panel .cc-renew{display:flex;gap:2px;margin:6px 0 2px}
#cc-panel .cc-renew>button{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:0 1 32px;min-width:0;height:30px;padding:0;--e:transparent;border:1px solid var(--e);border-radius:2px;background:var(--card2);box-shadow:inset 0 0 0 1px var(--e);cursor:pointer;opacity:.45}
#cc-panel .cc-renew>button:hover,#cc-panel .cc-renew>button.cc-on{opacity:.85}
#cc-panel .cc-renew>button.cc-sel{--e:var(--gold5);opacity:1;background:rgba(246,196,69,.1)}
#cc-panel .cc-renew img{width:24px;height:24px;object-fit:none}
#cc-panel .cc-renew i{position:absolute;right:-5px;bottom:-6px;padding:0 3px;border-radius:1px;background:#2f8f57;color:#fff;font:var(--quiet);line-height:13px;pointer-events:none}
#cc-panel .cc-say{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#cc-panel .cc-tip{max-width:min(300px,calc(100% - 16px));max-height:calc(100% - 16px);overflow-y:auto;overscroll-behavior:contain;padding:8px 12px;color:var(--soft)}
#cc-panel .cc-tip p{margin:0}
#cc-panel .cc-tip p+p{margin-top:6px}
#cc-panel .cc-tip b{color:var(--acc)}
#cc-panel .cc-where{display:flex;align-items:center;gap:8px}
#cc-panel .cc-ch{flex:1;min-width:0;font:var(--title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-conds{display:inline-flex;align-items:center;gap:4px;flex:none}
#cc-panel .cc-stepn{flex:none;font:var(--title);color:var(--text);white-space:nowrap}
#cc-panel .cc-stepn small{font:var(--fig);line-height:18px;color:var(--faint)}
#cc-panel .cc-route,#cc-panel .cc-ticks{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:3px}
#cc-panel .cc-route{margin-top:16px}
#cc-panel .cc-n{position:relative;display:flex;align-items:center;justify-content:center;height:22px;border-radius:2px;background:var(--card2);cursor:pointer}
#cc-panel .cc-n.cc-catch{background:#2e375a}
#cc-panel .cc-n.cc-hit{background:rgba(246,196,69,.3);box-shadow:inset 0 0 0 2px var(--acc)}
#cc-panel .cc-n.cc-past{opacity:.3}
#cc-panel .cc-n.cc-cur{z-index:1;box-shadow:0 0 0 2px var(--text)}
#cc-panel .cc-n.cc-hit.cc-cur{box-shadow:inset 0 0 0 2px var(--acc),0 0 0 2px var(--text)}
#cc-panel .cc-n.cc-end::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:2px;background:var(--good)}
#cc-panel .cc-n img.cc-si{width:auto;max-width:100%;height:16px;object-fit:contain;image-rendering:pixelated;pointer-events:none}
#cc-panel .cc-n img.cc-item{width:100%;height:22px;object-fit:none}
#cc-panel .cc-n .cc-si.cc-phx{opacity:.45}
#cc-panel .cc-n .cc-dot{width:6px;height:6px;border-radius:1px;background:var(--faint);opacity:.6}
#cc-panel .cc-n .cc-spark{position:absolute;left:50%;top:-15px;transform:translateX(-50%);pointer-events:none}
#cc-panel .cc-ticks{margin-top:8px;font:var(--quiet);line-height:12px;color:var(--faint)}
#cc-panel .cc-ticks span{text-align:center}
#cc-panel .cc-sum{margin-top:10px;color:var(--soft)}
#cc-panel .cc-sum b{color:var(--acc)}
#cc-panel .cc-mons{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--pic),1fr));gap:4px}
#cc-panel .cc-mon{position:relative;height:calc(var(--pic) + 2px);display:flex;align-items:center;justify-content:center;padding:0;--e:transparent;border:1px solid var(--e);border-radius:2px;background:var(--card2);box-shadow:inset 0 0 0 1px var(--e);cursor:pointer}
#cc-panel .cc-mon>img[data-spr]{max-width:none;max-height:none;flex:none}
#cc-panel .cc-mon.cc-got>img[data-spr]{opacity:.45}
#cc-panel .cc-mon.cc-new::before{content:"";position:absolute;top:5px;left:5px;width:6px;height:6px;border-radius:1px;background:var(--good)}
#cc-panel .cc-off .cc-mon{--e:var(--line);background:none}
#cc-panel .cc-mon:hover{--e:var(--line2)}
#cc-panel .cc-mon.cc-tgt{--e:var(--acc);background:rgba(246,196,69,.13)}
#cc-panel .cc-mon.cc-tgt>img[data-spr]{opacity:1}
#cc-panel .cc-badge{position:absolute;top:-6px;right:-6px;display:grid;place-items:center;width:16px;height:16px;border-radius:2px;background:var(--acc);color:var(--ink);box-shadow:0 0 0 2px var(--card)}
#cc-panel .cc-badge .cc-ico{width:12px;height:12px}
#cc-panel .cc-mon .cc-w{position:absolute;right:1px;bottom:1px;display:flex}
#cc-panel .cc-mon .cc-ph{position:absolute;left:3px;bottom:3px;width:12px;height:12px}
#cc-panel .cc-offlabel{display:flex;align-items:center;gap:8px;margin:12px 0 8px;color:var(--faint)}
#cc-panel .cc-offlabel::after{content:"";flex:1;height:1px;background:var(--line)}
#cc-panel .cc-foldbtn{display:flex;align-items:center;gap:6px;flex:1;min-width:0;padding:0;border:0;background:none;color:var(--dim);text-align:left;cursor:pointer}
#cc-panel .cc-foldbtn>span:nth-child(2){flex:1;font:var(--title);color:var(--text)}
#cc-panel .cc-foldbtn .cc-ico{transition:transform .15s}
#cc-panel .cc-foldbtn[aria-expanded="false"] .cc-ico{transform:rotate(-90deg)}
#cc-panel .cc-drops>.cc-label,#cc-panel .cc-label:last-child{margin-bottom:0}
#cc-panel .cc-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:10px}
#cc-panel .cc-tile{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 8px 8px 6px;border-radius:2px;background:var(--card2)}
#cc-panel .cc-tico{display:grid;place-items:center;flex:none;width:32px;height:32px}
#cc-panel .cc-tv{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:6px;min-width:0}
#cc-panel .cc-tile b{display:flex;align-items:center;gap:6px;flex:0 0 100%;font:var(--title);color:var(--text);white-space:nowrap}
#cc-panel .cc-tile small{line-height:14px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-tile small+small{font:var(--quiet);line-height:14px;color:var(--faint)}
#cc-panel .cc-items{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin-top:10px;color:var(--soft)}
#cc-panel .cc-items>span{display:inline-flex;align-items:center}
#cc-panel :is(.cc-items,.cc-pvs) img[width]{flex:none;object-fit:none}
#cc-panel .cc-qtop{position:relative;padding:var(--gap) var(--gap) 0}
#cc-panel .cc-dextop{display:flex;flex-direction:column;gap:8px;padding:var(--gap) var(--gap) 0}
#cc-panel .cc-search{--e:var(--line);width:100%;height:34px;padding:0 12px;background:var(--well);color:var(--text);font:var(--words)}
#cc-panel .cc-search::placeholder{color:var(--faint);font:var(--words)}
#cc-panel .cc-search:focus{--e:var(--acc);outline:none}
#cc-panel .cc-sugs{--e:var(--line2);position:absolute;left:var(--gap);right:var(--gap);top:calc(var(--gap) + 38px);z-index:4;background:var(--card2);box-shadow:inset 0 0 0 1px var(--e),0 0 0 2px var(--ring),4px 6px rgba(0,0,0,.4);overflow:hidden}
#cc-panel .cc-sug{display:flex;align-items:center;gap:8px;width:100%;height:44px;padding:0 10px 0 6px;background:none;border:0;cursor:pointer;text-align:left}
#cc-panel .cc-sug:not(:disabled):hover,#cc-panel .cc-sug:focus-visible{background:rgba(255,255,255,.05);outline:none}
#cc-panel .cc-sug:disabled{cursor:default;opacity:.55}
#cc-panel .cc-sug .cc-sp{width:var(--pic)}
#cc-panel .cc-sug small{display:inline-flex;align-items:center;gap:4px;margin-left:auto;color:var(--dim)}
#cc-panel .cc-sug small .cc-ico{color:var(--acc)}
#cc-panel .cc-dexbar{display:flex;align-items:center;gap:8px}
#cc-panel .cc-dexbar .cc-search{flex:1;min-width:0}
#cc-panel :is(.cc-dextop,.cc-trybox) select{--e:var(--line);flex:1 1 0;width:0;min-width:0;height:34px;padding:0 24px 0 10px;background:var(--well) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 7 4' fill='%238d98b3' shape-rendering='crispEdges'%3E%3Cpath d='M0 0h7v1H6v1H5v1H4v1H3V3H2V2H1V1H0z'/%3E%3C/svg%3E") no-repeat right 10px center/7px 4px;color:var(--text);font:var(--words);appearance:none;-webkit-appearance:none;color-scheme:dark;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel :is(.cc-dextop,.cc-trybox) select:hover{--e:var(--line2)}
#cc-panel :is(.cc-dextop,.cc-trybox) select:focus{--e:var(--acc);outline:none}
#cc-panel :is(.cc-dextop,.cc-trybox) option{background:var(--card);color:var(--text)}
/* Where the browser lets a select's list be styled, it matches the panel instead of the system menu. A phone keeps the
   system picker: there the 16px label of a long option would push the styled select's icon out of its box. */
@media not all and ${PHONE}{@supports (appearance:base-select){
#cc-panel :is(.cc-dextop,.cc-trybox) select,#cc-panel :is(.cc-dextop,.cc-trybox) select::picker(select){appearance:base-select}
#cc-panel :is(.cc-dextop,.cc-trybox) select{display:flex;align-items:center}
#cc-panel :is(.cc-dextop,.cc-trybox) select::picker-icon{display:none}
#cc-panel :is(.cc-dextop,.cc-trybox) select::picker(select){--e:var(--line2);margin-top:4px;padding:4px;border:1px solid var(--e);border-radius:2px;corner-shape:notch;background:var(--card);color:var(--text);box-shadow:inset 0 0 0 1px var(--e),0 0 0 2px var(--ring),4px 6px rgba(0,0,0,.4);max-height:min(340px,55vh)}
#cc-panel :is(.cc-dextop,.cc-trybox) option{gap:6px;padding:7px 10px;border-radius:2px;background:none;cursor:pointer}
#cc-panel :is(.cc-dextop,.cc-trybox) option:hover,#cc-panel :is(.cc-dextop,.cc-trybox) option:focus-visible{background:rgba(246,196,69,.1);outline:none}
#cc-panel :is(.cc-dextop,.cc-trybox) option:checked{color:var(--acc)}
#cc-panel :is(.cc-dextop,.cc-trybox) option::checkmark{color:var(--acc)}
}}
#cc-panel .cc-dexforms{position:relative;display:inline-flex;align-items:center;gap:4px;flex:none;height:34px;padding:0 11px;color:var(--soft);cursor:pointer;white-space:nowrap;-webkit-user-select:none;user-select:none}
#cc-panel .cc-dexforms:has(input:focus-visible){outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-dexforms input{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}
#cc-panel .cc-dexforms .cc-ico{display:none}
#cc-panel .cc-dexforms:has(input:checked) .cc-ico{display:block}
#cc-panel .cc-filterbtn .cc-ico{display:block}
#cc-panel .cc-filterbtn[aria-expanded="true"]{--cc-fill:#363b4d;--cc-hi:#4b5065}
#cc-panel .cc-filterbtn:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-q{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
#cc-panel .cc-qi{--e:transparent;display:grid;grid-template-columns:22px var(--pic) minmax(0,1fr) auto;align-items:center;gap:8px;min-height:48px;padding:4px 8px 4px 4px;background:var(--card2)}
#cc-panel .cc-qi.cc-ri{grid-template-columns:var(--pic) minmax(0,1fr) auto;padding-left:8px}
#cc-panel .cc-ri:has(>.cc-bar){row-gap:4px}
#cc-panel .cc-ri:has(>.cc-bar)>.cc-sp{grid-row:1/3}
#cc-panel .cc-ri>.cc-bar{grid-column:2/-1;margin:0}
#cc-panel .cc-roams{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#cc-panel .cc-roams.cc-long:has(.cc-qadd){grid-template-columns:minmax(0,1fr)}
#cc-panel .cc-roams .cc-qn small{display:block;white-space:nowrap;text-overflow:ellipsis}
#cc-panel .cc-roams .cc-qi{gap:6px;padding:4px}
#cc-panel .cc-place{display:grid;grid-template-columns:48px minmax(0,1fr) auto;align-items:center;gap:8px 10px}
#cc-panel .cc-place>.cc-sp{min-height:var(--pic)}
#cc-panel .cc-place>.cc-sp>img[width]{object-fit:none;object-position:50% 0}
#cc-panel .cc-place>.cc-sub{grid-column:1/-1;margin:0}
#cc-panel .cc-qi.cc-active,#cc-panel .cc-qi.cc-chosen{--e:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-qi.cc-dragging{--e:var(--line2);position:relative;z-index:2;background:var(--card);box-shadow:inset 0 0 0 1px var(--e),0 4px rgba(0,0,0,.5)}
#cc-panel .cc-qi.cc-before{box-shadow:inset 0 2px var(--acc)}
#cc-panel .cc-qi.cc-after{box-shadow:inset 0 -2px var(--acc)}
#cc-panel .cc-qi.cc-left{box-shadow:inset 2px 0 var(--acc)}
#cc-panel .cc-qi.cc-right{box-shadow:inset -2px 0 var(--acc)}
#cc-panel .cc-grip{align-self:stretch;padding:0;border:0;border-radius:2px;background:none;display:flex;align-items:center;justify-content:center;color:var(--faint);cursor:grab;-webkit-user-select:none;user-select:none;touch-action:none}
#cc-panel .cc-qi[data-qi]{grid-template-columns:18px var(--pic) minmax(0,1fr) auto;gap:6px;padding-right:4px}
@media (pointer:coarse){#cc-panel .cc-qi[data-qi]{grid-template-columns:32px var(--pic) minmax(0,1fr) auto}}
#cc-panel .cc-sp{display:flex;align-items:center;justify-content:center}
#cc-panel .cc-qi>.cc-sp{height:38px}
#cc-panel .cc-optlist{margin-top:8px}
#cc-panel .cc-optlist>.cc-seg{margin-bottom:8px}
#cc-panel .cc-optlist>.cc-seg.cc-quiet button{padding:0 4px}
/* A shiny option's three lines, each one line high whatever is on it: what does not fit wraps under it, out of sight, so
   it goes whole and the last in the markup first. The marks' line shows 2px more above and below, for the berries. In
   the third, .cc-ospot runs from the right: its last part, the region, stands at the left and goes before the time's end
   in .cc-oat. */
#cc-panel .cc-optlist .cc-qn>*,#cc-panel :is(.cc-ospot,.cc-oat){display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;height:16px;overflow:hidden}
#cc-panel .cc-optlist .cc-qn>b{height:18px}
#cc-panel .cc-optlist .cc-nm{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-optlist .cc-omarks{height:20px;margin:-2px 0;padding:2px 0}
#cc-panel .cc-omarks>*{flex:none;margin:0}
#cc-panel .cc-optlist .cc-owhere,#cc-panel :is(.cc-ospot,.cc-oat){column-gap:0;min-width:0}
#cc-panel .cc-ospot{flex-direction:row-reverse;justify-content:flex-end}
#cc-panel .cc-owhere span:not(.cc-ospot,.cc-oat){flex:none;display:inline-flex;align-items:center;height:16px;white-space:pre}
#cc-panel .cc-owhere :is(.cc-px,.cc-ico){margin:0}
#cc-panel .cc-owhere .cc-px+.cc-px{margin-left:2px}
#cc-panel .cc-sp img[data-spr],#cc-panel .cc-sug img,#cc-panel .cc-chip img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-qn{min-width:0}
#cc-panel .cc-qn b{display:block;font:var(--name);overflow-wrap:anywhere}
#cc-panel .cc-sdx{display:inline-flex;align-items:center;height:16px;padding:0 6px;border-radius:2px;background:rgba(255,255,255,.07);color:var(--dim);font:var(--quiet);line-height:14px}
#cc-panel .cc-sdx.cc-new{background:rgba(246,196,69,.15);color:var(--acc)}
#cc-panel .cc-qn small{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:16px;color:var(--dim);overflow:hidden}
#cc-panel .cc-qn small.cc-ok{color:var(--good)}
#cc-panel .cc-qn small.cc-hunt{color:var(--acc)}
#cc-panel .cc-qn small.cc-wrap{display:block}
/* One line of whole parts (lineBits), so the rows of a list stand equally tall: what does not fit is on the line below, unseen */
#cc-panel .cc-qn .cc-line,#cc-panel .cc-btname .cc-line,#cc-panel :is(.cc-dexrow:not(.cc-open),.cc-roams) .cc-qn>b{display:block;height:1lh;overflow:hidden}
#cc-panel .cc-line .cc-bit{display:inline-block;max-width:100%;overflow:hidden;white-space:pre;text-overflow:ellipsis;vertical-align:top}
#cc-panel .cc-line .cc-rate{display:inline}
#cc-panel .cc-qn small .cc-ico{vertical-align:-2px;margin-right:2px}
#cc-panel .cc-qn small .cc-px{vertical-align:-3px;margin-right:2px}
#cc-panel .cc-part{display:inline-block;max-width:100%}
#cc-panel .cc-qn .cc-part>:is(.cc-px,.cc-phq,.cc-glyph,.cc-cond){margin:0 0 0 4px}
#cc-panel .cc-cond{display:inline-block;max-width:calc(100% - 4px)}
#cc-panel .cc-cond .cc-glyph{margin-right:2px}
#cc-panel .cc-qn img.cc-phq{width:11px;height:11px;vertical-align:-1px;margin-right:3px}
/* What a name has in brackets, and a roaming legend's region, go whole when they do not fit beside it */
#cc-panel :is(.cc-form,.cc-roams .cc-dim){white-space:nowrap}
#cc-panel .cc-no{display:inline-block;min-width:24px;margin-right:6px;font:var(--quiet);color:var(--faint)}
#cc-panel .cc-nm:has(+.cc-lack){margin-right:4px}
#cc-panel .cc-lack{font:var(--quiet);color:var(--dim);white-space:nowrap}
#cc-panel .cc-own{display:inline-flex;vertical-align:-2px;margin-left:6px;color:var(--good)}
#cc-panel .cc-own.cc-lost{color:var(--faint)}
#cc-panel .cc-dexrow:not(.cc-open) .cc-lost+.cc-lack{display:none}
#cc-panel .cc-gemsp{position:relative}
/* The game's 32px picture of an item has an empty margin (a stone is 14px, a berry 20px): object-fit:none crops that
   and leaves the art dot for dot, where a smaller box alone would squeeze it */
#cc-panel .cc-gem{position:absolute;right:-4px;bottom:-4px;width:16px;height:16px;object-fit:none}
#cc-panel .cc-dexrow.cc-open .cc-qn small:not(.cc-wrap){display:none}
#cc-panel .cc-qx{display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:2px;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-qx:hover{color:var(--bad);background:rgba(255,123,123,.1)}
#cc-panel .cc-radd{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 10px;color:var(--text);white-space:nowrap;cursor:pointer}
#cc-panel .cc-qadd{flex:none;width:32px;padding:0}
#cc-panel .cc-qi .cc-qadd{width:28px;height:28px}
#cc-panel .cc-radd:disabled{opacity:.35;cursor:not-allowed}
#cc-panel .cc-radd.cc-pick{min-width:66px;padding:0 2px}
/* A row's right end: its rate, large over its unit (opened, it stands in the list), then in a column as wide as the
   button the button that adds it or, held, its ball. A row with neither keeps the column, so the figures stand in one */
#cc-panel .cc-end{display:flex;align-items:center;gap:8px}
#cc-panel .cc-qi[data-qi]>.cc-end{gap:2px}
#cc-panel .cc-end>.cc-own{justify-content:center;width:28px;margin:0}
#cc-panel .cc-dexrow .cc-every:last-child{margin-right:36px}
#cc-panel .cc-every{display:grid;justify-items:end;color:var(--dim);white-space:nowrap}
#cc-panel .cc-every>span{height:24px}
#cc-panel .cc-every b{font:var(--title);line-height:22px;color:var(--text)}
#cc-panel .cc-every small{line-height:14px}
#cc-panel .cc-open .cc-every{display:none}
#cc-panel .cc-dexrow{cursor:pointer}
#cc-panel .cc-dexrow:is(:hover,.cc-open){--e:var(--line2)}
#cc-panel .cc-dexmore{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:4px;color:var(--soft);overflow-wrap:anywhere;cursor:auto}
#cc-panel .cc-dexmore .cc-link{margin:2px 0 0 -6px}
/* A source: where it is, then how often it comes or what holds it back, which stays whole and, in an opened row, stands
   at the right while it fits on the line. One that gives no more is faint throughout. */
#cc-panel .cc-from{margin-right:8px;color:var(--soft)}
#cc-panel .cc-rate{display:inline-block;color:var(--dim)}
#cc-panel .cc-ready>.cc-from{color:var(--good)}
#cc-panel .cc-dexmore>span{width:100%}
#cc-panel .cc-dexmore .cc-src{display:flex;flex-wrap:wrap;justify-content:space-between}
#cc-panel .cc-src.cc-gone>*{color:var(--faint)}
#cc-panel .cc-pages{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;color:var(--dim)}
#cc-panel .cc-pages .cc-radd{width:36px;padding:0}
#cc-panel .cc-count{margin-left:8px;font:var(--hero);line-height:24px;color:var(--text)}
#cc-panel .cc-count small{margin-left:2px;font:var(--fig);color:var(--faint)}
#cc-panel .cc-sdgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#cc-panel .cc-sdreg{--e:transparent;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;gap:4px 8px;padding:8px;background:var(--card2);text-align:left;cursor:pointer}
#cc-panel .cc-sdreg:hover{--e:var(--line2)}
#cc-panel .cc-sdreg.cc-sel{--e:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-sdreg b{overflow:hidden;font:var(--name);text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-sdreg i{justify-self:end;font:var(--fig);line-height:18px}
#cc-panel .cc-sdreg>small{justify-self:end;font:var(--words);color:var(--dim)}
#cc-panel .cc-sdn{font:var(--fig);line-height:18px;color:var(--soft)}
#cc-panel .cc-sdn small{margin-left:1px;font:var(--quiet);color:var(--faint)}
#cc-panel .cc-sdbar{grid-column:1/-1;position:relative;height:6px;background:var(--well);overflow:hidden}
#cc-panel .cc-sdbar::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(var(--st) - 2px),var(--card2) calc(var(--st) - 2px) var(--st));clip-path:inset(0 4px 0 0)}
#cc-panel .cc-sdend{display:flex;align-items:center;gap:8px}
#cc-panel .cc-sdgain{font:var(--fig);color:var(--good)}
#cc-panel .cc-q>.cc-offlabel:first-child{margin-top:0}
#cc-panel .cc-q>.cc-offlabel{margin-bottom:4px}
#cc-panel .cc-sdlist>.cc-empty{margin:-4px 0 8px}
#cc-panel .cc-chips{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
#cc-panel .cc-chip{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 8px 0 4px;color:var(--text);cursor:pointer}
#cc-panel .cc-chip:has(>.cc-sp){height:40px;padding-left:8px}
#cc-panel .cc-chip>.cc-ico{color:var(--faint)}
#cc-panel .cc-chip-n{display:inline-grid;place-items:center;min-width:16px;height:16px;margin-left:3px;border-radius:2px;background:var(--line2);font:var(--quiet);line-height:16px}
#cc-panel .cc-rk{display:inline-flex;align-items:center;gap:2px;height:16px;padding:0 6px 0 4px;border-radius:2px;background:rgba(246,196,69,.15);color:var(--acc);font:var(--quiet);line-height:14px}
#cc-panel .cc-rk.cc-rare{padding:0 6px;background:rgba(168,85,247,.2);color:#c084fc}
#cc-panel .cc-rk.cc-scarce{padding:0 6px;background:rgba(244,114,182,.18);color:#f9a8d4}
#cc-panel .cc-rk.cc-form{padding:0 6px;background:rgba(56,189,248,.16);color:#7dd3fc}
#cc-panel .cc-omarks .cc-ico{margin:0}
#cc-panel .cc-omarks>.cc-bi{width:20px;height:20px;margin:-2px;object-fit:none}
#cc-panel .cc-bi.cc-need{opacity:.45;filter:grayscale(1)}
#cc-panel .cc-omarks>.cc-mega{width:16px;height:16px;margin:0;object-fit:fill}
#cc-panel .cc-shown{display:inline-flex;align-items:center;gap:2px;margin-right:6px;color:var(--good)}
#cc-panel .cc-nw{white-space:nowrap}
#cc-panel .cc-seg{--e:var(--line);display:inline-flex;gap:2px;padding:3px;background:var(--well)}
#cc-panel .cc-seg button,#cc-panel .cc-seg .cc-stepseg{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 12px;border:0;border-radius:2px;background:none;color:var(--dim);white-space:nowrap;cursor:pointer}
#cc-panel .cc-seg button:hover,#cc-panel .cc-seg .cc-stepseg:hover{color:var(--text)}
#cc-panel .cc-seg button.cc-sel,#cc-panel .cc-seg .cc-stepseg.cc-sel{--cc-hi:#ffe48f;--cc-lo:#b9862a;background:var(--acc);color:var(--ink);box-shadow:inset 0 2px var(--cc-hi),inset 0 -2px var(--cc-lo)}
#cc-panel .cc-seg.cc-quiet{padding:0;border:0;background:none;box-shadow:none}
#cc-panel .cc-seg.cc-quiet button.cc-sel,#cc-panel .cc-bt .cc-seg button.cc-sel{--cc-hi:#4b5065;--cc-lo:#1a1e2e;background:#363b4d;color:var(--text)}
#cc-panel .cc-seg.cc-wide{display:flex}
#cc-panel .cc-seg.cc-wide button{flex:1 1 0;min-width:0}
#cc-panel .cc-seg.cc-turns{flex-wrap:wrap}
#cc-panel .cc-seg.cc-turns button{flex:1 0 auto;padding:0 8px}
#cc-panel .cc-seg.cc-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#cc-panel .cc-seg.cc-grid2 button{justify-content:flex-start;gap:3px;padding:0 8px}
#cc-panel .cc-turns .cc-tl{flex:1;min-width:0;overflow:hidden;text-align:left}
#cc-panel .cc-turns .cc-ts{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px}
#cc-panel .cc-turns .cc-ts img{width:20px;height:20px;object-fit:none}
#cc-panel :is(.cc-seg,.cc-btviews)+.cc-seg{margin-top:8px}
#cc-panel .cc-views button{height:32px}
#cc-panel .cc-dexbar .cc-seg{flex:none;padding:2px}
#cc-panel .cc-dexbar .cc-seg button{height:28px;padding:0 10px}
#cc-panel .cc-tog+.cc-poprow{margin-top:8px}
#cc-panel .cc-renew+.cc-poprow{margin-top:12px}
#cc-panel .cc-num.cc-pct{width:52px}
#cc-panel .cc-seg.cc-mode button{flex:1 1 0;min-width:max-content;padding:0 4px}
#cc-panel .cc-autocard .cc-btviews .cc-mode button{flex:1 1 auto;padding:0 6px}
#cc-panel .cc-mode button[data-mode="off"].cc-sel{--cc-hi:#4b5065;--cc-lo:#1a1e2e;background:#363b4d;color:var(--text)}
#cc-panel .cc-mode.cc-paused .cc-sel{background:rgba(255,182,72,.12);color:var(--shiny);box-shadow:inset 0 0 0 2px var(--shiny)}
#cc-panel .cc-mode .cc-stepseg{flex:1 1 0;min-width:0;gap:4px;padding:0 4px}
#cc-panel .cc-stepseg span:empty{display:none}
#cc-panel .cc-stepin{--e:var(--line);flex:none;width:20px;height:20px;padding:0;text-align:center;background:rgba(0,0,0,.12);color:inherit;font:var(--fig);line-height:18px;-moz-appearance:textfield;cursor:text}
#cc-panel .cc-stepin::-webkit-outer-spin-button,#cc-panel .cc-stepin::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-stepin:focus{--e:var(--acc);outline:none}
#cc-panel .cc-stepseg.cc-sel .cc-stepin{--e:rgba(26,20,5,.45)}
#cc-panel .cc-stepseg.cc-sel .cc-stepin:focus{--e:var(--ink)}
#cc-panel .cc-num{--e:var(--line);width:40px;height:28px;padding:0 4px;text-align:center;background:var(--well);color:var(--text);font:var(--fig);line-height:18px;-moz-appearance:textfield}
#cc-panel .cc-num::-webkit-outer-spin-button,#cc-panel .cc-num::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-num:focus{--e:var(--acc);outline:none}
#cc-panel .cc-idle{display:grid;gap:8px;margin-top:8px}
#cc-panel .cc-idle>span{color:var(--soft)}
#cc-panel .cc-idle>.cc-seg{margin:0}
#cc-panel .cc-stat{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;line-height:14px;color:var(--dim)}
#cc-panel .cc-tog{--e:transparent;display:flex;align-items:center;gap:8px;width:100%;min-height:40px;padding:4px 8px 4px 12px;background:var(--card2);text-align:left;cursor:pointer}
#cc-panel .cc-tog>span:first-child{flex:1;min-width:0}
#cc-panel .cc-tog:hover{--e:var(--line2)}
#cc-panel .cc-tog.cc-on{--e:var(--gold5);background:rgba(246,196,69,.08)}
#cc-panel .cc-tog+.cc-tog,#cc-panel .cc-sub+.cc-tog,#cc-panel .cc-sec>.cc-poprow+.cc-tog{margin-top:8px}
#cc-panel .cc-ptogs{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
#cc-panel .cc-ptog{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 12px;color:var(--soft);white-space:nowrap;cursor:pointer}
#cc-panel .cc-ptog:disabled{opacity:.45;cursor:not-allowed}
#cc-panel .cc-ptog:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-switch{position:relative;width:38px;height:22px;flex:none}
#cc-panel .cc-switch i{position:absolute;inset:0;border-radius:2px;background:var(--well);box-shadow:inset 0 0 0 2px var(--line2)}
#cc-panel .cc-switch i::after{content:"";position:absolute;top:4px;left:4px;width:14px;height:14px;border-radius:2px;background:var(--dim);transition:transform .08s steps(2)}
#cc-panel .cc-on .cc-switch i{background:var(--acc);box-shadow:inset 0 2px #ffe48f,inset 0 -2px #b9862a}
#cc-panel .cc-on .cc-switch i::after{transform:translateX(16px);background:var(--ink)}
#cc-panel .cc-hero{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px}
#cc-panel .cc-hero>span{color:var(--soft)}
#cc-panel .cc-shsteer{margin-top:12px}
/* The shiny targets: two columns, more on a wider panel, one on a narrow phone. The line that marks where a dragged one goes shows through it */
#cc-panel .cc-shtargets{margin-top:12px}
#cc-panel .cc-shthead{display:flex;align-items:center;justify-content:space-between;color:var(--dim)}
#cc-panel .cc-shpicks{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));margin-top:8px}
#cc-panel .cc-shpicks>.cc-qi{grid-template-columns:var(--pic) minmax(0,1fr) auto;gap:4px;min-height:40px;padding:0 0 0 4px}
#cc-panel .cc-shpicks>.cc-qi:has(>.cc-grip){grid-template-columns:20px var(--pic) minmax(0,1fr) auto}
#cc-panel .cc-shpicks>.cc-qi>b{overflow:hidden;font:var(--name);text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-shpicks .cc-chip-n{margin:0;color:var(--soft)}
#cc-panel .cc-shpicks>.cc-dragging{opacity:.8}
/* A shiny ahead in one line: how far, its berry and when to eat it, its pick; dimmed when nothing in reach is caught */
#cc-panel .cc-shlist{display:grid;grid-template-columns:minmax(96px,auto) 20px minmax(60px,1fr) auto;column-gap:8px}
#cc-panel .cc-qi.cc-shrow{grid-column:1/-1;grid-template-columns:minmax(96px,auto) 20px minmax(60px,1fr) auto;grid-template-columns:subgrid;gap:8px;min-height:32px;padding:3px 12px}
#cc-panel .cc-shlist:has(.cc-picked)>.cc-shrow{min-height:46px}
#cc-panel .cc-shrow>:is(.cc-shk,.cc-shat,.cc-nocatch,.cc-picked){align-self:baseline}
#cc-panel .cc-shk{color:var(--dim);white-space:nowrap}
#cc-panel .cc-shk b{font:var(--title);line-height:24px;color:var(--text)}
#cc-panel .cc-shat small{display:block;font:var(--words);color:var(--dim)}
#cc-panel .cc-shat small.cc-warn{color:var(--acc)}
#cc-panel .cc-shlost,#cc-panel .cc-shlost :is(.cc-shk,.cc-shk b,.cc-shat small){color:var(--faint)}
#cc-panel .cc-shlost .cc-hb{opacity:.45}
#cc-panel .cc-tslot{display:grid;place-items:center;min-height:20px}
#cc-panel .cc-nocatch{justify-self:end;display:grid;place-items:center;min-width:var(--pic);color:var(--faint);white-space:nowrap}
#cc-panel .cc-shlist:has(.cc-picked) .cc-nocatch{height:calc(var(--pic) - 6px)}
#cc-panel .cc-hero .cc-hb,#cc-panel .cc-label .cc-hb,#cc-panel .cc-meta .cc-hb,#cc-panel .cc-shsteer .cc-hb{width:20px;height:20px;margin:-2px 4px -2px 0;object-fit:none;vertical-align:-3px}
#cc-panel .cc-tslot .cc-hb{width:20px;height:20px;object-fit:none}
#cc-panel .cc-picked{justify-self:end;display:grid;grid-template-columns:minmax(0,1fr) var(--pic);align-items:center;gap:8px;height:calc(var(--pic) - 6px);color:var(--good);text-align:right}
#cc-panel .cc-missline{margin-top:8px;color:var(--faint)}
/* Many of them fold away under one line; opened, each reason stands over its names */
#cc-panel .cc-misses{margin:12px 0}
#cc-panel .cc-misses>.cc-foldbtn{width:100%}
#cc-panel .cc-misses>.cc-missline{padding-left:18px;color:var(--dim)}
#cc-panel .cc-missline>b{display:block;font:var(--words);color:var(--soft)}
#cc-panel .cc-missline>b::first-letter{text-transform:uppercase}
#cc-panel .cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:4px}
#cc-panel .cc-cell{--e:transparent;position:relative;height:40px;padding-bottom:2px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--card2)}
#cc-panel .cc-cell img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-cell>img[width]{object-fit:none}
#cc-panel .cc-cell>small{font:var(--quiet);line-height:12px;color:var(--faint)}
#cc-panel .cc-cell.cc-top{--e:rgba(246,196,69,.7);background:rgba(246,196,69,.1)}
#cc-panel .cc-cell.cc-top>small{color:var(--acc)}
#cc-panel .cc-cell.cc-stone{--e:rgba(140,190,255,.5)}
#cc-panel .cc-geogrid>.cc-cell:not(.cc-have)>img{opacity:.45}
#cc-panel .cc-cell.cc-eggcell{height:auto;gap:2px;padding:4px 0 3px;justify-content:flex-end}
#cc-panel :is(.cc-egggrid,.cc-geogrid){grid-template-columns:repeat(8,minmax(0,1fr))}
#cc-panel .cc-grid+.cc-kv{margin-top:8px}
#cc-panel .cc-cellgap{display:flex;align-items:center;justify-content:center;height:40px;color:var(--faint)}
#cc-panel .cc-pqty{height:28px;min-width:56px}
#cc-panel .cc-label .cc-podds{margin-left:auto;height:24px;padding:0 8px}
#cc-panel .cc-pkeeprow{margin-top:8px}
#cc-panel .cc-num.cc-pkeep{width:84px}
#cc-panel .cc-prow{display:flex;align-items:center;gap:8px;min-height:36px;padding:4px 0}
#cc-panel .cc-prow+.cc-prow{border-top:1px solid var(--line)}
#cc-panel .cc-prow>img{flex:none;width:24px;height:24px;object-fit:none}
#cc-panel .cc-prow>.cc-radd{flex:none;height:26px;padding:0 8px}
#cc-panel .cc-prow small>.cc-pill{height:18px;margin-top:2px}
#cc-panel .cc-prow.cc-top .cc-btname b{color:var(--acc)}
#cc-panel .cc-psub{margin:12px 0 4px;color:var(--soft)}
#cc-panel .cc-cell.cc-goal{--e:var(--good);background:rgba(86,210,122,.1)}
#cc-panel .cc-kv img{vertical-align:middle}
#cc-panel .cc-bar{height:6px;margin-top:8px;background:var(--well);overflow:hidden}
#cc-panel .cc-eggno{display:flex;align-items:flex-end;gap:8px;margin-bottom:8px;padding:0 calc(var(--gap) + 1px)}
#cc-panel .cc-et0{background:#f4c430}
#cc-panel .cc-et1{background:#8b7be8}
#cc-panel .cc-et2{background:#45c4d9}
#cc-panel .cc-et3{background:linear-gradient(135deg,#8b7be8 50%,#45c4d9 50%)}
#cc-panel .cc-eggkey{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:8px}
#cc-panel .cc-eggkey span{display:flex;align-items:center;gap:4px;color:var(--dim);white-space:nowrap}
#cc-panel .cc-eggkey i{width:8px;height:8px;border-radius:1px;flex:none}
#cc-panel .cc-eggkey b{display:block;font:var(--title);line-height:20px;margin-top:2px}
#cc-panel .cc-eggmark{position:absolute;top:3px;right:3px;width:6px;height:6px;border-radius:1px}
#cc-panel .cc-cell.cc-eggshiny{--e:var(--shiny);background:rgba(255,182,72,.1)}
#cc-panel .cc-cell.cc-eggfeed{--e:rgba(255,182,72,.38)}
#cc-panel .cc-cell .cc-eggfruit{position:absolute;top:0;left:0;width:16px;height:16px;object-fit:contain}
#cc-panel .cc-ugs{display:flex;flex-direction:column;gap:8px;padding:8px;border-radius:2px;background:var(--card2)}
#cc-panel .cc-ugs+.cc-ugs,#cc-panel .cc-kv+.cc-ugs,#cc-panel .cc-ugs+.cc-kv{margin-top:8px}
#cc-panel .cc-ugs.cc-ugbay{gap:6px}
#cc-panel .cc-ugbay+.cc-ugbay{margin-top:4px}
#cc-panel .cc-ugh{display:flex;align-items:baseline;gap:8px;min-width:0}
#cc-panel .cc-ugh b{flex:none;font:var(--words);color:var(--dim)}
#cc-panel .cc-pic{position:relative;display:inline-flex;flex:none}
#cc-panel .cc-rn{position:absolute;right:-2px;bottom:-3px;color:#ffe066;font:var(--words);line-height:12px;pointer-events:none}
#cc-panel .cc-rn>.cc-ico{display:block}
#cc-panel .cc-shm{position:absolute;left:-3px;top:-3px;width:14px;height:14px;pointer-events:none;filter:drop-shadow(0 0 1px rgba(14,18,28,.95))}
#cc-panel .cc-lentb{position:absolute;left:-3px;bottom:-3px;width:16px;height:16px;pointer-events:none;image-rendering:pixelated;filter:drop-shadow(0 0 1px rgba(14,18,28,.95))}
#cc-panel .cc-ugsp{display:flex;flex:none;gap:5px}
#cc-panel .cc-ugmems{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-columns:repeat(3,round(down,33.33% - 3px,1px));gap:4px}
#cc-panel .cc-ugmem{display:flex;align-items:center;gap:4px;min-width:0}
#cc-panel :is(.cc-ugmem,.cc-uglog) .cc-pic{justify-content:center;align-items:center;width:calc(var(--pic) - 6px);height:calc(var(--pic) - 4px)}
#cc-panel .cc-ugmem>.cc-pic{width:32px;height:36px}
#cc-panel .cc-ugmem .cc-rn{right:0}
#cc-panel .cc-ugmem .cc-shm{left:0;top:-1px;width:11px;height:11px}
#cc-panel .cc-ugmem .cc-lentb{width:13px;height:13px}
#cc-panel .cc-ugmem>span:last-child{flex:1;min-width:0;max-height:32px;overflow:hidden}
#cc-panel .cc-ugmem b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font:var(--name);line-height:16px;text-wrap:balance}
#cc-panel .cc-ugtag b{-webkit-line-clamp:1}
#cc-panel .cc-ugmem small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--quiet);line-height:16px;color:var(--acc)}
#cc-panel .cc-ugmem small.cc-dim{color:var(--dim)}
#cc-panel .cc-ugnm{min-width:0;color:var(--soft)}
#cc-panel .cc-ugnm i{font-style:normal;white-space:nowrap}
#cc-panel .cc-ugd{flex:none;justify-self:end;font:var(--words);white-space:nowrap}
#cc-panel .cc-ugout{opacity:.4}
/* The mining record: a run's three sprites with two lines beside them, what it opens to under both. Its line of geodes
   holds five tiers of two digits and the button, so they are the small ones, each in a place of one width */
#cc-panel .cc-uglog{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:0 8px;padding:4px 0;border-top:1px solid var(--line)}
#cc-panel .cc-ugdays+.cc-uglog{border-top-color:transparent}
#cc-panel .cc-uglog>*{grid-column:1/-1}
#cc-panel .cc-uglog>.cc-ugsp{grid-column:1;gap:2px}
#cc-panel .cc-uglog>.cc-ugsp+div{grid-column:2;display:flex;flex-direction:column;justify-content:center;min-width:0;min-height:42px}
#cc-panel .cc-uglog .cc-pic{width:32px;height:36px}
#cc-panel .cc-uglog .cc-ughd{min-height:18px}
#cc-panel .cc-uglog .cc-ughd>:is(small,.cc-ugm,.cc-ugmore){margin-left:auto}
#cc-panel .cc-uglog>.cc-ugsp+div+.cc-ughd{align-items:flex-start;margin-top:4px}
#cc-panel .cc-uglog .cc-ughd>small{font:var(--quiet)}
#cc-panel .cc-uglog .cc-ugth{margin-right:4px;color:var(--soft)}
#cc-panel .cc-uglog .cc-ugth>i{display:inline-block;width:16px;text-align:center}
/* The day's geodes stand over its other things, column by column, and every button at the right edge */
#cc-panel .cc-uglog>.cc-ugln{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-columns:repeat(6,round(down,14.28%,1px)) minmax(0,1fr);gap:2px 0}
#cc-panel .cc-uglog>.cc-ugln>.cc-uggs{display:contents}
#cc-panel .cc-uglog>.cc-ugln>.cc-ugmore{grid-column:-2;justify-self:end}
#cc-panel .cc-uglog>.cc-ugts{margin-top:4px}
#cc-panel .cc-uglog>.cc-ugsp+div>.cc-ughd{gap:4px}
#cc-panel .cc-uglog>.cc-ugsp+div .cc-uggs{flex-wrap:nowrap;gap:0}
#cc-panel .cc-uglog>.cc-ugsp+div .cc-uggs>.cc-ugi{flex:0 1 42px;gap:0}
#cc-panel .cc-uglog>.cc-ugsp+div .cc-ev{width:20px;height:20px}
#cc-panel .cc-ugn{color:var(--dim)}
#cc-panel .cc-ugy,#cc-panel .cc-ugn.cc-ugy{color:var(--acc)}
#cc-panel .cc-ugl{display:grid;grid-template-columns:repeat(auto-fill,64px);align-items:center;gap:2px 0;min-width:0}
#cc-panel .cc-uggs{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;min-width:0}
#cc-panel .cc-ugts{display:grid;grid-template-columns:repeat(6,minmax(0,1fr)) minmax(0,1fr);grid-template-columns:repeat(6,round(down,14.28%,1px)) minmax(0,1fr);align-items:center;gap:2px 0;min-width:0}
#cc-panel .cc-ugloot{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0}
#cc-panel .cc-ugi{position:relative;display:inline-flex;align-items:center;gap:1px;height:24px;font:var(--quiet);white-space:nowrap}
/* Each icon in the middle of a place of 24, its art brought to the size of the others (evi) */
#cc-panel .cc-ev{display:grid;flex:none;place-items:center;width:24px;height:24px}
#cc-panel .cc-ev>img{max-width:none;image-rendering:pixelated}
#cc-panel .cc-ev>img[src$=".svg"]{width:32px;height:32px;margin:-6px}
#cc-panel .cc-ugi>.cc-shm{left:-3px;top:-2px;width:14px;height:14px}
#cc-panel .cc-ugmore{height:22px;padding:0 6px;border:1px solid var(--line2);background:none;color:var(--soft)}
/* The geodes, and at the line's end the button for all else; it keeps its place when they run on to a second line */
#cc-panel .cc-ugln{display:flex;align-items:flex-start;gap:10px;min-width:0}
#cc-panel .cc-ugln>.cc-ugmore{flex:none;margin:1px 0 1px auto}
#cc-panel .cc-ugi small{font:var(--quiet);color:var(--soft)}
#cc-panel .cc-ugmany>.cc-ev{width:21px}
#cc-panel .cc-ugat{align-items:flex-start;gap:3px;height:auto;font:var(--words);line-height:24px;white-space:normal;color:var(--acc)}
#cc-panel .cc-ugat i{margin-right:-5px;font-style:normal}
#cc-panel .cc-ugm{color:var(--soft);white-space:nowrap}
#cc-panel .cc-ugredo{margin-bottom:8px}
#cc-panel .cc-kv>span small{display:block;font:var(--quiet);line-height:14px;color:var(--dim)}
#cc-panel .cc-uga{padding:8px 0;border-top:1px solid var(--line)}
#cc-panel .cc-ugh+.cc-uga,#cc-panel .cc-ugs>.cc-uga:first-child{border-top:0}
#cc-panel .cc-ugs>.cc-uga:first-child{padding-top:0}
#cc-panel .cc-ugw{display:flex;flex-direction:column;gap:8px;min-width:0}
#cc-panel .cc-ughd{display:flex;align-items:center;gap:8px;min-width:0;min-height:20px}
#cc-panel .cc-ughd b{min-width:0;font:var(--name)}
#cc-panel .cc-ughd .cc-pill{height:18px;padding:0 7px}
#cc-panel .cc-ughd .cc-ugd{margin-left:auto}
#cc-panel .cc-ugbay .cc-ughd{min-height:18px}
#cc-panel .cc-ugsub{display:flex;justify-content:space-between;gap:8px;font:var(--quiet);line-height:16px;color:var(--dim);white-space:nowrap}
#cc-panel .cc-ugsub>:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-ugsub .cc-ugm{margin-left:4px}
#cc-panel .cc-ugth{color:var(--th);color:color-mix(in srgb,var(--th) 75%,#fff);white-space:nowrap}
#cc-panel .cc-ugth i{margin-right:4px;font-style:normal}
#cc-panel .cc-ugodds{display:flex;flex-wrap:wrap;gap:2px 8px}
#cc-panel .cc-ugodd{white-space:nowrap}
#cc-panel .cc-ugnow .cc-ughd>b:first-child{color:var(--acc)}
/* The geodes ahead: every row as high as the tallest. Floors too many for a line go on under themselves, no number cut */
#cc-panel .cc-ugruns{display:grid;grid-auto-rows:1fr}
#cc-panel .cc-ugrun{display:flex;align-items:center;gap:8px;min-width:0;min-height:36px;padding:2px 0}
#cc-panel .cc-ugrun+.cc-ugrun{border-top:1px solid var(--line)}
#cc-panel .cc-ugrun>b{flex:none;width:14px;font:var(--fig)}
#cc-panel .cc-ugrun>div{flex:1;min-width:0}
#cc-panel .cc-ugrun .cc-uggs{column-gap:8px}
#cc-panel .cc-ugrun .cc-ugn{padding-left:4px}
#cc-panel .cc-ugrun>.cc-ugd{font:var(--quiet);line-height:14px;color:var(--dim);text-align:right}
#cc-panel .cc-ugrun>.cc-ugd>small{display:block;font:var(--quiet);line-height:14px;color:var(--soft)}
#cc-panel .cc-ugfoot{display:flex;align-items:center;gap:0 8px;min-width:0}
#cc-panel .cc-ugfoot .cc-ugts{grid-template-columns:repeat(5,minmax(0,1fr)) minmax(0,1fr);grid-template-columns:repeat(5,round(down,16.66%,1px)) minmax(0,1fr)}
#cc-panel .cc-ugact{display:flex;flex:none;flex-direction:column;align-items:flex-end;gap:6px;margin-left:auto;font:var(--quiet);line-height:16px}
#cc-panel .cc-ugact>.cc-radd{height:28px}
#cc-panel .cc-ugdays{margin:0 0 8px}
#cc-panel .cc-uglater{padding-top:8px;border-top:1px solid var(--line)}
#cc-panel .cc-done{display:inline-flex;align-items:center;gap:3px;color:var(--good);white-space:nowrap}
#cc-panel .cc-bt{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:2px;background:var(--card2)}
#cc-panel .cc-bt+.cc-bt{margin-top:8px}
#cc-panel .cc-bth{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-bth>.cc-sp{flex:none;align-items:flex-end;width:var(--pic);height:calc(var(--pic) - 2px)}
#cc-panel .cc-bth>.cc-sp>img:not([data-spr]){align-self:center;width:32px;height:32px}
#cc-panel .cc-bth>.cc-sp>img.cc-bthead{width:var(--pic);height:calc(var(--pic) - 2px);object-fit:none;object-position:50% 0}
#cc-panel .cc-bth>.cc-radd:not(.cc-qadd){padding:0 8px}
#cc-panel .cc-bth>.cc-iconbtn{margin:0 -4px}
#cc-panel .cc-bth>.cc-iconbtn>.cc-ico{width:12px;height:12px}
#cc-panel .cc-bth>.cc-iconbtn:disabled{opacity:.35;cursor:not-allowed}
#cc-panel .cc-bth+.cc-btg{margin-top:2px}
#cc-panel .cc-btname{display:flex;flex:1;flex-direction:column;min-width:0}
#cc-panel .cc-btname b{font:var(--name);overflow-wrap:anywhere}
#cc-panel .cc-btname small{font:var(--words);line-height:16px;color:var(--dim);word-break:keep-all;overflow-wrap:anywhere}
#cc-panel .cc-btbar{display:flex;align-items:center;gap:8px;margin-bottom:10px}
#cc-panel .cc-btbar>.cc-seg,#cc-panel .cc-btbar>.cc-poprow{flex:1;min-width:0}
#cc-panel .cc-btbar>.cc-poprow{justify-content:flex-start}
#cc-panel .cc-btbar>.cc-seg button{padding:0 3px}
#cc-panel .cc-btbar>.cc-radd{flex:none;padding:0 8px}
#cc-panel .cc-btviews{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btviews>.cc-seg{flex:1;min-width:0}
#cc-panel .cc-btviews>.cc-seg button{padding:0 4px}
#cc-panel .cc-btviews>.cc-help{margin:0}
/* The game's type badge is taller than the line, which shows as much more above and below for it */
#cc-panel .cc-btname .cc-line:has(.cc-bttype),#cc-panel .cc-bit:has(.cc-bttype){height:20px;margin:-2px 0;padding:2px 0}
#cc-panel .cc-bttype .type{display:inline-block;min-width:0;margin:-1px 0;padding:1px 6px;vertical-align:top;font:var(--words);line-height:16px}
#cc-panel .cc-btball{display:inline-flex;align-items:center;gap:2px;vertical-align:bottom}
#cc-panel .cc-btball img,#cc-panel .cc-btic{width:20px;height:20px;margin:-2px 0;object-fit:none}
#cc-panel .cc-btic{vertical-align:-5px}
#cc-panel .cc-btbadge{display:inline-grid;place-items:center;margin:-4px 0 -4px 6px;vertical-align:middle}
#cc-panel .cc-draw{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#cc-panel .cc-draw>span{--e:transparent;display:grid;grid-template-columns:var(--pic) minmax(0,1fr);grid-auto-rows:minmax(var(--pic),auto);justify-items:center;align-items:center;gap:6px;min-width:0;padding:3px 6px 3px 2px;border:1px solid var(--e);border-radius:2px;background:var(--card);box-shadow:inset 0 0 0 1px var(--e)}
#cc-panel .cc-draw>span.cc-sel{--e:var(--acc)}
#cc-panel .cc-draw>span.cc-next{--e:var(--dim)}
#cc-panel .cc-draw>span>img{align-self:end}
#cc-panel .cc-draw>span>span{display:flex;flex-direction:column;justify-self:stretch;min-width:0}
#cc-panel .cc-draw b,#cc-panel .cc-draw small{word-break:keep-all;overflow-wrap:anywhere}
#cc-panel .cc-draw b{font:var(--name);line-height:16px}
#cc-panel .cc-draw small{font:var(--words);line-height:14px;color:var(--dim)}
#cc-panel .cc-draw .cc-sel small{color:var(--acc)}
#cc-panel .cc-draw .cc-next small{color:var(--text)}
/* The first column has one width, so the teams of all cards start at one place */
#cc-panel .cc-btg{display:grid;grid-template-columns:minmax(86px,max-content) minmax(0,1fr) minmax(44px,max-content);align-items:center;gap:10px 8px;min-width:0;container-type:inline-size}
#cc-panel .cc-btk{display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;align-items:baseline;gap:2px 4px;min-height:34px;line-height:14px}
#cc-panel .cc-btk>*{grid-column:1/-1}
#cc-panel .cc-btk>.cc-btl{grid-column:1;width:min-content;min-width:100%}
#cc-panel .cc-btk>.cc-btof{grid-area:1/2;font:var(--quiet);line-height:14px;color:var(--dim)}
#cc-panel .cc-bthd{grid-column:1/-1;display:flex;align-items:center;gap:8px;color:var(--soft)}
#cc-panel .cc-bthd::after{content:"";flex:1;height:1px;background:var(--line)}
#cc-panel .cc-btl{color:var(--dim)}
#cc-panel .cc-btp{font:var(--words)}
#cc-panel .cc-btp:not(.cc-btpct){height:24px}
#cc-panel .cc-btp i,#cc-panel .cc-btp.cc-btpct{font:var(--title);line-height:22px}
#cc-panel .cc-btpk .cc-btpct{grid-area:1/1;font:var(--fig);line-height:18px}
#cc-panel .cc-btsky .cc-px,#cc-panel .cc-btsky .cc-glyph{margin:0 2px;vertical-align:-3px}
#cc-panel .cc-btt{font:var(--quiet);line-height:14px;color:var(--dim);white-space:nowrap}
/* Six to a line: on a narrow panel a wide one reaches over its neighbour's empty corner, the badges on top */
#cc-panel .cc-btg .cc-ugsp{flex-wrap:wrap;gap:4px 0;min-width:0;isolation:isolate}
#cc-panel .cc-btg .cc-pic,#cc-panel .cc-btpk>.cc-pic{justify-content:center;align-items:flex-end;width:var(--pic);height:calc(var(--pic) - 8px)}
#cc-panel .cc-btg .cc-ugsp>.cc-pic{flex:0 0 min(var(--pic),calc((100% - 8px)/6));min-width:0}
#cc-panel .cc-btg .cc-ugsp :is(.cc-rn,.cc-shm,.cc-lvb,.cc-lentb){z-index:1}
/* Where levels are told, they take the foot of a narrow sprite: a rank stands at its top there, clear of the next one's
   spark, which begins 3px before it */
#cc-panel .cc-btg .cc-ugsp:has(.cc-lvb) .cc-rn{right:3px;top:2px;bottom:auto}
@container (max-width:290px){#cc-panel .cc-btg .cc-ugsp{max-width:132px}#cc-panel .cc-btg .cc-ugsp>.cc-pic{flex-basis:calc(100%/3)}}
#cc-panel .cc-btg .cc-pic>img:first-child,#cc-panel .cc-btpk>.cc-pic>img:first-child{flex:none;max-width:none}
#cc-panel .cc-btout{opacity:.45}
#cc-panel .cc-btcut{opacity:.35;filter:grayscale(1)}
#cc-panel .cc-btsep{margin-left:8px}
#cc-panel .cc-bte{display:grid;justify-self:end}
#cc-panel .cc-seg button[data-busy]::after{content:"";width:6px;height:6px;border-radius:1px;background:currentColor}
#cc-panel .cc-btg>.cc-bte>[data-bt-which="back"]{max-width:92px;height:auto;min-height:32px;padding:3px 10px;line-height:14px;white-space:normal}
#cc-panel .cc-btc{color:var(--dim)}
#cc-panel .cc-btlo{color:var(--bad)}
#cc-panel .cc-btkeeps{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;min-width:0}
#cc-panel .cc-btkeep{display:inline-flex;align-items:center;gap:4px;min-width:0}
#cc-panel .cc-btw{grid-column:2/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btw>.cc-ugsp,#cc-panel .cc-btw>.cc-btkeeps{flex:1 1 112px}
#cc-panel .cc-btw>.cc-bte{flex:none;margin-left:auto}
#cc-panel .cc-lvb{position:absolute;left:-2px;bottom:-3px;min-width:13px;padding:0 1px 0 2px;border-radius:1px;background:rgba(14,18,28,.9);color:var(--soft);font:var(--words);line-height:13px;text-align:center;pointer-events:none}
#cc-panel .cc-lvb.cc-lvup{color:var(--acc)}
#cc-panel .cc-try,#cc-panel .cc-btcast{margin-top:2px;padding-top:7px;border-top:1px solid var(--line)}
#cc-panel .cc-try{display:flex;flex-direction:column;gap:8px;container-type:inline-size}
#cc-panel .cc-btcast{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;color:var(--dim)}
#cc-panel .cc-btcast>b{font:var(--words)}
#cc-panel .cc-btcast>.cc-help{margin:0}
#cc-panel .cc-btcast>.cc-radd{margin-left:auto}
#cc-panel .cc-btcast>span{flex:0 0 100%}
#cc-panel .cc-btcast.cc-btone{flex-wrap:nowrap;justify-content:space-between}
#cc-panel .cc-btcast.cc-btone>span{flex:0 1 auto}
#cc-panel .cc-btcast i{font:var(--fig);line-height:16px;color:var(--text)}
#cc-panel .cc-tryfold{display:flex;align-items:center;gap:6px}
#cc-panel .cc-tryfold>.cc-help{margin:0}
#cc-panel :is(.cc-tryfold,.cc-misses)>.cc-foldbtn>span{font:var(--name);color:var(--soft)}
#cc-panel .cc-try>.cc-bar{margin:0}
#cc-panel .cc-try>.cc-bar[hidden]{display:block;visibility:hidden}
#cc-panel .cc-tryfigs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(min-content,1fr);gap:8px}
#cc-panel .cc-tryfigs>div{display:flex;flex-direction:column;gap:2px;min-width:0;white-space:nowrap}
#cc-panel .cc-tryfigs small{min-height:14px;font:var(--words);line-height:14px;color:var(--dim)}
#cc-panel .cc-tryfigs b{height:22px;font:var(--words);line-height:22px}
#cc-panel .cc-tryfigs i,#cc-panel .cc-tryfinds b i{font:var(--fig);line-height:18px}
#cc-panel .cc-tryfigs>div:first-child i{font:var(--title);line-height:22px}
#cc-panel .cc-tryfigs small:last-child{display:flex;flex-wrap:wrap;column-gap:6px;font:var(--quiet);line-height:14px;white-space:normal}
#cc-panel .cc-tryfigs em{font-style:normal;color:var(--faint)}
#cc-panel .cc-trybar,#cc-panel .cc-trydoes,#cc-panel .cc-trygrid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
#cc-panel .cc-trym>.cc-pic,#cc-panel .cc-tryfinds .cc-pic{justify-content:center;align-items:flex-end;width:min(var(--pic),100%);height:calc(var(--pic) - 8px)}
#cc-panel .cc-trydoes{margin-top:-4px}
#cc-panel .cc-trydoes>div{display:flex;flex-direction:column;align-items:center;min-height:33px;font:var(--quiet);line-height:14px;white-space:nowrap}
#cc-panel .cc-trydoes i{align-self:flex-start;min-width:2px;height:3px;margin-bottom:2px;background:var(--acc)}
#cc-panel .cc-trydoes b,#cc-panel .cc-trydoes small{font:inherit}
#cc-panel .cc-trydoes small{color:var(--dim)}
#cc-panel .cc-trydoes em{margin-right:2px;font-style:normal}
@container (max-width:300px){#cc-panel .cc-trydoes em{display:block;margin:0;line-height:12px}#cc-panel .cc-trydoes>div{min-height:59px;text-align:center}}
#cc-panel .cc-trym{--e:transparent;position:relative;display:grid;place-items:center;min-width:0;height:50px;padding:0;border:1px solid var(--e);border-radius:2px;background:var(--card);box-shadow:inset 0 0 0 1px var(--e);color:var(--dim);font:inherit;cursor:pointer}
#cc-panel .cc-trym:hover{--e:var(--line2)}
#cc-panel .cc-trym.cc-sel{--e:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-trym.cc-mod::after{content:"";position:absolute;top:4px;right:4px;width:6px;height:6px;border-radius:1px;background:var(--good)}
#cc-panel .cc-trygrid{grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
#cc-panel .cc-trygrid .cc-trym{align-content:center;row-gap:4px;height:auto;min-height:76px;background:var(--card2)}
#cc-panel .cc-trym.cc-new{--e:var(--line);background:none}
#cc-panel .cc-trygrid.cc-tryfull{min-height:476px;align-content:start}
#cc-panel .cc-trym small{max-width:100%;overflow-wrap:anywhere;font:var(--quiet);line-height:12px}
#cc-panel .cc-tryed{--e:var(--line);display:flex;flex-direction:column;gap:8px;padding:8px;border:1px solid var(--e);border-radius:2px;background:var(--card);box-shadow:inset 0 0 0 1px var(--e)}
#cc-panel .cc-tryed .cc-ptogs,#cc-panel .cc-tryed .cc-pages{margin:0}
#cc-panel .cc-trybox{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
#cc-panel .cc-trybox .cc-search{flex:1 1 120px;width:120px;height:32px}
#cc-panel .cc-trybox .cc-radd{flex:none}
#cc-panel .cc-trybox .cc-ptogs{flex:none;gap:4px}
#cc-panel .cc-trybox .cc-ptog{gap:3px;padding:0 5px}
#cc-panel .cc-trybox .cc-spark{width:12px;height:12px}
#cc-panel .cc-trybox select{flex:1 1 76px;width:76px;height:30px;font:var(--words)}
#cc-panel .cc-trybox .cc-search+select{flex:none;width:94px;height:32px}
#cc-panel .cc-tryh{display:flex;align-items:center;gap:6px;min-width:0}
#cc-panel .cc-tryh>b{flex:1;min-width:0;font:var(--name);overflow-wrap:anywhere}
#cc-panel .cc-tryed>small{margin-top:-6px;font:var(--words);color:var(--dim)}
#cc-panel .cc-tryh>.cc-radd{flex:none}
#cc-panel .cc-tryrows{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:6px 8px;color:var(--dim)}
#cc-panel .cc-tryrows .cc-seg{gap:1px}
#cc-panel .cc-tryrows .cc-seg button{gap:2px;padding:0}
#cc-panel .cc-tryrows img{width:16px;height:16px;object-fit:none}
#cc-panel .cc-tryneed,#cc-panel .cc-tryfinds small{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px}
#cc-panel .cc-tryc{display:inline-flex;align-items:center;gap:2px;font:var(--quiet);line-height:16px}
#cc-panel .cc-tryc img{width:16px;height:16px;object-fit:none}
#cc-panel .cc-tryact{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
#cc-panel .cc-tryfinds{display:flex;flex-direction:column;gap:10px;margin:0;padding:0;list-style:none}
/* Each found as tall as the one whose costs take most lines */
#cc-panel .cc-tryfinds:not(.cc-tryplan){display:grid;grid-auto-rows:1fr}
#cc-panel .cc-tryfinds:not(.cc-tryplan) li{align-content:start}
#cc-panel .cc-tryskips{align-items:center}
#cc-panel .cc-tryskips>.cc-chip{height:44px}
#cc-panel .cc-tryskips .cc-sp{width:var(--pic);height:calc(var(--pic) - 8px)}
#cc-panel .cc-tryfinds li{display:grid;grid-template-columns:var(--pic) minmax(0,1fr) max-content 60px 20px;align-items:center;gap:8px}
#cc-panel .cc-tryfinds .cc-btname{word-break:keep-all}
#cc-panel .cc-tryfinds .cc-trytake{grid-area:2/2/auto/-1;margin-top:-4px;color:var(--dim)}
#cc-panel .cc-tryfinds .cc-btk{display:flex;flex-direction:column;justify-content:center;align-items:flex-end}
#cc-panel .cc-tryfinds .cc-btk>b{font:var(--words)}
#cc-panel .cc-tryfinds .cc-radd{padding:0}
#cc-panel .cc-tryfinds .cc-qx{margin:0 -6px}
#cc-panel .cc-tryfinds.cc-tryplan li{grid-template-columns:var(--pic) minmax(0,1fr) fit-content(58%) 20px;row-gap:2px}
#cc-panel .cc-tryplan .cc-sp{grid-area:1/1/3/2;align-self:start}
#cc-panel .cc-tryplan li:not(:has(.cc-trytake))>.cc-sp{grid-row:1/2}
#cc-panel .cc-tryplan .cc-pic{height:calc(var(--pic) - 4px)}
#cc-panel .cc-tryplan .cc-qx{grid-area:1/4/3/5}
#cc-panel .cc-tryfinds.cc-tryplan .cc-trytake{grid-area:2/2/3/4;margin-top:0}
#cc-panel .cc-tryfinds.cc-tryplan .cc-btk{flex-flow:row wrap;justify-content:flex-end;align-items:baseline;gap:0 6px;min-height:0}
#cc-panel .cc-tryplan .cc-btk:last-child{grid-column:3/-1}
#cc-panel .cc-tryfinds.cc-tryplan .cc-tryall{grid-template-columns:minmax(0,1fr) 60px;padding-bottom:6px;border-bottom:1px solid var(--line)}
/* Narrow, what one brings goes under its name, with Try beside it */
@container (max-width:300px){
#cc-panel .cc-trygrid{grid-template-columns:repeat(3,minmax(0,1fr))}
#cc-panel .cc-trygrid.cc-tryfull{min-height:636px}
#cc-panel .cc-tryrows{grid-template-columns:minmax(0,1fr);gap:4px}
#cc-panel .cc-tryfinds li{grid-template-columns:var(--pic) minmax(0,1fr) 60px 20px;row-gap:4px}
#cc-panel .cc-tryfinds .cc-sp{grid-area:1/1/4/2}
#cc-panel .cc-tryfinds .cc-btname{grid-area:1/2/2/4}
#cc-panel .cc-tryfinds .cc-qx{grid-area:1/4}
#cc-panel .cc-tryfinds .cc-btk{grid-area:2/2;align-items:flex-start}
#cc-panel .cc-tryfinds .cc-radd{grid-area:2/3/3/5}
#cc-panel .cc-tryfinds .cc-trytake,#cc-panel .cc-tryfinds.cc-tryplan .cc-trytake{grid-area:3/2/4/5;margin-top:0}
#cc-panel .cc-tryfinds.cc-tryplan li{grid-template-columns:var(--pic) minmax(0,1fr) 60px 20px;align-items:start}
#cc-panel .cc-tryfinds.cc-tryplan .cc-btk{grid-area:2/2/3/4;justify-content:flex-start}
#cc-panel .cc-tryplan .cc-qx{grid-area:1/4/3/5}
#cc-panel .cc-tryplan li:not(:has(.cc-trytake))>.cc-sp{grid-row:1/3}
#cc-panel .cc-tryfinds.cc-tryplan .cc-tryall{grid-template-columns:minmax(0,1fr) 60px}
#cc-panel .cc-tryplan .cc-tryall>*{grid-area:auto}
}
#cc-panel .cc-btsec{display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--line)}
#cc-panel .cc-btsh{color:var(--soft)}
#cc-panel .cc-btpk{display:grid;grid-template-columns:var(--pic) minmax(0,1fr) max-content;align-items:center;gap:6px 10px}
#cc-panel .cc-btpn{display:flex;flex-direction:column;min-width:0}
#cc-panel .cc-btpn b{display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px;min-width:0;font:var(--name)}
#cc-panel .cc-btpn small{font:var(--words);line-height:16px;color:var(--dim)}
#cc-panel .cc-pv+.cc-pv{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
#cc-panel .cc-pvh{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:8px;min-width:0;margin-bottom:2px}
#cc-panel .cc-pvh b{flex:none;font:var(--name)}
#cc-panel .cc-pvh small{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--words);color:var(--dim)}
#cc-panel .cc-pvr{display:grid;grid-template-columns:64px minmax(0,1fr);align-items:center;gap:8px;margin-top:4px}
#cc-panel .cc-pvs{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0}
#cc-panel .cc-pvm{display:inline-flex;align-items:center;gap:3px}
#cc-panel .cc-pvm small{font:var(--quiet);color:var(--dim);white-space:nowrap}
#cc-panel .cc-label>.cc-wallet:first-child{font:var(--words);color:var(--soft)}
#cc-panel .cc-bets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#cc-panel .cc-bet{--e:transparent;display:flex;flex-direction:column;gap:4px;padding:8px;background:var(--card2)}
#cc-panel .cc-bet.cc-poor .cc-jsym,#cc-panel .cc-bet.cc-poor .cc-jbar,#cc-panel .cc-bet.cc-poor .cc-j7,#cc-panel .cc-btab tr.cc-poor .cc-jsym{opacity:.55}
#cc-panel .cc-bet.cc-poor b,#cc-panel .cc-btab tr.cc-poor>*{color:var(--faint)}
#cc-panel .cc-bet.cc-top{--e:rgba(246,196,69,.7);background:rgba(246,196,69,.1)}
#cc-panel .cc-bet-h{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:4px}
#cc-panel .cc-bet-h b{font:var(--title);color:var(--acc)}
#cc-panel .cc-bet-h span{min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--dim);white-space:nowrap}
#cc-panel .cc-jack{display:flex;flex-wrap:wrap;align-items:center;gap:4px;white-space:nowrap}
#cc-panel .cc-jack b{margin-left:auto;font:var(--fig);line-height:18px;color:var(--text)}
#cc-panel .cc-jack b.cc-okc{color:var(--good)}
#cc-panel .cc-jack b.cc-dim{color:var(--faint)}
#cc-panel .cc-jack small{font:var(--words);color:var(--faint)}
#cc-panel .cc-jack i{order:1;flex-basis:100%;margin-top:-2px;font:var(--words);line-height:14px;color:var(--acc)}
#cc-panel .cc-j7{font:var(--fig);line-height:18px;color:#ff5d5d;letter-spacing:1px}
#cc-panel .cc-jbar{display:inline-block;padding:0 3px 0 4px;border-radius:1px;background:#e8ecf8;color:#151a28;font:var(--fig);line-height:14px}
#cc-panel .cc-jsm{color:var(--soft)}
#cc-panel .cc-jsym{display:inline-flex;align-items:center;gap:1px;height:18px}
#cc-panel .cc-jsym img{display:block}
#cc-panel .cc-jsym>img[width]{width:20px;height:22px;margin:-2px 0;object-fit:none}
#cc-panel .cc-btab .cc-jsym{margin-right:4px;vertical-align:top}
#cc-panel .cc-bet-f{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 8px;margin-top:4px;padding-top:8px;border-top:1px solid var(--line);color:var(--dim);white-space:nowrap}
#cc-panel .cc-bet-f>:nth-child(even){overflow:hidden;text-align:right;text-overflow:ellipsis}
#cc-panel .cc-bet-f>b{font:var(--words);color:var(--text)}
#cc-panel .cc-btab,#cc-panel .cc-btab-cost{display:none}
#cc-panel .cc-btab{width:100%;border-spacing:0}
#cc-panel .cc-btab th,#cc-panel .cc-btab td{padding:6px 2px;text-align:right;white-space:nowrap;border-top:1px solid var(--line);font:var(--fig);line-height:18px;color:var(--text)}
#cc-panel .cc-btab thead th{padding:0 2px 6px;border-top:0;font:var(--words);color:var(--dim)}
#cc-panel .cc-btab tbody th{padding-left:6px;text-align:left;color:var(--acc)}
#cc-panel .cc-btab td.cc-okc{color:var(--good)}
#cc-panel .cc-btab td.cc-dim{color:var(--faint)}
#cc-panel .cc-btab td i{margin-left:3px;font:var(--quiet);color:var(--acc)}
#cc-panel .cc-btab td:nth-last-child(-n+2){font:var(--quiet);color:var(--dim)}
#cc-panel .cc-btab tr.cc-top>*{background:rgba(246,196,69,.1)}
#cc-panel .cc-btab tr.cc-top>th{box-shadow:inset 2px 0 0 rgba(246,196,69,.75)}
/* Centred by its margins: a transform by half its width would blur the type. Its frame is shadows: a gold line, an outline around it, and a hard shadow */
#cc-toast{position:fixed;left:0;right:0;top:18px;z-index:100000;width:fit-content;max-width:min(480px,calc(100vw - 24px));box-sizing:border-box;margin:0 auto;transform:translateY(-12px);opacity:0;pointer-events:none;padding:9px 16px;background:#171c2b;color:#eef1f8;font:var(--words);font-synthesis:none;text-autospace:normal;box-shadow:0 -2px #f6c445,0 2px #f6c445,-2px 0 #f6c445,2px 0 #f6c445,-2px -2px #1b1b22,2px -2px #1b1b22,-2px 2px #1b1b22,2px 2px #1b1b22,0 -4px #1b1b22,0 4px #1b1b22,-4px 0 #1b1b22,4px 0 #1b1b22,4px 8px rgba(0,0,0,.5);visibility:hidden;transition:opacity .2s,transform .2s,visibility 0s .2s}
#cc-toast.cc-show{opacity:1;transform:none;visibility:visible;transition:opacity .2s,transform .2s}
#cc-toast.cc-undo{display:flex;align-items:center;gap:16px;padding:6px 10px 8px 16px}
#cc-toast.cc-show button{pointer-events:auto}
#cc-toast button{--cc-fill:#252a3d;position:relative;flex:none;height:32px;padding:0 14px 2px;color:#f6c445;font:inherit}
#cc-toast button:hover{--cc-fill:#363b4d}
#cc-toast button:focus-visible{outline:2px solid #f6c445;outline-offset:1px}
.dexcard .cc-dexadd{position:relative;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;color:var(--text,#eef1f8);font:700 var(--fs-caption,16px)/1 var(--font,system-ui,sans-serif);letter-spacing:.02em;text-transform:uppercase;text-shadow:none;white-space:nowrap}
.dexcard .cc-dexadd svg{width:12px;height:10px;fill:currentColor;shape-rendering:crispEdges}
.dexcard .cc-dexadd.cc-in{color:var(--yellow-text,#ffcb05)}
.gt-modal .cc-gt{color:var(--text-2,#c3c9d8);font-size:var(--fs-sm,18px);line-height:1.35}
.gt-modal .cc-gt-h{display:flex;align-items:center;gap:var(--s2,8px);margin:var(--s4,16px) 0 var(--s2,8px);font:inherit;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb);text-transform:uppercase;letter-spacing:.06em}
.gt-modal .cc-gt-rec{display:flex;align-items:center;gap:var(--s3,12px);padding:var(--s2,8px) var(--s3,12px);border-radius:var(--r-sm,10px);background:var(--sunken,#10131f)}
.gt-modal .cc-gt-rec>img{flex:0 0 auto;width:32px;height:32px;image-rendering:pixelated}
.gt-modal .cc-gt-rec span{white-space:nowrap}
.gt-modal .cc-gt-rec b{color:var(--text,#eef1f8);font-weight:400}
.gt-modal .cc-gt-rec small{display:block;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb)}
.gt-modal .cc-gt .cc-up{color:var(--green,#4cc96a)}
.gt-modal .cc-gt .cc-dn{color:var(--danger-text,#ff8a8a)}
.gt-modal .cc-gt .cc-gt-warn{color:var(--yellow-text,#ffcb05)}
.gt-modal .cc-gt-ds{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--s2,8px);margin-top:var(--s2,8px)}
.gt-modal .cc-gt-d{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;padding:10px 2px 6px;border:2px solid transparent;border-radius:var(--r-sm,10px);background:var(--panel-2,#252a3d);font-size:var(--fs-micro,14px);line-height:1.2;white-space:nowrap;overflow:hidden}
.gt-modal .cc-gt-d .n{position:absolute;top:4px;left:6px;font-family:var(--font-pixel,inherit);color:var(--muted,#9aa3bb)}
.gt-modal .cc-gt-d img{width:32px;height:32px;image-rendering:pixelated}
.gt-modal .cc-gt-d small{font-size:inherit}
.gt-modal .cc-gt-d.cc-hate{border-color:var(--green,#4cc96a)}
.gt-modal .cc-gt-d.cc-both{border-color:var(--yellow,#ffcb05);background:var(--panel-3,#2e3550)}
.gt-modal .cc-gt-sum,.gt-modal .cc-gt-note{margin:var(--s2,8px) 0 0;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb);text-align:center}
.gt-modal .cc-gt-sum span{white-space:nowrap}
.gt-modal .cc-gt-sum i{display:inline-block;width:10px;height:10px;box-sizing:border-box;margin-right:4px;border:2px solid var(--green,#4cc96a);vertical-align:-1px}
.gt-modal .cc-gt-sum i.cc-best{border-color:var(--yellow,#ffcb05)}
.cmax-modal .cc-cm{margin-top:var(--s3,12px);padding:var(--s2,8px) var(--s3,12px) var(--s3,12px);border:2px solid var(--line,#333b55);border-radius:var(--r-sm,10px);background:var(--panel-2,#252a3d);color:var(--text,#eef1f8);font-size:var(--fs-sm,18px);line-height:1.35}
.cmax-modal .cc-cm-h{display:flex;align-items:center;gap:var(--s2,8px)}
.cmax-modal .cc-cm-h b{font-weight:600}
.cmax-modal .cc-cm .cc-def{margin-left:auto;font-size:var(--fs-caption,16px);color:var(--yellow-text,#ffcb05);white-space:nowrap}
.cmax-modal .cc-cm small{display:block;min-height:2.7em;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb)}
.cmax-modal .cc-cm img{flex:none;width:24px;height:24px;object-fit:none;image-rendering:pixelated}
.cmax-modal .cc-cm small img{width:20px;height:20px;vertical-align:-4px}
.cmax-modal .cc-cm-r{display:flex;align-items:center;gap:var(--s2,8px);margin:10px 0}
.cmax-modal .cc-cm-r[hidden]{display:none}
.cmax-modal .cc-cm-t{position:relative;flex:1;height:20px}
.cmax-modal .cc-cm-t>span{position:absolute;inset:2px 0;background:#5a3c17;box-shadow:0 -2px var(--ink,#1b1b22),0 2px var(--ink,#1b1b22),-2px 0 var(--ink,#1b1b22),2px 0 var(--ink,#1b1b22);overflow:hidden}
.cmax-modal .cc-cm-t i{position:absolute;top:0;bottom:0}
.cmax-modal .cc-cm-t .cc-rare{left:var(--cc-lo);right:0;background:#2f55d4}
.cmax-modal .cc-cm-t .cc-pick{left:var(--cc-lo);right:calc(100% - var(--cc-hi));background:repeating-linear-gradient(-45deg,#2f55d4 0 6px,#5a3c17 6px 12px)}
.cmax-modal .cc-cm-t .cc-best{left:var(--cc-best);width:4px;margin-left:-2px;background:var(--yellow,#ffcb05)}
.cmax-modal .cc-cm-t .cc-at{top:-4px;bottom:-4px;left:var(--cc-at);width:8px;margin-left:-4px;background:linear-gradient(#fff 0 0) 0 0/100% calc(100% - 4px) no-repeat #9aa3bb;box-shadow:0 -2px var(--ink,#1b1b22),0 2px var(--ink,#1b1b22),-2px 0 var(--ink,#1b1b22),2px 0 var(--ink,#1b1b22);pointer-events:none}
.cmax-modal .cc-cm-t input{position:absolute;inset:-10px -5px;width:calc(100% + 10px);height:40px;margin:0;opacity:0;cursor:pointer;-webkit-appearance:none;appearance:none}
.cmax-modal .cc-cm-t input::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:40px}
.cmax-modal .cc-cm-t input::-moz-range-thumb{width:10px;height:40px;border:0}
.cmax-modal .cc-cm-t input:focus-visible+.cc-at{outline:2px solid var(--yellow,#ffcb05);outline-offset:2px}
.ot-mybox>.ot-link.mini:has(>.cc-ot){padding-bottom:46px}
.ot-link>.cc-ot{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:var(--fs-caption,16px);line-height:1.35;color:var(--muted,#9aa3bb)}
.ot-link .cc-ot-done{color:var(--green,#4cc96a)}
.ot-dlg .cc-otp b{color:var(--yellow-text,#ffcb05)}
.ot-dlg .cc-otp b small{color:var(--muted,#9aa3bb)}
.ti-menu>.cc-cast{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;align-content:center;column-gap:var(--s3,12px);box-sizing:border-box;min-height:96px;padding:var(--s3,12px) var(--s4,16px);border-radius:var(--r-sm,10px);background:var(--panel,#1b2033);font-size:var(--fs-sm,18px);line-height:1.3;color:var(--muted,#9aa3bb)}
.px .ti-menu>.cc-cast{border-radius:0;clip-path:var(--r3o)}
.cc-cast>*{grid-column:2}
.cc-cast>img{grid-area:1/1/span 6;justify-self:center;min-width:56px;object-fit:none;object-position:50% 0;image-rendering:pixelated}
.cc-cast>img[data-spr]{object-fit:contain}
.cc-cast>b{font-size:var(--fs-body,20px);color:var(--text,#fff)}
.cc-cast>small{font-size:var(--fs-caption,16px);font-variant-numeric:tabular-nums}
.cc-cast em{font-style:normal;font-size:var(--fs-body,20px);line-height:1}
.cc-cast>b em{font-size:var(--fs-title-sm,24px)}
.cc-cast.cc-wait>b{color:var(--yellow-text,#ffcb05)}
.cc-cast.cc-now>b{color:var(--green,#4cc96a)}
.ot>.cc-mkt{padding:8px}
.cc-mkt>div{display:flex;flex-wrap:wrap;align-items:center;gap:3px;box-sizing:border-box;width:fit-content;max-width:100%;margin:auto;padding:4px 6px;border:1px solid rgba(255,255,255,.12);border-radius:15px;background:#0c0e1699;color:#fff}
.cc-mkt span{display:flex;align-items:center}
.cc-mknow{gap:7px;margin:0 7px 0 5px}
.cc-mknow b{font-size:var(--fs-sm,16px);font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.cc-mkh{flex-direction:column;justify-content:center;gap:3px;box-sizing:border-box;min-width:38px;height:36px;padding:0 4px;border-radius:7px;background:#ffffff1f}
.cc-mkh b{font-size:11px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.cc-mkh.m0{background:#ffffff0f}
.cc-mkh.m0 b{color:var(--muted,#9aa3bb)}
.cc-mkh.m2{background:#2f8fe08c}
.cc-mkh.m3{background:#e0a02ca6}
.cc-mkt i{display:flex;align-items:flex-end;gap:1px;height:13px}
.cc-mkt u{width:3px;height:4px;background:#ffffff38}
.cc-mkt u:nth-child(2){height:7px}
.cc-mkt u:nth-child(3){height:10px}
.cc-mkt u:nth-child(4){height:13px}
.cc-mkt .m0 u:nth-child(1),.cc-mkt .m1 u:nth-child(-n+2),.cc-mkt .m2 u:nth-child(-n+3),.cc-mkt .m3 u{background:#fff}
.cc-mkt .cc-mknow.m2 u:nth-child(-n+3){background:#6cbcff}
.cc-mkt .cc-mknow.m3 u{background:#ffcb05}
/* Phones: a sheet above the game's bottom bar, moved up by its grabber or head (--cc-lift) and sized by its bottom edge; two thirds of the screen high or tall (.cc-full); tabs show only the open one's name. The route strip reaches a little past the text, its steps' touch areas out to their neighbours' */
@media ${PHONE}{
#cc-btn{right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px));width:40px;height:40px}
#cc-btn>img,#cc-panel .cc-logo{width:24px;height:24px}
#cc-panel{--pic:36px;--title:400 20px/24px "CC Title",system-ui,sans-serif}
#cc-panel :is(.cc-statei,.cc-tabi,.cc-tico){width:26px;height:26px}
#cc-panel .cc-shm{width:11px;height:11px}
#cc-panel .cc-lentb{width:13px;height:13px}
#cc-panel .cc-bth>.cc-sp>img.cc-bthead{width:44px;height:42px;margin:-4px;scale:.8}
#cc-panel .cc-ugi>.cc-ev{width:20px;height:20px}
#cc-panel .cc-ev>img[src$=".svg"]{width:26px;height:26px;margin:-4px}
#cc-panel .cc-ugat>.cc-ev{margin-top:2px}
#cc-panel{left:8px!important;right:8px!important;top:auto!important;bottom:calc(84px + env(safe-area-inset-bottom,0px) + var(--cc-lift,0px))!important;width:auto;height:68vh;height:68dvh;max-height:calc(100vh - 100px - var(--cc-lift,0px));max-height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px) - var(--cc-lift,0px));--gap:8px;transition:height .2s ease,bottom .2s ease}
#cc-panel.cc-full{height:calc(100vh - 100px);height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px))}
#cc-panel.cc-drag{transition:none}
#cc-panel .cc-updchip::before{display:none}
#cc-panel .cc-qbadge{top:-5px;right:-8px;min-width:12px;height:14px;padding:0 3px;font-size:14px;line-height:14px}
#cc-panel .cc-btbar>.cc-seg button{padding:0 1px}
#cc-panel .cc-btg{grid-template-columns:minmax(78px,max-content) minmax(0,1fr) minmax(44px,max-content);column-gap:6px}
#cc-panel .cc-btab .cc-jsym>img+img{display:none}
#cc-panel .cc-btab th+th,#cc-panel .cc-btab td{padding-left:8px}
#cc-panel .cc-grab{display:flex}
#cc-panel .cc-resize{position:relative;left:auto;right:auto;bottom:auto;flex:none;height:18px}
#cc-panel .cc-resize::after{bottom:7px;opacity:1}
#cc-panel .cc-head{height:38px;cursor:default}
#cc-panel .cc-tabs{display:flex;gap:4px;padding:0 6px 5px}
#cc-panel .cc-tabs button{flex:1 1 0;flex-direction:row;gap:6px;height:44px}
#cc-panel .cc-tabs button>span:last-child{display:none}
#cc-panel .cc-tabs button.cc-sel{flex:none;gap:10px;padding:0 6px}
#cc-panel .cc-tabs button.cc-sel>span:last-child{display:block}
#cc-panel .cc-renew{flex-wrap:wrap;gap:5px}
#cc-panel .cc-routes{margin:0 -4px}
#cc-panel .cc-route{margin-top:14px}
#cc-panel .cc-n::before{content:"";position:absolute;inset:-5px -1.5px}
#cc-panel .cc-btviews{gap:4px}
#cc-panel .cc-btviews .cc-seg button{padding:0 1px}
#cc-panel .cc-power{height:32px;padding:0 8px}
#cc-panel .cc-statebar[data-state="good"] .cc-power{gap:0;width:36px;padding:0;font-size:0}
#cc-panel .cc-seg.cc-mode :is(button,.cc-stepseg){flex:1 1 auto;height:34px}
#cc-panel .cc-pop{top:56px;max-height:calc(100% - 64px)}
#cc-panel .cc-trybox .cc-search{order:-2}
#cc-panel .cc-trybox .cc-radd{order:-1}
#cc-panel .cc-trybox .cc-ptogs{order:1;flex:1 0 100%;gap:6px}
#cc-panel .cc-trybox .cc-ptog{padding:0 12px}
#cc-panel .cc-trybox select,#cc-panel .cc-trybox .cc-search+select{order:2;flex:1 1 0;width:0;height:34px}
#cc-panel .cc-bets{display:none}
#cc-panel .cc-btab{display:table}
#cc-panel .cc-btab-cost{display:inline}
/* Of three stages, the one between is left out when it fills nothing: the last, which does, needs its room */
#cc-panel .cc-dexrow .cc-line>.cc-bit:nth-child(2):nth-last-child(2):has(>.cc-dim){display:none}
#cc-panel .cc-ugmems{grid-template-columns:repeat(3,round(down,33.33% - 1px,1px));gap:2px}
#cc-panel .cc-ugmem{gap:3px}
#cc-panel .cc-ugmem>.cc-pic{width:28px;height:32px}
#cc-panel .cc-uglog .cc-pic{width:28px;height:32px}
#cc-panel .cc-uglog>.cc-ugsp+div .cc-uggs>.cc-ugi{flex-basis:40px}
#cc-toast.cc-undo{top:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px))}
.dexcard .dc-head:has(.cc-dexadd){flex-wrap:wrap;row-gap:6px}
}
/* A narrow phone: one roaming legendary to a row, with a queue button or a long place name */
@media (max-width:380px){
#cc-panel .cc-roams:is(.cc-long,:has(.cc-qadd)){grid-template-columns:minmax(0,1fr)}
#cc-panel .cc-tile{gap:4px;padding:8px 2px 8px 4px}
#cc-panel .cc-tv{column-gap:4px}
}
/* A low window, as a phone on its side: the panel takes its height, over the button, and the status one line, so the lists under the search keep a place */
@media (min-width:641px) and (max-height:430px){
#cc-panel{bottom:8px;max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px)}
#cc-panel .cc-stat{-webkit-line-clamp:1}
}
/* A finger's targets: 32px at least, small ones by an unseen margin around what is drawn, inside the space next to them */
@media (pointer:coarse){
/* A finger's scrollbar lies over the page and takes no room */
#cc-panel .cc-body{padding-right:var(--gap)}
/* iOS zooms the page into a field set smaller than 16px */
#cc-panel .cc-search,#cc-panel :is(.cc-dextop,.cc-trybox) select{font-size:16px}
#cc-panel .cc-dexbar .cc-seg button{position:relative}
#cc-panel .cc-dexbar .cc-seg button::after{content:"";position:absolute;inset:-3px 0}
#cc-panel .cc-seg button,#cc-panel .cc-seg .cc-stepseg,#cc-panel .cc-mode button,#cc-panel .cc-mode .cc-stepseg{height:34px}
#cc-panel .cc-stepseg .cc-stepin{width:32px;height:32px}
#cc-panel .cc-help{position:relative;width:32px;height:32px}
#cc-panel .cc-help::after{content:"";position:absolute;inset:-4px}
#cc-panel .cc-btviews>.cc-help::after{right:-2px}
#cc-panel .cc-num,#cc-panel .cc-ptog,#cc-panel .cc-pqty,#cc-panel .cc-prow>.cc-radd,#cc-panel .cc-label .cc-podds,#cc-panel .cc-ugact>.cc-radd{height:32px}
#cc-panel .cc-qi .cc-qadd{width:32px;height:32px}
#cc-panel .cc-shpicks .cc-grip{position:relative}
#cc-panel .cc-shpicks .cc-grip::after{content:"";position:absolute;inset:0 -8px 0 -4px}
#cc-panel .cc-end>.cc-own{width:32px}
#cc-panel .cc-dexrow .cc-every:last-child{margin-right:40px}
#cc-panel .cc-renew>button{flex-basis:34px;height:34px}
#cc-panel .cc-link,#cc-panel .cc-foldbtn,#cc-panel .cc-updchip,#cc-panel .cc-grab{position:relative}
#cc-panel .cc-link::after{content:"";position:absolute;inset:-4px -2px}
#cc-panel .cc-foldbtn::after{content:"";position:absolute;inset:-8px -2px}
#cc-panel .cc-updchip::after{content:"";position:absolute;inset:-5px 0}
#cc-panel .cc-grab::after{content:"";position:absolute;top:0;left:50%;width:120px;height:32px;margin-left:-60px}
.dexcard .cc-dexadd{min-height:32px}
}
@media (prefers-reduced-motion:reduce){#cc-panel,#cc-panel *,#cc-toast{transition:none!important}}
`;

