  // The game's own breakpoint: below it, its menu becomes a bar along the bottom
  const PHONE = '(max-width: 640px)';
  const CSS = `
#cc-btn{position:fixed;right:76px;bottom:18px;z-index:99998;width:48px;height:48px;padding:0;border-radius:14px;border:1px solid #2c3450;background:linear-gradient(180deg,#1d2335,#131826);cursor:pointer;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.45);touch-action:none;user-select:none}
#cc-btn:hover{border-color:#f6c445}
#cc-btn:focus-visible{outline:2px solid #f6c445;outline-offset:2px}
#cc-btn>img{width:32px;height:32px;image-rendering:pixelated}
#cc-btn.cc-on::after{content:"";position:absolute;top:-4px;right:-4px;width:11px;height:11px;border-radius:50%;background:#56d27a;border:2px solid #0f1320;box-shadow:0 0 8px rgba(86,210,122,.6)}
#cc-panel{--bg:#0e121c;--head:#121726;--card:#161b29;--card2:#1e2436;--line:#262d44;--line2:#363f5f;--text:#eef1f8;--soft:#c9cfe2;--dim:#9aa4bc;--faint:#8d98b3;--acc:#f6c445;--ink:#1a1405;--good:#56d27a;--shiny:#ffb648;--bad:#ff7b7b;position:fixed;right:76px;bottom:76px;z-index:99999;width:400px;height:600px;max-height:calc(100vh - 96px);overflow:hidden;display:none;flex-direction:column;background:var(--bg);color:var(--text);border:1px solid var(--line2);border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.55);font:13px/1.45 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-align:left;text-autospace:normal}
#cc-panel.cc-open{display:flex}
#cc-panel *{box-sizing:border-box}
#cc-panel img{image-rendering:pixelated}
#cc-panel button{font:inherit;color:inherit}
#cc-panel button:focus-visible,#cc-panel select:focus-visible,#cc-panel input:focus-visible,#cc-panel .cc-stepseg:focus-visible,#cc-panel .cc-dexrow:focus-visible,#cc-panel .cc-n:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel [hidden]{display:none!important}
#cc-panel .cc-ico{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#cc-panel .cc-px{flex:none}
#cc-panel .cc-spark{width:14px;height:14px;flex:none;vertical-align:-2px}
#cc-panel .cc-glyph{font-size:14px;line-height:1}
#cc-panel .cc-head,#cc-panel .cc-status,#cc-panel .cc-tabs,#cc-panel .cc-qtop,#cc-panel .cc-dextop{flex:none}
#cc-panel .cc-status{padding:0 8px 8px;background:var(--head)}
#cc-panel .cc-statebar{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 8px;background:var(--card);border:1px solid rgba(255,255,255,.04);border-radius:12px}
#cc-panel .cc-state{flex:1;display:flex;align-items:center;gap:10px;min-width:0;padding:2px 4px 2px 2px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
#cc-panel .cc-state:hover{background:rgba(255,255,255,.04)}
#cc-panel .cc-statei{position:relative;display:grid;place-items:center;flex:none;width:32px;height:32px}
#cc-panel .cc-statei .cc-dot{position:absolute;right:-2px;bottom:-2px;width:10px;height:10px;border:2px solid var(--card);border-radius:50%;background:var(--faint)}
#cc-panel .cc-statebar[data-state="good"] .cc-dot{background:var(--good);box-shadow:0 0 6px rgba(86,210,122,.8)}
#cc-panel .cc-statebar[data-state="warn"] .cc-dot,#cc-panel .cc-statebar[data-state="paused"] .cc-dot{background:var(--shiny)}
#cc-panel .cc-statebar[data-state="bad"] .cc-dot{background:var(--bad)}
#cc-panel .cc-statebar[data-state="off"] .cc-statei .cc-px,#cc-panel .cc-statebar[data-state="paused"] .cc-statei .cc-px{filter:grayscale(.75) brightness(.8);opacity:.85}
#cc-panel .cc-statet{display:flex;flex-direction:column;justify-content:center;gap:1px;min-width:0;height:50px}
#cc-panel .cc-statet>b{overflow:hidden;font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;text-overflow:ellipsis}
#cc-panel .cc-statet .cc-spark{width:12px;height:12px;margin-left:4px;vertical-align:-1px}
#cc-panel .cc-statebar[data-state="warn"] .cc-stat,#cc-panel .cc-statebar[data-state="paused"] .cc-stat{color:var(--shiny)}
#cc-panel .cc-statebar[data-state="bad"] .cc-stat{color:var(--bad)}
#cc-panel .cc-power{flex:none}
#cc-panel .cc-head{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 10px;background:var(--head);cursor:move;user-select:none;touch-action:none}
#cc-panel .cc-logo{width:24px;height:24px;flex:none}
#cc-panel .cc-title{min-width:0;font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-gap{flex:1}
#cc-panel .cc-updchip{display:inline-flex;align-items:center;gap:5px;flex:none;height:24px;padding:0 9px 0 8px;border:1px solid rgba(246,196,69,.45);border-radius:999px;background:rgba(246,196,69,.12);color:var(--acc);font-size:11.5px;font-weight:600;line-height:1;white-space:nowrap;cursor:pointer}
#cc-panel .cc-updchip::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--acc);box-shadow:0 0 6px rgba(246,196,69,.8)}
#cc-panel .cc-iconbtn{display:grid;place-items:center;flex:none;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;color:var(--dim);cursor:pointer}
#cc-panel .cc-iconbtn:hover,#cc-panel .cc-iconbtn.cc-on{color:var(--text);background:var(--card2)}
#cc-panel .cc-iconbtn .cc-ico{width:18px;height:18px}
#cc-panel .cc-grab{display:none;flex:none;justify-content:center;align-items:center;width:100%;height:16px;padding:0;border:0;background:var(--head);cursor:grab;touch-action:none}
#cc-panel .cc-grab i{width:38px;height:4px;border-radius:2px;background:var(--line2)}
#cc-panel .cc-resize{position:absolute;left:14px;right:14px;bottom:0;height:7px;padding:0;border:0;background:none;cursor:ns-resize;touch-action:none;z-index:1}
#cc-panel .cc-resize::after{content:"";position:absolute;left:50%;bottom:2px;width:38px;height:3px;margin-left:-19px;border-radius:2px;background:var(--line2);opacity:0;transition:opacity .15s}
#cc-panel:hover .cc-resize::after{opacity:1}
#cc-panel .cc-tabs{display:grid;grid-template-columns:repeat(${TABS.length},minmax(0,1fr));gap:4px;padding:0 8px 8px;background:var(--head);border-bottom:1px solid var(--line);user-select:none}
#cc-panel .cc-tabs button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;height:58px;padding:0;border:0;border-radius:10px;background:none;color:var(--dim);font-size:11.5px;font-weight:500;line-height:1.1;cursor:pointer;transition:background .15s,color .15s}
#cc-panel .cc-tabi{position:relative;display:grid;place-items:center;width:32px;height:32px;flex:none}
#cc-panel .cc-qbadge{position:absolute;top:-3px;right:-9px;min-width:16px;height:16px;padding:0 4px;border:2px solid var(--head);border-radius:999px;box-sizing:content-box;background:var(--acc);color:var(--ink);font:600 10.5px/16px system-ui,sans-serif;text-align:center}
#cc-panel .cc-tabs .cc-px{filter:grayscale(.75) brightness(.8);opacity:.85;transition:filter .15s,opacity .15s}
#cc-panel .cc-tabs button>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-tabs button:hover{color:var(--text);background:rgba(255,255,255,.04)}
#cc-panel .cc-tabs button:hover .cc-px,#cc-panel .cc-tabs button.cc-sel .cc-px{filter:none;opacity:1}
#cc-panel .cc-tabs button.cc-sel{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:var(--line2) transparent;padding:10px 4px 12px 10px;display:flex;flex-direction:column;gap:10px}
#cc-panel .cc-body>*{flex:none}
#cc-panel .cc-sec{padding:12px;background:var(--card);border:1px solid rgba(255,255,255,.04);border-radius:12px}
#cc-panel .cc-label{display:flex;align-items:center;gap:6px;min-height:22px;margin:-2px 0 10px;font-size:12px;font-weight:600;color:var(--dim)}
#cc-panel .cc-label>span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-meta{flex:none;font-weight:500;color:var(--faint);white-space:nowrap}
#cc-panel .cc-help{display:inline-grid;place-items:center;flex:none;width:24px;height:24px;margin:-2px -5px -2px 0;padding:0;border:0;border-radius:50%;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-help:hover,#cc-panel .cc-help.cc-on{color:var(--acc);background:rgba(246,196,69,.12)}
#cc-panel .cc-help .cc-ico{width:15px;height:15px}
#cc-panel .cc-sub{margin-top:6px;font-size:12px;color:var(--dim)}
#cc-panel .cc-note{margin:6px 0 0;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-empty{display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px;font-size:12.5px;color:var(--dim)}
#cc-panel .cc-dim{color:var(--dim)}
#cc-panel .cc-okc{color:var(--good)}
#cc-panel .cc-warn{color:var(--acc)}
#cc-panel .cc-risk{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin:8px 8px 0;padding:10px 12px;border:1px solid rgba(246,196,69,.4);border-radius:10px;background:rgba(246,196,69,.07);font-size:12px;line-height:1.5;color:var(--soft)}
#cc-panel .cc-risk[hidden]{display:none}
#cc-panel .cc-risk b{color:var(--acc);font-size:12.5px}
#cc-panel .cc-risk p{margin:0}
#cc-panel .cc-big{font:44px/.8 "Jersey 10",system-ui;letter-spacing:.5px;color:var(--text)}
#cc-panel .cc-kv{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:12.5px}
#cc-panel .cc-kv>span{color:var(--dim)}
#cc-panel .cc-kv>b{display:inline-flex;align-items:center;gap:6px;font-weight:600;text-align:right}
#cc-panel .cc-pill{display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 8px;border-radius:999px;background:rgba(255,255,255,.07);color:var(--dim);font-size:11px;font-weight:600;line-height:1;white-space:nowrap}
#cc-panel .cc-pill.cc-good{background:rgba(86,210,122,.14);color:var(--good)}
#cc-panel .cc-pill.cc-shiny{background:rgba(255,182,72,.16);color:var(--shiny)}
#cc-panel .cc-pill.cc-gold{background:rgba(246,196,69,.15);color:var(--acc)}
#cc-panel .cc-pill.cc-bad{background:rgba(255,123,123,.14);color:var(--bad)}
#cc-panel .cc-link{display:inline-flex;align-items:center;gap:4px;margin:-4px -6px;padding:4px 6px;border:0;border-radius:6px;background:none;color:var(--acc);font-size:12px;font-weight:600;text-decoration:none;cursor:pointer}
#cc-panel .cc-link:hover{background:rgba(246,196,69,.1)}
#cc-panel .cc-link .cc-ico{width:14px;height:14px}
#cc-panel .cc-prog{height:6px;border-radius:99px;background:var(--card2);overflow:hidden}
#cc-panel .cc-prog>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-pop,#cc-panel .cc-tip{position:absolute;z-index:5;border:1px solid var(--line2);border-radius:12px;background:#20263a;box-shadow:0 12px 32px rgba(0,0,0,.6)}
#cc-panel .cc-pop{top:46px;right:8px;width:270px;max-height:calc(100% - 54px);overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:12px}
#cc-panel .cc-pop>b{font-size:12px;color:var(--dim)}
#cc-panel .cc-poprow{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-poprow>span:last-child{display:inline-flex;align-items:center;gap:6px}
#cc-panel [data-updrow] .cc-link{white-space:nowrap}
#cc-panel .cc-renew{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 2px}
#cc-panel .cc-renew>button{position:relative;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:1px solid var(--line);border-radius:8px;background:var(--card);cursor:pointer;opacity:.45}
#cc-panel .cc-renew>button:hover,#cc-panel .cc-renew>button.cc-on{opacity:.85}
#cc-panel .cc-renew>button.cc-sel{opacity:1;border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.1)}
#cc-panel .cc-renew img{width:24px;height:24px}
#cc-panel .cc-renew i{position:absolute;right:-5px;bottom:-6px;padding:0 3px;border-radius:5px;background:#2f8f57;color:#fff;font-size:9px;font-style:normal;font-weight:700;line-height:13px;pointer-events:none}
#cc-panel .cc-say{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#cc-panel .cc-tip{max-width:min(300px,calc(100% - 16px));max-height:calc(100% - 16px);overflow-y:auto;overscroll-behavior:contain;padding:10px 12px;color:var(--soft);font-size:12.5px;line-height:1.55;white-space:pre-line}
#cc-panel .cc-where{display:flex;align-items:center;gap:8px}
#cc-panel .cc-ch{flex:1;min-width:0;font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-conds{display:inline-flex;align-items:center;gap:4px;flex:none}
#cc-panel .cc-stepn{flex:none;font:24px/1 "Jersey 10",system-ui;color:var(--text);white-space:nowrap}
#cc-panel .cc-stepn small{font-size:16px;color:var(--faint)}
#cc-panel .cc-route,#cc-panel .cc-ticks{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:3px}
#cc-panel .cc-route{margin-top:16px}
#cc-panel .cc-n{position:relative;display:flex;align-items:center;justify-content:center;height:22px;border-radius:5px;background:var(--card2);cursor:pointer}
#cc-panel .cc-n.cc-catch{background:#2e375a}
#cc-panel .cc-n.cc-hit{background:rgba(246,196,69,.3);box-shadow:inset 0 0 0 1.5px var(--acc)}
#cc-panel .cc-n.cc-past{opacity:.3}
#cc-panel .cc-n.cc-cur{box-shadow:0 0 0 2px var(--card),0 0 0 3.5px var(--text)}
#cc-panel .cc-n.cc-hit.cc-cur{box-shadow:inset 0 0 0 1.5px var(--acc),0 0 0 2px var(--card),0 0 0 3.5px var(--text)}
#cc-panel .cc-n.cc-end::after{content:"";position:absolute;left:1px;right:1px;bottom:-6px;height:3px;border-radius:2px;background:var(--good)}
#cc-panel .cc-n img.cc-si{width:auto;max-width:100%;height:16px;object-fit:contain;image-rendering:pixelated;pointer-events:none}
#cc-panel .cc-n .cc-si.cc-phx{opacity:.45}
#cc-panel .cc-n .cc-dot{width:6px;height:6px;border-radius:2px;background:var(--faint);opacity:.6}
#cc-panel .cc-n .cc-spark{position:absolute;left:50%;top:-14px;width:12px;height:12px;transform:translateX(-50%);pointer-events:none}
#cc-panel .cc-ticks{margin-top:9px;font:13px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-ticks span{text-align:center}
#cc-panel .cc-sum{margin-top:10px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-sum b{color:var(--acc);font-weight:600}
#cc-panel .cc-mons{display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:6px}
#cc-panel .cc-mon{position:relative;height:42px;display:flex;align-items:center;justify-content:center;padding:0;border:1px solid transparent;border-radius:10px;background:var(--card2);cursor:pointer;transition:border-color .12s,background .12s}
#cc-panel .cc-mon:hover{border-color:var(--line2)}
#cc-panel .cc-mon>img[data-spr]{max-width:none;max-height:none;flex:none}
#cc-panel .cc-mon.cc-got>img[data-spr]{opacity:.45}
#cc-panel .cc-mon.cc-new::before{content:"";position:absolute;top:5px;left:5px;width:6px;height:6px;border-radius:50%;background:var(--good)}
#cc-panel .cc-mon.cc-tgt{border-color:var(--acc);background:rgba(246,196,69,.13)}
#cc-panel .cc-mon.cc-tgt>img[data-spr]{opacity:1}
#cc-panel .cc-badge{position:absolute;top:-6px;right:-6px;display:grid;place-items:center;width:17px;height:17px;border-radius:50%;background:var(--acc);color:var(--ink);box-shadow:0 0 0 2px var(--card)}
#cc-panel .cc-badge .cc-ico{width:11px;height:11px;stroke-width:3.2}
#cc-panel .cc-mon .cc-w{position:absolute;right:1px;bottom:1px;display:flex}
#cc-panel .cc-mon .cc-ph{position:absolute;left:3px;bottom:3px;width:12px;height:12px}
#cc-panel .cc-offlabel{display:flex;align-items:center;gap:8px;margin:14px 0 8px;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-offlabel::after{content:"";flex:1;height:1px;background:var(--line)}
#cc-panel .cc-off .cc-mon{background:transparent;border:1px dashed var(--line2)}
#cc-panel .cc-foldbtn{display:flex;align-items:center;gap:6px;flex:1;min-width:0;padding:0;border:0;background:none;color:var(--dim);font-size:12px;font-weight:600;text-align:left;cursor:pointer}
#cc-panel .cc-foldbtn>span:nth-child(2){flex:1}
#cc-panel .cc-foldbtn .cc-ico{width:14px;height:14px;transition:transform .15s}
#cc-panel .cc-foldbtn[aria-expanded="false"] .cc-ico{transform:rotate(-90deg)}
#cc-panel .cc-drops>.cc-label{margin-bottom:0}
#cc-panel .cc-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:6px;margin-top:10px}
#cc-panel .cc-tile{display:flex;align-items:center;gap:8px;min-width:0;padding:8px 8px 8px 6px;border-radius:10px;background:var(--card2)}
#cc-panel .cc-tico{display:grid;place-items:center;flex:none;width:32px;height:32px}
#cc-panel .cc-tv{display:flex;flex-direction:column;gap:3px;min-width:0}
#cc-panel .cc-tile b{display:flex;align-items:center;gap:3px;font:20px/1 "Jersey 10",system-ui;color:var(--text);white-space:nowrap}
#cc-panel .cc-tile small{font-size:11px;line-height:1.2;color:var(--faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-tile small+small{color:var(--dim)}
#cc-panel .cc-items{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin-top:10px;font-size:12px;color:var(--soft);font-variant-numeric:tabular-nums}
#cc-panel .cc-items>span{display:inline-flex;align-items:center}
#cc-panel .cc-drops .cc-link{margin-top:6px}
#cc-panel .cc-qtop{position:relative;padding:8px 8px 0}
#cc-panel .cc-dextop{display:flex;flex-direction:column;gap:6px;padding:8px 8px 0}
#cc-panel .cc-search{width:100%;height:34px;padding:0 12px;background:var(--card);border:1px solid var(--line);border-radius:10px;color:var(--text);font:13px system-ui,"PingFang SC","Microsoft YaHei",sans-serif}
#cc-panel .cc-search::placeholder{color:var(--faint)}
#cc-panel .cc-search:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(246,196,69,.14)}
#cc-panel .cc-sugs{position:absolute;left:8px;right:8px;top:46px;z-index:4;background:var(--card2);border:1px solid var(--line2);border-radius:10px;box-shadow:0 10px 24px rgba(0,0,0,.5);overflow:hidden}
#cc-panel .cc-sug{display:flex;align-items:center;gap:8px;width:100%;height:38px;padding:0 10px;background:none;border:0;cursor:pointer;text-align:left}
#cc-panel .cc-sug:not(:disabled):hover,#cc-panel .cc-sug:focus-visible{background:rgba(255,255,255,.05);outline:none}
#cc-panel .cc-sug:disabled{cursor:default;opacity:.55}
#cc-panel .cc-sug .cc-sp{width:28px}
#cc-panel .cc-sug small{display:inline-flex;align-items:center;gap:4px;margin-left:auto;font-size:11px;color:var(--dim)}
#cc-panel .cc-sug small .cc-ico{width:13px;height:13px;color:var(--acc)}
#cc-panel .cc-dexbar{display:flex;align-items:center;gap:6px}
#cc-panel .cc-dexbar .cc-search{flex:1;min-width:0}
#cc-panel :is(.cc-dextop,.cc-trybox) select{flex:1 1 0;width:0;min-width:0;height:34px;padding:0 24px 0 10px;background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239aa4bc' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 8px center/13px 13px;color:var(--text);border:1px solid var(--line);border-radius:10px;font:12.5px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;appearance:none;-webkit-appearance:none;color-scheme:dark;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel :is(.cc-dextop,.cc-trybox) select:hover{border-color:var(--line2)}
#cc-panel :is(.cc-dextop,.cc-trybox) select:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px rgba(246,196,69,.14)}
#cc-panel :is(.cc-dextop,.cc-trybox) option{background:var(--card);color:var(--text)}
/* Where the browser lets a select's list be styled, it matches the panel instead of the system menu. A phone keeps the
   system picker: there the 16px label of a long option would push the styled select's icon out of its box. */
@media not all and ${PHONE}{@supports (appearance:base-select){
#cc-panel :is(.cc-dextop,.cc-trybox) select,#cc-panel :is(.cc-dextop,.cc-trybox) select::picker(select){appearance:base-select}
#cc-panel :is(.cc-dextop,.cc-trybox) select{display:flex;align-items:center;gap:4px;padding:0 8px 0 10px;background-image:none}
#cc-panel :is(.cc-dextop,.cc-trybox) select::picker-icon{color:var(--faint);transition:rotate .15s}
#cc-panel :is(.cc-dextop,.cc-trybox) select:open::picker-icon{rotate:180deg}
#cc-panel :is(.cc-dextop,.cc-trybox) select::picker(select){margin-top:4px;padding:4px;border:1px solid var(--line2);border-radius:10px;background:var(--card);color:var(--text);box-shadow:0 12px 28px rgba(0,0,0,.5);max-height:min(340px,55vh)}
#cc-panel :is(.cc-dextop,.cc-trybox) option{gap:6px;padding:7px 10px;border-radius:7px;font-size:13px;background:none;cursor:pointer}
#cc-panel :is(.cc-dextop,.cc-trybox) option:hover,#cc-panel :is(.cc-dextop,.cc-trybox) option:focus-visible{background:rgba(246,196,69,.1);outline:none}
#cc-panel :is(.cc-dextop,.cc-trybox) option:checked{color:var(--acc);font-weight:600}
#cc-panel :is(.cc-dextop,.cc-trybox) option::checkmark{color:var(--acc)}
}}
#cc-panel .cc-dexforms{position:relative;display:inline-flex;align-items:center;gap:4px;flex:none;height:34px;padding:0 11px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-size:12.5px;color:var(--soft);cursor:pointer;white-space:nowrap;user-select:none}
#cc-panel .cc-dexforms:hover{border-color:var(--line2)}
#cc-panel .cc-dexforms:has(input:checked){border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel .cc-dexforms:has(input:focus-visible){outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-dexforms input{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}
#cc-panel .cc-dexforms .cc-ico{display:none;width:13px;height:13px}
#cc-panel .cc-dexforms:has(input:checked) .cc-ico{display:block}
#cc-panel .cc-filterbtn .cc-ico{display:block}
#cc-panel .cc-filterbtn[aria-expanded="true"]{border-color:var(--line2)}
#cc-panel .cc-filterbtn.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel .cc-filterbtn:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-q{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
#cc-panel .cc-tog+.cc-q,#cc-panel .cc-sub+.cc-q{margin-top:8px}
#cc-panel .cc-qi{display:grid;grid-template-columns:22px 36px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:48px;padding:4px 6px 4px 2px;border-radius:10px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-qi.cc-ri{grid-template-columns:36px minmax(0,1fr) auto;padding-left:6px}
#cc-panel .cc-qi.cc-active,#cc-panel .cc-qi.cc-chosen{border-color:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-qi.cc-dragging{position:relative;z-index:2;background:var(--card);box-shadow:0 6px 16px rgba(0,0,0,.45)}
#cc-panel .cc-qi.cc-before{box-shadow:inset 0 2px 0 var(--acc)}
#cc-panel .cc-qi.cc-after{box-shadow:inset 0 -2px 0 var(--acc)}
#cc-panel .cc-grip{align-self:stretch;padding:0;border:0;border-radius:8px;background:none;display:flex;align-items:center;justify-content:center;color:var(--faint);cursor:grab;user-select:none;touch-action:none}
#cc-panel .cc-grip .cc-ico{stroke-width:3.4}
@media (pointer:coarse){#cc-panel .cc-qi[data-qi]{grid-template-columns:32px 36px minmax(0,1fr) auto}#cc-panel .cc-grip .cc-ico{width:20px;height:20px}}
#cc-panel .cc-sp{display:flex;align-items:center;justify-content:center}
#cc-panel .cc-sp>.cc-spark{width:18px;height:18px}
#cc-panel .cc-optlist{margin-top:10px}
#cc-panel .cc-label.cc-wrapl>span:first-child{white-space:normal}
#cc-panel .cc-sp img[data-spr],#cc-panel .cc-sug img,#cc-panel .cc-chip img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-qn{min-width:0}
#cc-panel .cc-qn b{display:block;font-weight:600;overflow-wrap:anywhere}
#cc-panel .cc-qn b.cc-oname{display:flex;flex-wrap:wrap;align-items:baseline}
#cc-panel .cc-qn b.cc-oname>*{flex:none}
#cc-panel .cc-qn b.cc-oname>.cc-nm{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-qn b.cc-oname>.cc-dim{margin-left:4px}
#cc-panel .cc-sdx{display:inline-flex;align-items:center;height:16px;margin-right:6px;padding:0 5px;border:1px solid var(--line2);border-radius:8px;color:var(--dim);font-size:10.5px;font-weight:700;line-height:1;vertical-align:-3px}
#cc-panel .cc-sdx.cc-new{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.12);color:var(--acc)}
#cc-panel .cc-qn small{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;margin-top:1px;font-size:11.5px;color:var(--dim);overflow:hidden}
#cc-panel .cc-qn small.cc-ok{color:var(--good)}
#cc-panel .cc-qn small.cc-hunt{color:var(--acc)}
#cc-panel .cc-qn small.cc-wrap{display:block}
#cc-panel .cc-qn small .cc-ico{width:11px;height:11px;vertical-align:-1px;margin-right:2px}
#cc-panel .cc-qn small .cc-px{vertical-align:-2px;margin-right:2px}
#cc-panel .cc-qn img.cc-phq{width:11px;height:11px;vertical-align:-1px;margin-right:3px}
#cc-panel .cc-no{margin-right:4px;font-weight:500;color:var(--faint)}
#cc-panel .cc-own{display:inline-flex;vertical-align:-2px;margin-left:5px;color:var(--good)}
#cc-panel .cc-own .cc-ico{width:14px;height:14px}
#cc-panel .cc-gemsp{position:relative}
#cc-panel .cc-gem{position:absolute;right:-9px;bottom:-9px;width:26px;height:26px;image-rendering:pixelated}
#cc-panel .cc-dexrow.cc-open .cc-qn small:not(.cc-wrap){display:none}
#cc-panel .cc-qx{display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;color:var(--faint);cursor:pointer}
#cc-panel .cc-qx:hover{color:var(--bad);background:rgba(255,123,123,.1)}
#cc-panel .cc-radd{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 10px;border:1px solid var(--line2);border-radius:9px;background:var(--card);color:var(--text);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:border-color .15s,background .15s,color .15s,opacity .15s}
#cc-panel .cc-radd:active:not(:disabled){background:var(--card2)}
#cc-panel .cc-radd:hover:not(:disabled){border-color:var(--acc)}
#cc-panel .cc-radd .cc-ico{width:14px;height:14px}
#cc-panel .cc-radd.cc-in{border-color:rgba(246,196,69,.5);color:var(--acc)}
#cc-panel .cc-qadd{flex:none}
#cc-panel .cc-radd:disabled{opacity:.35;cursor:not-allowed}
#cc-panel .cc-radd.cc-pick{min-width:76px}
#cc-panel .cc-dexrow .cc-radd{min-width:80px}
#cc-panel .cc-dexrow{cursor:pointer}
#cc-panel .cc-dexrow:hover,#cc-panel .cc-dexrow.cc-open{border-color:var(--line2)}
#cc-panel .cc-dexmore{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:4px 4px 8px;font-size:12px;color:var(--soft);overflow-wrap:anywhere;cursor:auto}
#cc-panel .cc-dexmore .cc-link{margin:2px 0 0 -6px}
#cc-panel .cc-pages{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:10px;font-size:12px;color:var(--dim)}
#cc-panel .cc-pages .cc-radd{width:36px;padding:0}
#cc-panel .cc-count{margin-left:8px;font:22px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-count small{font-size:15px;color:var(--faint)}
#cc-panel .cc-dexsum .cc-label{margin-bottom:8px}
#cc-panel .cc-dexsum .cc-label>span:first-child{overflow:visible}
#cc-panel .cc-sdgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#cc-panel .cc-sdreg{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;gap:6px 8px;padding:8px 10px;border:1px solid transparent;border-radius:10px;background:var(--card2);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
#cc-panel .cc-sdreg:hover{border-color:var(--line2)}
#cc-panel .cc-sdreg.cc-sel{border-color:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-sdreg b{overflow:hidden;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-sdreg i{justify-self:end;font:20px/1 "Jersey 10",system-ui}
#cc-panel .cc-sdreg>small{justify-self:end;font-size:11.5px;color:var(--dim)}
#cc-panel .cc-sdn{font:18px/1 "Jersey 10",system-ui;color:var(--soft)}
#cc-panel .cc-sdn small{font-size:15px;color:var(--faint)}
#cc-panel .cc-sdbar{grid-column:1/-1;position:relative;height:6px;border-radius:99px;background:var(--bg);overflow:hidden}
#cc-panel .cc-sdbar>span{display:block;height:100%;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-sdbar::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(var(--st) - 1.5px),var(--card2) calc(var(--st) - 1.5px) var(--st))}
#cc-panel .cc-sdend{display:flex;align-items:center;gap:8px}
#cc-panel .cc-sdgain{font:20px/1 "Jersey 10",system-ui;color:var(--good)}
#cc-panel .cc-q>.cc-offlabel:first-child{margin-top:0}
#cc-panel .cc-q>.cc-offlabel{margin-bottom:2px}
#cc-panel .cc-sdlist>.cc-empty{margin:-4px 0 10px}
#cc-panel .cc-chips{display:flex;flex-wrap:wrap;gap:6px}
#cc-panel .cc-chip{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 8px 0 4px;border:1px solid var(--line2);border-radius:999px;background:var(--card2);color:var(--text);font-size:12px;cursor:pointer}
#cc-panel .cc-chip:hover{border-color:var(--acc)}
#cc-panel .cc-chip>.cc-ico{width:13px;height:13px;color:var(--faint)}
#cc-panel .cc-chip.cc-add{padding:0 12px 0 9px;border-style:dashed;color:var(--dim)}
#cc-panel .cc-chip.cc-add.cc-on{border-style:solid;border-color:var(--acc);color:var(--acc)}
#cc-panel .cc-chip-n{display:inline-grid;place-items:center;min-width:16px;height:16px;margin-left:3px;border-radius:8px;background:var(--line2);font-size:10.5px;font-weight:700}
#cc-panel .cc-rk{display:inline-flex;align-items:center;gap:2px;height:16px;margin-right:6px;padding:0 5px 0 3px;border:1px solid rgba(246,196,69,.45);border-radius:8px;color:var(--acc);font-size:10.5px;font-weight:700;line-height:1;vertical-align:-3px}
#cc-panel .cc-rk.cc-rare{padding:0 5px;border-color:rgba(168,85,247,.55);color:#c084fc}
#cc-panel .cc-rk.cc-scarce{padding:0 5px;border-color:rgba(244,114,182,.55);color:#f9a8d4}
#cc-panel .cc-rk.cc-form{padding:0 5px;border-color:rgba(56,189,248,.55);color:#7dd3fc}
#cc-panel .cc-qn small .cc-rk .cc-ico{width:11px;height:11px;margin:0;vertical-align:0}
#cc-panel .cc-bi{width:16px;height:16px;margin-right:5px;vertical-align:-4px}
#cc-panel .cc-bi.cc-need{opacity:.45;filter:grayscale(1)}
#cc-panel .cc-bi.cc-mega{image-rendering:pixelated}
#cc-panel .cc-shown{display:inline-flex;align-items:center;gap:2px;margin-right:5px;color:var(--good);font-weight:600}
#cc-panel .cc-shown .cc-spark{width:12px;height:12px;vertical-align:-2px}
#cc-panel .cc-nw{white-space:nowrap}
#cc-panel .cc-seg{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
#cc-panel .cc-seg button,#cc-panel .cc-seg .cc-stepseg{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 12px;border:0;border-radius:7px;background:none;color:var(--dim);font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:background .12s,color .12s}
#cc-panel .cc-seg button:hover,#cc-panel .cc-seg .cc-stepseg:hover{color:var(--text)}
#cc-panel .cc-seg button.cc-sel,#cc-panel .cc-seg .cc-stepseg.cc-sel{background:var(--acc);color:var(--ink)}
#cc-panel .cc-seg.cc-quiet{padding:0;border:0;background:none}
#cc-panel .cc-seg.cc-quiet button.cc-sel{background:var(--line);color:var(--text)}
#cc-panel .cc-bt .cc-seg button.cc-sel{background:var(--line2);color:var(--text)}
#cc-panel .cc-seg.cc-wide{display:flex}
#cc-panel .cc-seg.cc-wide button{flex:1 1 0;min-width:0}
#cc-panel .cc-seg.cc-turns{flex-wrap:wrap}
#cc-panel .cc-seg.cc-turns button{flex:1 0 auto;padding:0 8px}
#cc-panel .cc-seg.cc-turns .cc-ico{width:13px;height:13px;stroke-width:3}
#cc-panel .cc-seg.cc-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#cc-panel .cc-seg.cc-grid2 button{justify-content:flex-start;gap:3px;padding:0 8px}
#cc-panel .cc-turns .cc-tl{flex:1;min-width:0;overflow:hidden;text-align:left}
#cc-panel .cc-turns .cc-ts{flex:none;display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px}
#cc-panel .cc-turns .cc-ts img{width:14px;height:14px}
#cc-panel .cc-seg+.cc-seg{margin-top:6px}
#cc-panel .cc-views button{height:32px}
#cc-panel .cc-dexbar .cc-seg{flex:none;padding:2px}
#cc-panel .cc-dexbar .cc-seg button{height:28px;padding:0 10px}
#cc-panel .cc-seg button .cc-spark{width:12px;height:12px}
#cc-panel .cc-tog+.cc-poprow{margin-top:8px}
#cc-panel .cc-num.cc-pct{width:52px}
#cc-panel .cc-mode button{flex:1 1 0;min-width:max-content;padding:0 4px}
#cc-panel .cc-mode button[data-mode="off"].cc-sel{background:var(--card2);color:var(--text)}
#cc-panel .cc-mode.cc-paused .cc-sel{background:rgba(255,182,72,.12);color:var(--shiny);box-shadow:inset 0 0 0 1px var(--shiny)}
#cc-panel .cc-mode .cc-stepseg{flex:1 1 0;min-width:0;gap:4px;padding:0 4px}
#cc-panel .cc-stepseg span:empty{display:none}
#cc-panel .cc-stepin{flex:none;width:20px;height:20px;padding:0;text-align:center;background:rgba(0,0,0,.2);border:1px solid var(--line);border-radius:5px;color:inherit;font:16px/1 "Jersey 10",system-ui;-moz-appearance:textfield;cursor:text}
#cc-panel .cc-stepin::-webkit-outer-spin-button,#cc-panel .cc-stepin::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-stepin:focus{outline:none;border-color:var(--acc)}
#cc-panel .cc-stepseg.cc-sel .cc-stepin{border-color:currentColor}
#cc-panel .cc-num{width:40px;height:28px;padding:0 4px;text-align:center;background:var(--card);border:1px solid var(--line);border-radius:8px;color:var(--text);font:18px/1 "Jersey 10",system-ui;-moz-appearance:textfield}
#cc-panel .cc-num::-webkit-outer-spin-button,#cc-panel .cc-num::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
#cc-panel .cc-num:focus{outline:none;border-color:var(--acc)}
#cc-panel .cc-idle{display:grid;gap:6px;margin-top:8px}
#cc-panel .cc-idle>span{font-size:12.5px;color:var(--soft)}
#cc-panel .cc-idle>.cc-seg{margin:0}
#cc-panel .cc-stat{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:11.5px;line-height:15px;color:var(--dim)}
#cc-panel .cc-tog{display:flex;align-items:center;gap:10px;width:100%;min-height:42px;padding:6px 10px 6px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card2);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
#cc-panel .cc-tog>span:first-child{flex:1;min-width:0}
#cc-panel .cc-tog:hover{border-color:var(--line2)}
#cc-panel .cc-tog.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08)}
#cc-panel .cc-tog+.cc-tog,#cc-panel .cc-sub+.cc-tog{margin-top:6px}
#cc-panel .cc-ptogs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#cc-panel .cc-ptog{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 12px;border:1px solid var(--line2);border-radius:999px;background:var(--card2);color:var(--dim);font:inherit;font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;transition:border-color .15s,background .15s,color .15s}
#cc-panel .cc-ptog:hover:not(:disabled){color:var(--text)}
#cc-panel .cc-ptog:disabled{opacity:.45;cursor:not-allowed}
#cc-panel .cc-ptog.cc-on{border-color:rgba(246,196,69,.55);background:rgba(246,196,69,.08);color:var(--acc)}
#cc-panel .cc-ptog:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
#cc-panel .cc-ptog .cc-ico{width:13px;height:13px;stroke-width:3}
#cc-panel .cc-ptog .cc-hb{width:18px;height:18px;margin-left:-4px;image-rendering:pixelated}
#cc-panel .cc-switch{position:relative;width:38px;height:22px;flex:none}
#cc-panel .cc-switch i{position:absolute;inset:0;border-radius:999px;background:var(--bg);box-shadow:inset 0 0 0 1px var(--line2);transition:background .15s,box-shadow .15s}
#cc-panel .cc-switch i::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--dim);box-shadow:0 1px 3px rgba(0,0,0,.45);transition:transform .15s,background .15s}
#cc-panel .cc-on .cc-switch i{background:var(--acc);box-shadow:none}
#cc-panel .cc-on .cc-switch i::after{transform:translateX(16px);background:var(--ink)}
#cc-panel .cc-hero{display:flex;align-items:flex-end;flex-wrap:wrap;gap:4px 10px}
#cc-panel .cc-hero>span{padding-bottom:2px;font-size:12.5px;color:var(--soft)}
#cc-panel .cc-hero .cc-hb{width:18px;height:18px;margin-right:4px;vertical-align:-4px;image-rendering:pixelated}
#cc-panel .cc-tail{display:inline-flex;align-items:center;gap:6px}
#cc-panel .cc-tslot{display:inline-flex;align-items:center;justify-content:center;width:22px;min-height:22px}
#cc-panel .cc-tslot.cc-tpick{justify-content:flex-end;gap:4px;width:auto;min-width:100px}
#cc-panel .cc-nocatch{font-size:12px;color:var(--faint);white-space:nowrap}
#cc-panel .cc-label .cc-hb,#cc-panel .cc-meta .cc-hb,#cc-panel .cc-tslot .cc-hb{width:18px;height:18px;margin-right:4px;vertical-align:-4px;image-rendering:pixelated}
#cc-panel .cc-tslot .cc-hb{width:22px;height:22px;margin:0}
#cc-panel .cc-picked{display:grid;place-items:center;width:38px;height:34px;border:1px solid rgba(86,210,122,.45);border-radius:8px;background:rgba(86,210,122,.1)}
#cc-panel .cc-missline{margin-top:6px;font-size:11.5px;color:var(--faint)}
#cc-panel .cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:5px}
#cc-panel .cc-cell{position:relative;height:38px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:var(--card2);border:1px solid transparent}
#cc-panel .cc-cell img{max-width:none;max-height:none;flex:none}
#cc-panel .cc-cell>small{position:absolute;left:4px;bottom:2px;font:11px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-cell.cc-top{border-color:rgba(246,196,69,.75);background:rgba(246,196,69,.1)}
#cc-panel .cc-cell.cc-top>small{color:var(--acc)}
#cc-panel .cc-cell.cc-stone{border-color:rgba(140,190,255,.5)}
#cc-panel .cc-cell.cc-have{border-color:var(--good)}
#cc-panel .cc-cell.cc-eggcell{height:auto;flex-direction:column;gap:2px;padding:4px 0 3px}
#cc-panel .cc-cell.cc-eggcell>small{position:static}
#cc-panel .cc-egggrid{grid-template-columns:repeat(8,minmax(0,1fr))}
#cc-panel .cc-cellgap{display:flex;align-items:center;justify-content:center;height:38px;font:15px/1 "Jersey 10",system-ui;color:var(--faint)}
#cc-panel .cc-pqty{height:28px;min-width:56px}
#cc-panel .cc-label .cc-podds{margin-left:auto;height:24px;padding:0 8px}
#cc-panel .cc-pkeeprow{margin-top:8px}
#cc-panel .cc-num.cc-pkeep{width:84px}
#cc-panel .cc-prow{display:flex;align-items:center;gap:8px;min-height:36px;padding:3px 0}
#cc-panel .cc-prow+.cc-prow{border-top:1px solid var(--line)}
#cc-panel .cc-prow>img{flex:none;width:24px;height:24px;object-fit:contain}
#cc-panel .cc-prow>.cc-radd{flex:none;height:26px;padding:0 8px}
#cc-panel .cc-prow small>.cc-pill{margin-top:3px}
#cc-panel .cc-prow.cc-top .cc-btname b{color:var(--acc)}
#cc-panel .cc-psub{margin:10px 0 2px;font-size:11.5px;font-weight:600;color:var(--soft)}
#cc-panel .cc-cell.cc-goal{border-color:var(--good);background:rgba(86,210,122,.1)}
#cc-panel .cc-kv img{vertical-align:middle}
#cc-panel .cc-bar{height:5px;margin-top:6px;border-radius:99px;background:var(--bg);overflow:hidden}
#cc-panel .cc-bar>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#f6c445,#ffd978)}
#cc-panel .cc-eggno{display:flex;align-items:flex-end;gap:10px;margin-bottom:10px}
#cc-panel .cc-et0{background:#f4c430}
#cc-panel .cc-et1{background:#8b7be8}
#cc-panel .cc-et2{background:#45c4d9}
#cc-panel .cc-et3{background:linear-gradient(135deg,#8b7be8 50%,#45c4d9 50%)}
#cc-panel .cc-eggkey{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:6px;margin-top:10px}
#cc-panel .cc-eggkey span{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--soft);white-space:nowrap}
#cc-panel .cc-eggkey i{width:9px;height:9px;border-radius:2px;flex:none}
#cc-panel .cc-eggkey b{display:block;font:24px/1.1 "Jersey 10",system-ui;margin-top:2px}
#cc-panel .cc-eggmark{position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:2px}
#cc-panel .cc-cell.cc-eggshiny{border-color:var(--shiny);background:rgba(255,182,72,.1)}
#cc-panel .cc-ugs{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid transparent;border-radius:10px;background:var(--card2)}
#cc-panel .cc-ugs+.cc-ugs,#cc-panel .cc-kv+.cc-ugs,#cc-panel .cc-ugs+.cc-kv{margin-top:8px}
#cc-panel .cc-ugh{display:flex;align-items:baseline;gap:8px;min-width:0}
#cc-panel .cc-ugh b{flex:none;font-weight:600}
#cc-panel .cc-pic{position:relative;display:inline-flex;flex:none}
#cc-panel .cc-rn{position:absolute;right:-2px;bottom:-3px;min-width:13px;padding:0 2px;border-radius:4px;background:rgba(14,18,28,.9);box-shadow:inset 0 0 0 1px rgba(246,196,69,.5);color:var(--acc);font:700 9.5px/13px system-ui,sans-serif;font-style:normal;text-align:center;pointer-events:none}
#cc-panel .cc-shm{position:absolute;left:-3px;top:-3px;width:11px;height:11px;pointer-events:none;filter:drop-shadow(0 0 1px rgba(14,18,28,.95))}
#cc-panel .cc-lentb{position:absolute;left:-3px;bottom:-3px;width:12px;height:12px;pointer-events:none;image-rendering:pixelated;filter:drop-shadow(0 0 1px rgba(14,18,28,.95))}
#cc-panel .cc-ugsp{display:flex;flex:none;gap:5px}
#cc-panel .cc-ugmems{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
#cc-panel .cc-ugmem{display:flex;align-items:center;gap:4px;min-width:0}
#cc-panel .cc-ugmem>span:last-child{display:flex;flex-direction:column;min-width:0;line-height:1.3}
#cc-panel .cc-ugmem b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:500}
#cc-panel .cc-ugmem small{display:flex;flex-wrap:wrap;gap:0 4px;font-size:11px;color:var(--faint);font-variant-numeric:tabular-nums}
#cc-panel .cc-ugmem em{font-style:normal;color:var(--acc)}
#cc-panel .cc-ugtm{display:grid;grid-template-columns:minmax(34px,auto) minmax(0,1fr) auto;align-items:center;gap:3px 8px;min-width:0}
#cc-panel .cc-ugtm+.cc-ugtm{margin-top:4px}
#cc-panel .cc-ugnm{min-width:0;font-size:12px;color:var(--soft)}
#cc-panel .cc-ugnm i{font-style:normal;white-space:nowrap}
#cc-panel .cc-ugst{justify-self:end;font-size:11px;color:var(--faint);white-space:nowrap}
#cc-panel .cc-ugd{flex:none;justify-self:end;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
#cc-panel .cc-ugout{opacity:.4}
#cc-panel .cc-uglog{grid-template-columns:minmax(0,1fr) auto}
#cc-panel .cc-uglog .cc-ugnm,#cc-panel .cc-uglog .cc-ugst{grid-column:1/-1;justify-self:start}
#cc-panel .cc-uglog+.cc-uglog{margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}
#cc-panel .cc-uglog .cc-ugst:not(:last-child){grid-column:1}
#cc-panel .cc-uglog .cc-ugst{white-space:normal}
#cc-panel .cc-uglog .cc-ugst>span{white-space:nowrap}
#cc-panel .cc-uglog .cc-uglg{grid-column:2;justify-self:end;flex:none;gap:2px 8px}
#cc-panel .cc-uglg .cc-ugi img{width:18px;height:18px}
#cc-panel .cc-ugn{font-size:12px;color:var(--dim)}
#cc-panel .cc-ugy,#cc-panel .cc-ugn.cc-ugy{color:var(--acc)}
#cc-panel .cc-ugl{display:flex;flex:1;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0}
#cc-panel .cc-ugi{display:inline-flex;align-items:center;gap:1px;font-size:11.5px;font-variant-numeric:tabular-nums}
#cc-panel .cc-ugi img{width:22px;height:22px;object-fit:contain;image-rendering:pixelated}
#cc-panel .cc-ugi small{font-size:11px;color:var(--soft)}
#cc-panel .cc-ugm{font-size:11.5px;color:var(--dim);font-variant-numeric:tabular-nums}
#cc-panel .cc-ugredo{margin-bottom:8px}
#cc-panel .cc-kv>span small{display:block;font-size:11px;color:var(--faint)}
#cc-panel .cc-uga{padding:8px 0;border-top:1px solid var(--line)}
#cc-panel .cc-label+.cc-uga,#cc-panel .cc-ugh+.cc-uga,#cc-panel .cc-ugs>.cc-uga:first-child{border-top:0}
#cc-panel .cc-ugs>.cc-uga:first-child{padding-top:0}
#cc-panel .cc-ugw{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:12px}
#cc-panel .cc-ugsub{margin-top:-4px;font-size:11px;color:var(--faint)}
#cc-panel .cc-ughd{display:flex;align-items:center;gap:6px;min-width:0;min-height:20px}
#cc-panel .cc-ughd b{min-width:0;font-weight:600}
#cc-panel .cc-ughd .cc-pill{height:18px;padding:0 7px}
#cc-panel .cc-ughd .cc-ugd{margin-left:auto}
#cc-panel .cc-ugth{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 7px 0 5px;border:1px solid var(--th);border-radius:999px;background:rgba(14,18,28,.35);font-weight:600;line-height:1;white-space:nowrap;vertical-align:-1px}
#cc-panel .cc-ugth i{font-style:normal;font-size:12px}
#cc-panel .cc-ugodds{display:flex;flex-wrap:wrap;gap:4px}
#cc-panel .cc-ugodd{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:20px;padding:0 4px;border:1px solid var(--th);border-radius:999px;background:rgba(14,18,28,.35);font-size:12px;line-height:1;white-space:nowrap}
#cc-panel .cc-ugnow .cc-ughd>b:first-child{color:var(--acc)}
#cc-panel .cc-ugfoot>.cc-ugn{flex:none}
#cc-panel .cc-ugleg{display:flex;align-items:center;gap:4px;color:var(--acc);font-weight:600;font-variant-numeric:tabular-nums}
#cc-panel .cc-ugleg img{width:20px;height:20px;object-fit:contain;image-rendering:pixelated}
#cc-panel .cc-ugfoot{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-ugfoot>.cc-radd,#cc-panel .cc-ugfoot>.cc-done{flex:none;margin-left:auto}
#cc-panel .cc-ugfoot>.cc-radd{height:28px}
#cc-panel .cc-ugdays{margin:0 0 8px}
#cc-panel .cc-uglater{margin-top:2px;padding-top:10px;border-top:1px solid var(--line)}
#cc-panel .cc-done{display:inline-flex;align-items:center;gap:3px;font-size:12px;font-weight:600;color:var(--good);white-space:nowrap}
#cc-panel .cc-done .cc-ico{width:13px;height:13px}
#cc-panel .cc-bt{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:10px;background:var(--card2)}
#cc-panel .cc-bt+.cc-bt{margin-top:8px}
#cc-panel .cc-bth{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-bth>.cc-sp{flex:none;width:32px}
#cc-panel .cc-btname{display:flex;flex:1;flex-direction:column;min-width:0}
#cc-panel .cc-btname b{font-weight:600;overflow-wrap:anywhere}
#cc-panel .cc-btname small{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btbar{display:flex;align-items:center;gap:8px;margin-bottom:10px}
#cc-panel .cc-btbar>.cc-seg,#cc-panel .cc-btbar>.cc-poprow{flex:1;min-width:0}
#cc-panel .cc-btbar>.cc-poprow{justify-content:flex-start;font-size:12px;line-height:1.35}
#cc-panel .cc-btbar>.cc-radd{flex:none}
#cc-panel .cc-btviews{display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btviews>.cc-seg{flex:1;min-width:0}
#cc-panel .cc-btviews>.cc-help{margin:0}
#cc-panel .cc-bttr{width:auto;height:18px;margin:-3px 0;vertical-align:middle;image-rendering:pixelated}
#cc-panel .cc-bttype .type{display:inline-block;min-width:0;margin:0;vertical-align:1px;line-height:15px}
#cc-panel .cc-btball{display:inline-flex;align-items:center;gap:2px;vertical-align:bottom}
#cc-panel .cc-btball img{image-rendering:pixelated}
#cc-panel .cc-btic{vertical-align:-3px;image-rendering:pixelated}
#cc-panel .cc-btbadge{display:grid;flex:none;place-items:center}
#cc-panel .cc-draw{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#cc-panel .cc-draw>span{display:flex;align-items:center;gap:6px;min-width:0;padding:3px 6px 3px 2px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
#cc-panel .cc-draw>span.cc-sel{border-color:var(--acc)}
#cc-panel .cc-draw>span>span{display:flex;flex-direction:column;min-width:0}
#cc-panel .cc-draw b,#cc-panel .cc-draw small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cc-panel .cc-draw b{font-size:12.5px;font-weight:600}
#cc-panel .cc-draw small{font-size:11px;color:var(--dim)}
#cc-panel .cc-draw .cc-sel small{color:var(--acc)}
#cc-panel .cc-btg{display:grid;grid-template-columns:max-content minmax(0,1fr) minmax(56px,max-content);align-items:center;gap:4px 8px;min-width:0;font-size:12px}
#cc-panel .cc-btk{display:flex;flex-direction:column;justify-content:center;gap:2px;min-height:34px;line-height:1.15}
#cc-panel .cc-bthd{grid-column:1/-1;display:flex;align-items:center;gap:8px;margin-top:4px;font-size:11.5px;font-weight:600;color:var(--soft)}
#cc-panel .cc-bthd::after{content:"";flex:1;height:1px;background:var(--line)}
#cc-panel .cc-btl{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btp{font-size:14px;font-variant-numeric:tabular-nums}
#cc-panel .cc-btp.cc-btpct{font:20px/1 "Jersey 10",system-ui,sans-serif;letter-spacing:.5px}
#cc-panel .cc-btp small{margin-left:4px;font:11px/1 system-ui,sans-serif;letter-spacing:0;color:var(--dim)}
#cc-panel .cc-btsky .cc-px,#cc-panel .cc-btsky .cc-glyph{margin:0 2px;vertical-align:-3px}
#cc-panel .cc-btt{font-size:11px;color:var(--dim);white-space:nowrap;font-variant-numeric:tabular-nums}
#cc-panel .cc-btg .cc-ugsp{flex-wrap:wrap;gap:2px;min-width:0}
#cc-panel .cc-btout{opacity:.45}
#cc-panel .cc-btcut{opacity:.35;filter:grayscale(1)}
#cc-panel .cc-btsep{margin-left:8px}
#cc-panel .cc-bte{justify-self:end}
#cc-panel .cc-seg button[data-busy]::after{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
#cc-panel .cc-seg+.cc-bt{margin-top:8px}
#cc-panel .cc-btg>.cc-bte>[data-bt-which="back"]{max-width:92px;height:auto;min-height:32px;padding:4px 10px;line-height:1.2;white-space:normal}
#cc-panel .cc-btc{font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btlo{color:var(--bad)}
#cc-panel .cc-btkeeps{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;min-width:0}
#cc-panel .cc-btkeep{display:inline-flex;align-items:center;gap:4px;min-width:0}
#cc-panel .cc-btw{grid-column:2/-1;display:flex;align-items:center;gap:8px;min-width:0}
#cc-panel .cc-btw>.cc-bte{flex:none;margin-left:auto}
#cc-panel .cc-lvb{position:absolute;left:-2px;bottom:-3px;min-width:13px;padding:0 2px;border-radius:4px;background:rgba(14,18,28,.9);color:var(--dim);font:700 9.5px/13px system-ui,sans-serif;font-style:normal;text-align:center;pointer-events:none}
#cc-panel .cc-lvb.cc-lvup{color:var(--acc)}
#cc-panel .cc-try,#cc-panel .cc-btcast{margin-top:2px;padding-top:7px;border-top:1px solid var(--line)}
#cc-panel .cc-try{display:flex;flex-direction:column;gap:8px}
#cc-panel .cc-btcast{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;font-size:11.5px;color:var(--dim)}
#cc-panel .cc-btcast>b{font-size:12px;font-weight:600}
#cc-panel .cc-btcast>.cc-help{margin:0}
#cc-panel .cc-btcast>.cc-radd{margin-left:auto}
#cc-panel .cc-btcast>span{flex:0 0 100%}
#cc-panel .cc-btcast i{font:18px/16px "Jersey 10",system-ui,sans-serif;letter-spacing:.5px;color:var(--text)}
#cc-panel .cc-tryfold{display:flex;align-items:center;gap:6px}
#cc-panel .cc-tryfold>.cc-help{margin:0}
#cc-panel .cc-try>.cc-bar{margin:0}
#cc-panel .cc-try>.cc-bar[hidden]{display:block;visibility:hidden}
#cc-panel .cc-tryfigs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}
#cc-panel .cc-tryfigs>div{display:flex;flex-direction:column;gap:2px;min-width:0;white-space:nowrap}
#cc-panel .cc-tryfigs small{min-height:16px;font-size:11px;color:var(--dim)}
#cc-panel .cc-tryfigs b{height:20px;font-size:11.5px;font-weight:600;line-height:20px}
#cc-panel .cc-tryfigs i{font:22px/20px "Jersey 10",system-ui,sans-serif;letter-spacing:.5px}
#cc-panel .cc-tryfinds b i{font:18px/18px "Jersey 10",system-ui,sans-serif;letter-spacing:.5px}
#cc-panel .cc-tryfigs small:last-child{display:flex;flex-wrap:wrap;column-gap:6px;white-space:normal}
#cc-panel .cc-tryfigs em{font-style:normal;color:var(--faint)}
#cc-panel .cc-trybar,#cc-panel .cc-trydoes,#cc-panel .cc-trygrid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px}
#cc-panel .cc-trydoes{margin-top:-4px}
#cc-panel .cc-trydoes>div{display:flex;flex-direction:column;align-items:center;min-height:33px;font-size:10.5px;line-height:14px;white-space:nowrap}
#cc-panel .cc-trydoes i{align-self:flex-start;min-width:2px;height:3px;margin-bottom:2px;border-radius:2px;background:var(--acc)}
#cc-panel .cc-trydoes b{font-weight:500}
#cc-panel .cc-trydoes small{font-size:inherit;color:var(--dim)}
#cc-panel .cc-trym{position:relative;display:grid;place-items:center;min-width:0;height:44px;padding:0;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--dim);font:inherit;cursor:pointer}
#cc-panel .cc-trym:hover{border-color:var(--line2)}
#cc-panel .cc-trym.cc-new{border-style:dashed;border-color:var(--line2)}
#cc-panel .cc-trym.cc-sel{border-color:rgba(246,196,69,.7);background:rgba(246,196,69,.07)}
#cc-panel .cc-trym.cc-mod::after{content:"";position:absolute;top:4px;right:4px;width:6px;height:6px;border-radius:50%;background:var(--good)}
#cc-panel .cc-trygrid{grid-template-columns:repeat(5,minmax(0,1fr))}
#cc-panel .cc-trygrid .cc-trym{height:56px;padding:3px 2px 2px;background:var(--card2)}
#cc-panel .cc-trygrid.cc-tryfull{min-height:300px;align-content:start}
#cc-panel .cc-trym small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;line-height:14px}
#cc-panel .cc-tryed{display:flex;flex-direction:column;gap:8px;padding:8px;border:1px solid var(--line);border-radius:9px;background:var(--card)}
#cc-panel .cc-tryed .cc-ptogs,#cc-panel .cc-tryed .cc-pages{margin:0}
#cc-panel .cc-trybox{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
#cc-panel .cc-trybox .cc-search{flex:1 1 120px;width:120px;height:32px}
#cc-panel .cc-trybox .cc-radd{flex:none;background:var(--card2)}
#cc-panel .cc-trybox .cc-ptogs{flex:none;gap:4px}
#cc-panel .cc-trybox .cc-ptog{gap:3px;padding:0 5px}
#cc-panel .cc-trybox .cc-ptog .cc-ico{stroke-width:2}
#cc-panel .cc-trybox .cc-spark{width:12px;height:12px}
#cc-panel .cc-trybox select{flex:1 1 76px;width:76px;height:30px;font-size:12px}
#cc-panel .cc-trybox .cc-search+select{flex:none;width:94px;height:32px}
#cc-panel .cc-tryh{display:flex;align-items:center;gap:6px;min-width:0}
#cc-panel .cc-tryh>b{flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere}
#cc-panel .cc-tryed>small{margin-top:-6px;font-size:11.5px;color:var(--dim)}
#cc-panel .cc-tryh>.cc-radd{flex:none;background:var(--card2)}
#cc-panel .cc-tryrows{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:6px 8px;font-size:12px;color:var(--dim)}
#cc-panel .cc-tryrows .cc-seg button{gap:3px;padding:0 2px}
#cc-panel .cc-tryrows img{width:16px;height:16px;image-rendering:pixelated}
#cc-panel .cc-tryneed,#cc-panel .cc-tryfinds small{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px}
#cc-panel .cc-tryc{display:inline-flex;align-items:center;gap:2px}
#cc-panel .cc-tryc img{width:16px;height:16px;image-rendering:pixelated}
#cc-panel .cc-tryact{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
#cc-panel .cc-tryfinds{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}
#cc-panel .cc-tryskips{align-items:center}
#cc-panel .cc-tryfinds li{display:grid;grid-template-columns:34px minmax(0,1fr) max-content 60px 20px;align-items:center;gap:8px;font-size:12px}
#cc-panel .cc-tryfinds .cc-btname{word-break:keep-all}
#cc-panel .cc-tryfinds .cc-trytake{grid-area:2/2/auto/-1;margin-top:-4px;color:var(--dim)}
#cc-panel .cc-tryfinds .cc-btk{align-items:flex-end;font-size:11.5px;font-weight:600}
#cc-panel .cc-tryfinds .cc-radd{padding:0}
#cc-panel .cc-tryfinds .cc-qx{margin:0 -6px}
#cc-panel .cc-tryfinds.cc-tryplan li{grid-template-columns:34px minmax(0,1fr) fit-content(58%) 20px;row-gap:2px}
#cc-panel .cc-tryplan .cc-sp{grid-area:1/1/3/2}
#cc-panel .cc-tryplan .cc-qx{grid-area:1/4/3/5}
#cc-panel .cc-tryfinds.cc-tryplan .cc-trytake{grid-area:2/2/3/4;margin-top:0}
#cc-panel .cc-tryfinds.cc-tryplan .cc-btk{flex-flow:row wrap;justify-content:flex-end;align-items:baseline;gap:0 6px;min-height:0}
#cc-panel .cc-tryplan .cc-btk:last-child{grid-column:3/-1}
#cc-panel .cc-tryfinds.cc-tryplan .cc-tryall{grid-template-columns:minmax(0,1fr) 60px;padding-bottom:6px;border-bottom:1px solid var(--line)}
#cc-panel .cc-btsec{display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--line)}
#cc-panel .cc-btsh{font-size:12px;font-weight:600;color:var(--soft)}
#cc-panel .cc-btpk{display:grid;grid-template-columns:30px minmax(0,1fr) max-content;align-items:center;gap:6px 10px}
#cc-panel .cc-btpn{display:flex;flex-direction:column;gap:1px;min-width:0;line-height:1.25}
#cc-panel .cc-btpn b{display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px;min-width:0;font-weight:600}
#cc-panel .cc-btpn small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:var(--dim)}
#cc-panel .cc-pv+.cc-pv{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
#cc-panel .cc-pvh{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:8px;min-width:0;margin-bottom:2px}
#cc-panel .cc-pvh b{flex:none;font-weight:600}
#cc-panel .cc-pvh small{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;color:var(--dim)}
#cc-panel .cc-pvr{display:grid;grid-template-columns:64px minmax(0,1fr);align-items:center;gap:8px;margin-top:4px;font-size:12px}
#cc-panel .cc-pvs{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0}
#cc-panel .cc-pvm{display:inline-flex;align-items:center;gap:3px}
#cc-panel .cc-pvm small{font-size:11px;color:var(--dim);white-space:nowrap}
#cc-panel .cc-bets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#cc-panel .cc-bet{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--card2);font-variant-numeric:tabular-nums}
#cc-panel .cc-bet.cc-poor .cc-jsym,#cc-panel .cc-bet.cc-poor .cc-jbar,#cc-panel .cc-bet.cc-poor .cc-j7,#cc-panel .cc-btab tr.cc-poor .cc-jsym{opacity:.55}
#cc-panel .cc-bet.cc-poor b,#cc-panel .cc-btab tr.cc-poor>*{color:var(--faint)}
#cc-panel .cc-bet.cc-top{border-color:rgba(246,196,69,.75);background:rgba(246,196,69,.1)}
#cc-panel .cc-bet-h{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-bottom:2px}
#cc-panel .cc-bet-h b{font:24px/1 "Jersey 10",system-ui;color:var(--acc)}
#cc-panel .cc-bet-h span{min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:11px;color:var(--dim);white-space:nowrap}
#cc-panel .cc-jack{display:flex;flex-wrap:wrap;align-items:center;gap:5px;white-space:nowrap}
#cc-panel .cc-jack b{margin-left:auto;font:20px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-jack b.cc-okc{color:var(--good)}
#cc-panel .cc-jack b.cc-dim{color:var(--faint)}
#cc-panel .cc-jack small{font-size:10.5px;color:var(--faint)}
#cc-panel .cc-jack i{order:1;flex-basis:100%;margin-top:-3px;font-style:normal;font-size:11px;color:var(--acc)}
#cc-panel .cc-j7{font:18px/1 "Jersey 10",system-ui;color:#ff5d5d;letter-spacing:1px}
#cc-panel .cc-jbar{padding:2px 4px;border-radius:3px;background:#e8ecf8;color:#151a28;font:800 9.5px/1.1 system-ui,sans-serif;letter-spacing:.5px}
#cc-panel .cc-jsm{padding:1px 4px;border:1px solid var(--line2);border-radius:3px;color:var(--soft);font:700 10px/1.1 system-ui,sans-serif}
#cc-panel .cc-jsym{display:inline-flex;align-items:center;gap:1px}
#cc-panel .cc-jsym img{display:block}
#cc-panel .cc-btab .cc-jsym{margin-right:4px;vertical-align:-2px}
#cc-panel .cc-bet-f{margin-top:2px;padding-top:6px;border-top:1px solid var(--line);font-size:11px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc-panel .cc-btab,#cc-panel .cc-btab-cost{display:none}
#cc-panel .cc-btab{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
#cc-panel .cc-btab th,#cc-panel .cc-btab td{padding:6px 3px;text-align:right;white-space:nowrap;border-top:1px solid var(--line);font:18px/1 "Jersey 10",system-ui;color:var(--text)}
#cc-panel .cc-btab thead th{padding:0 3px 6px;border-top:0;font:600 11px/1.1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--dim)}
#cc-panel .cc-btab tbody th{text-align:left;color:var(--acc)}
#cc-panel .cc-btab td.cc-okc{color:var(--good)}
#cc-panel .cc-btab td.cc-dim{color:var(--faint)}
#cc-panel .cc-btab td i{margin-left:3px;font:normal 11px system-ui,sans-serif;color:var(--acc)}
#cc-panel .cc-btab td:nth-last-child(-n+2){font:12px/1 system-ui,sans-serif;color:var(--dim)}
#cc-panel .cc-btab tr.cc-top>*{background:rgba(246,196,69,.1)}
#cc-panel .cc-btab tr.cc-top>th{box-shadow:inset 2px 0 0 rgba(246,196,69,.75)}
#cc-toast{position:fixed;left:50%;top:18px;z-index:100000;transform:translate(-50%,-12px);opacity:0;pointer-events:none;padding:9px 16px;border-radius:12px;background:#171c2b;border:1px solid #f6c445;color:#eef1f8;font:600 13px/1.4 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.5);visibility:hidden;transition:opacity .2s,transform .2s,visibility 0s .2s}
#cc-toast.cc-show{opacity:1;transform:translate(-50%,0);visibility:visible;transition:opacity .2s,transform .2s}
#cc-toast.cc-undo{display:flex;align-items:center;gap:12px;padding:5px 5px 5px 16px}
#cc-toast.cc-show button{pointer-events:auto}
#cc-toast button{flex:none;height:32px;padding:0 14px;border:1px solid rgba(246,196,69,.5);border-radius:8px;background:rgba(246,196,69,.12);color:#f6c445;font:inherit;cursor:pointer}
#cc-toast button:hover{border-color:#f6c445}
#cc-toast button:focus-visible{outline:2px solid #f6c445;outline-offset:1px}
.dexcard .cc-dexadd{display:inline-flex;align-items:center;gap:4px;margin-right:6px;padding:4px 9px;border:1px solid #353e5d;border-radius:8px;background:#1f2538;color:#eef1f8;font:600 12px/1 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap}
.dexcard .cc-dexadd svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.dexcard .cc-dexadd:hover{border-color:#f6c445}
.dexcard .cc-dexadd.cc-in{border-color:#f6c445;color:#f6c445}
.gt-modal .cc-gt{color:var(--text-2,#c3c9d8);font-size:var(--fs-sm,18px);line-height:1.35}
.gt-modal .cc-gt-h{display:flex;align-items:center;gap:var(--s2,8px);margin:var(--s4,16px) 0 var(--s2,8px);font:inherit;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb);text-transform:uppercase;letter-spacing:.06em}
.gt-modal .cc-gt-rec{display:flex;align-items:center;gap:var(--s3,12px);padding:var(--s2,8px) var(--s3,12px);border-radius:var(--r-sm,10px);background:var(--sunken,#10131f)}
.gt-modal .cc-gt-rec>img{flex:0 0 auto;width:40px;height:40px;image-rendering:pixelated}
.gt-modal .cc-gt-rec span{white-space:nowrap}
.gt-modal .cc-gt-rec b{color:var(--text,#eef1f8);font-weight:400}
.gt-modal .cc-gt-rec small{display:block;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb)}
.gt-modal .cc-gt .cc-up{color:var(--green,#4cc96a)}
.gt-modal .cc-gt .cc-dn{color:var(--danger-text,#ff8a8a)}
.gt-modal .cc-gt .cc-gt-warn{color:var(--yellow,#ffcb05)}
.gt-modal .cc-gt-ds{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--s2,8px);margin-top:var(--s2,8px)}
.gt-modal .cc-gt-d{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;padding:10px 2px 6px;border:2px solid transparent;border-radius:var(--r-sm,10px);background:var(--panel-2,#252a3d);font-size:var(--fs-micro,14px);line-height:1.2;white-space:nowrap;overflow:hidden}
.gt-modal .cc-gt-d .n{position:absolute;top:4px;left:6px;font-family:var(--font-pixel,inherit);color:var(--muted,#9aa3bb)}
.gt-modal .cc-gt-d img{width:32px;height:32px;image-rendering:pixelated}
.gt-modal .cc-gt-d small{font-size:inherit}
.gt-modal .cc-gt-d.cc-hate{border-color:var(--green,#4cc96a)}
.gt-modal .cc-gt-d.cc-both{border-color:var(--yellow,#ffcb05);background:var(--panel-3,#2e3550)}
.gt-modal .cc-gt-sum,.gt-modal .cc-gt-note{margin:var(--s2,8px) 0 0;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb);text-align:center}
.gt-modal .cc-gt-sum span{white-space:nowrap}
.gt-modal .cc-gt-sum i{display:inline-block;width:10px;height:10px;margin-right:4px;border:2px solid var(--green,#4cc96a);border-radius:3px;vertical-align:-1px}
.gt-modal .cc-gt-sum i.cc-best{border-color:var(--yellow,#ffcb05)}
.cmax-modal .cc-cm{margin-top:var(--s3,12px);padding:var(--s2,8px) var(--s3,12px) var(--s3,12px);border:2px solid var(--line,#333b55);border-radius:var(--r-sm,10px);background:var(--panel-2,#252a3d);color:var(--text,#eef1f8);font-size:var(--fs-sm,18px);line-height:1.35}
.cmax-modal .cc-cm-h{display:flex;align-items:center;gap:var(--s2,8px)}
.cmax-modal .cc-cm-h b{font-weight:600}
.cmax-modal .cc-cm .cc-def{margin-left:auto;font-size:var(--fs-caption,16px);color:var(--yellow,#ffcb05);white-space:nowrap}
.cmax-modal .cc-cm small{display:block;min-height:2.7em;font-size:var(--fs-caption,16px);color:var(--muted,#9aa3bb)}
.cmax-modal .cc-cm img{flex:none;width:24px;height:24px;image-rendering:pixelated}
.cmax-modal .cc-cm small img{width:20px;height:20px;vertical-align:-4px}
.cmax-modal .cc-cm-r{display:flex;align-items:center;gap:var(--s2,8px);margin:10px 0}
.cmax-modal .cc-cm-r[hidden]{display:none}
.cmax-modal .cc-cm-t{position:relative;flex:1;height:20px}
.cmax-modal .cc-cm-t>span{position:absolute;inset:0;border-radius:4px;background:#5a3c17;overflow:hidden}
.cmax-modal .cc-cm-t i{position:absolute;top:0;bottom:0}
.cmax-modal .cc-cm-t .cc-rare{left:var(--cc-lo);right:0;background:#2f55d4}
.cmax-modal .cc-cm-t .cc-pick{left:var(--cc-lo);right:calc(100% - var(--cc-hi));background:repeating-linear-gradient(-45deg,#2f55d4 0 6px,#5a3c17 6px 12px)}
.cmax-modal .cc-cm-t .cc-best{left:var(--cc-best);width:3px;margin-left:-1.5px;background:var(--yellow,#ffcb05)}
.cmax-modal .cc-cm-t .cc-at{top:-5px;bottom:-5px;left:var(--cc-at);width:10px;margin-left:-5px;border-radius:4px;background:#fff;box-shadow:0 0 0 2px #0008;pointer-events:none}
.cmax-modal .cc-cm-t input{position:absolute;inset:-10px -5px;width:calc(100% + 10px);height:40px;margin:0;opacity:0;cursor:pointer;-webkit-appearance:none;appearance:none}
.cmax-modal .cc-cm-t input::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:40px}
.cmax-modal .cc-cm-t input::-moz-range-thumb{width:10px;height:40px;border:0}
.cmax-modal .cc-cm-t input:focus-visible+.cc-at{box-shadow:0 0 0 2px #0008,0 0 0 4px var(--yellow,#ffcb05)}
.ot-link:has(>.cc-ot){flex-wrap:wrap}
.ot-link>.cc-ot{flex:0 0 100%;text-align:center;font-size:var(--fs-caption,16px);line-height:1.35;color:var(--muted,#9aa3bb)}
.ot-link .cc-ot-done{color:var(--green,#4cc96a)}
.ot-dlg .cc-otp b{color:var(--yellow,#ffcb05)}
.ot-dlg .cc-otp b small{color:var(--muted,#9aa3bb)}
.ti-menu>.cc-cast{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;align-content:center;column-gap:var(--s3,12px);box-sizing:border-box;min-height:96px;padding:var(--s3,12px) var(--s4,16px);border-radius:var(--r-sm,10px);background:var(--panel,#1b2033);font-size:var(--fs-sm,18px);line-height:1.3;color:var(--muted,#9aa3bb)}
.px .ti-menu>.cc-cast{border-radius:0;clip-path:var(--r3o)}
.cc-cast>*{grid-column:2}
.cc-cast>img{grid-area:1/1/span 5;justify-self:center;min-width:56px;object-fit:contain;image-rendering:pixelated}
.cc-cast>b{font-size:var(--fs-body,20px);color:var(--text,#fff)}
.cc-cast>small{font-size:var(--fs-caption,16px);font-variant-numeric:tabular-nums}
.cc-cast em{font-style:normal;font-size:1.25em;line-height:1}
.cc-cast.cc-wait>b{color:var(--yellow,#ffcb05)}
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
#cc-btn{right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px))}
#cc-panel{left:8px!important;right:8px!important;top:auto!important;bottom:calc(84px + env(safe-area-inset-bottom,0px) + var(--cc-lift,0px))!important;width:auto;height:68vh;height:68dvh;max-height:calc(100vh - 100px - var(--cc-lift,0px));max-height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px) - var(--cc-lift,0px));border-radius:16px;transition:height .2s ease,bottom .2s ease}
#cc-panel.cc-full{height:calc(100vh - 100px);height:calc(100dvh - 100px - env(safe-area-inset-bottom,0px) - env(safe-area-inset-top,0px))}
#cc-panel.cc-drag{transition:none}
#cc-panel .cc-grab{display:flex}
#cc-panel .cc-resize{position:relative;left:auto;right:auto;bottom:auto;flex:none;height:18px}
#cc-panel .cc-resize::after{bottom:7px;opacity:1}
#cc-panel .cc-head{height:38px;cursor:default}
#cc-panel .cc-logo{width:22px;height:22px}
#cc-panel .cc-tabs{display:flex;gap:4px;padding:0 6px 6px}
#cc-panel .cc-tabs button{flex:1 1 0;flex-direction:row;gap:6px;height:44px}
#cc-panel .cc-tabs button>span:last-child{display:none}
#cc-panel .cc-tabs button.cc-sel{flex:2.5 1 0}
#cc-panel .cc-tabs button.cc-sel>span:last-child{display:block;font-size:12.5px}
#cc-panel .cc-qtop{padding:6px 6px 0}
#cc-panel .cc-sugs{left:6px;right:6px;top:44px}
#cc-panel .cc-body{padding:8px 2px 10px 8px;gap:8px}
#cc-panel .cc-sec{padding:10px}
#cc-panel .cc-status{padding:0 6px 6px}
#cc-panel .cc-statebar{gap:6px;padding:4px 4px 4px 6px}
#cc-panel .cc-statet{height:46px}
#cc-panel .cc-statet>b{line-height:17px}
#cc-panel .cc-stat{line-height:14px}
#cc-panel .cc-routes{margin:0 -4px}
#cc-panel .cc-route{margin-top:14px}
#cc-panel .cc-n::before{content:"";position:absolute;inset:-5px -1.5px}
#cc-panel .cc-btviews{gap:4px}
#cc-panel .cc-btviews .cc-seg button{padding:0 3px;font-size:11.5px}
#cc-panel .cc-bth .cc-qadd{gap:0;width:32px;padding:0;font-size:0}
#cc-panel .cc-bth .cc-qadd .cc-ico{width:16px;height:16px}
#cc-panel .cc-statei{width:24px;height:24px}
#cc-panel .cc-statei .cc-px{transform:scale(.75)}
#cc-panel .cc-power{height:32px;padding:0 8px}
#cc-panel .cc-statebar[data-state="good"] .cc-power{gap:0;width:36px;padding:0;font-size:0}
#cc-panel .cc-mode button,#cc-panel .cc-mode .cc-stepseg{height:34px}
#cc-panel .cc-pop{top:40px}
#cc-panel .cc-search,#cc-panel :is(.cc-dextop,.cc-trybox) select{font-size:16px}
#cc-panel .cc-trybox .cc-search{order:-2}
#cc-panel .cc-trybox .cc-radd{order:-1}
#cc-panel .cc-trybox .cc-ptogs{order:1;flex:1 0 100%;gap:6px}
#cc-panel .cc-trybox .cc-ptog{padding:0 12px}
#cc-panel .cc-trybox select,#cc-panel .cc-trybox .cc-search+select{order:2;flex:1 1 0;width:0;height:34px}
#cc-panel .cc-bets{display:none}
#cc-panel .cc-btab{display:table}
#cc-panel .cc-btab-cost{display:inline}
#cc-toast{width:max-content;max-width:calc(100vw - 24px)}
#cc-toast.cc-undo{top:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px))}
.dexcard .dc-head:has(.cc-dexadd){flex-wrap:wrap;row-gap:6px}
}
/* A low window, as a phone on its side: the panel takes its height, over the button, and the status one line, so the lists under the search keep a place */
@media (min-width:641px) and (max-height:430px){
#cc-panel{bottom:8px;max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px)}
#cc-panel .cc-stat{-webkit-line-clamp:1}
}
/* A finger's targets: 32px at least, small ones by an unseen margin around what is drawn, inside the space next to them */
@media (pointer:coarse){
#cc-panel .cc-seg button,#cc-panel .cc-dexbar .cc-seg button,#cc-panel .cc-seg .cc-stepseg,#cc-panel .cc-mode button,#cc-panel .cc-mode .cc-stepseg{height:34px}
#cc-panel .cc-stepseg .cc-stepin{width:32px;height:32px}
#cc-panel .cc-help{position:relative;width:32px;height:32px}
#cc-panel .cc-help::after{content:"";position:absolute;inset:-4px}
#cc-panel .cc-btviews>.cc-help::after{right:-2px}
#cc-panel .cc-num,#cc-panel .cc-ptog,#cc-panel .cc-pqty,#cc-panel .cc-prow>.cc-radd,#cc-panel .cc-label .cc-podds,#cc-panel .cc-ugfoot>.cc-radd{height:32px}
#cc-panel .cc-renew>button{width:34px;height:34px}
#cc-panel .cc-link,#cc-panel .cc-foldbtn,#cc-panel .cc-updchip,#cc-panel .cc-grab{position:relative}
#cc-panel .cc-link::after{content:"";position:absolute;inset:-4px -2px}
#cc-panel .cc-foldbtn::after{content:"";position:absolute;inset:-8px -2px}
#cc-panel .cc-updchip::after{content:"";position:absolute;inset:-5px 0}
#cc-panel .cc-grab::after{content:"";position:absolute;top:0;left:50%;width:120px;height:32px;margin-left:-60px}
.dexcard .cc-dexadd{min-height:32px}
}
@media (prefers-reduced-motion:reduce){#cc-panel,#cc-panel *,#cc-toast{transition:none!important}}
`;

