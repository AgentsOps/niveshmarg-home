/**
 * Styles for the GoCharting page's own panels, matched to GoCharting's chrome: Inter, white /
 * near-black surfaces, 1px #e5e7eb borders, 6px controls, the amber accent (#FFAA01) for the
 * active item and toggles, uppercase section labels. Everything is under `.gcx-`, so nothing
 * reaches into GoCharting's own DOM, except one rule hiding its dialogs' scroll bars.
 */

const CSS = `
.gcx-root{
  --gcx-bg:#ffffff;--gcx-panel:#ffffff;--gcx-sunken:#f7f8fa;--gcx-border:#e5e7eb;
  --gcx-text:rgb(21,23,30);--gcx-text-2:rgba(21,23,30,.8);--gcx-muted:rgba(21,23,30,.5);
  --gcx-divider:rgba(21,23,30,.12);--gcx-hover:rgba(21,23,30,.06);--gcx-btn-border:rgba(0,0,0,.15);
  --gcx-accent:rgb(255,170,1);--gcx-accent-bg:rgba(255,170,1,.2);--gcx-accent-ink:rgb(176,112,0);
  --gcx-up:#089981;--gcx-down:#F23645;--gcx-up-bg:rgba(8,153,129,.12);--gcx-down-bg:rgba(242,54,69,.12);
  --gcx-up-tint:rgba(8,153,129,.05);--gcx-down-tint:rgba(242,54,69,.05);--gcx-idle-tint:rgba(21,23,30,.04);
  --gcx-up-tint-hover:rgba(8,153,129,.09);--gcx-down-tint-hover:rgba(242,54,69,.09);--gcx-idle-tint-hover:rgba(21,23,30,.07);
  --gcx-info:#2962FF;--gcx-shadow:0 4px 10px rgba(0,0,0,.25);
  font-family:"GoCharting Numerals",Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  color:var(--gcx-text);font-size:13px;line-height:1.4;-webkit-font-smoothing:antialiased;
}
.gcx-root[data-gcx-theme="dark"]{
  --gcx-bg:rgb(15,15,20);--gcx-panel:rgb(15,15,20);--gcx-sunken:rgb(22,24,32);--gcx-border:rgb(30,34,48);
  --gcx-text:rgba(255,255,255,.9);--gcx-text-2:rgb(215,218,227);--gcx-muted:rgba(255,255,255,.5);
  --gcx-divider:rgba(255,255,255,.1);--gcx-hover:rgba(255,255,255,.06);--gcx-btn-border:rgba(255,255,255,.15);
  --gcx-accent-ink:rgb(255,170,1);--gcx-shadow:0 4px 14px rgba(0,0,0,.6);
  --gcx-up-tint:rgba(8,153,129,.08);--gcx-down-tint:rgba(242,54,69,.08);--gcx-idle-tint:rgba(255,255,255,.035);
  --gcx-up-tint-hover:rgba(8,153,129,.13);--gcx-down-tint-hover:rgba(242,54,69,.13);--gcx-idle-tint-hover:rgba(255,255,255,.07);
}
.gcx-root *{box-sizing:border-box}
.gcx-root button,.gcx-root input,.gcx-root select,.gcx-root textarea{font:inherit;color:inherit}

/* Right rail: mirrors GoCharting's 48px left drawing toolbar */
.gcx-rail{position:fixed;top:0;right:0;bottom:0;width:48px;z-index:30;display:flex;flex-direction:column;align-items:center;
  gap:4px;padding:6px 0;background:var(--gcx-bg);border-left:1px solid var(--gcx-border)}
.gcx-rail-btn{position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border:0;border-radius:6px;
  background:transparent;color:var(--gcx-text-2);cursor:pointer}
.gcx-rail-btn:hover{background:var(--gcx-hover);color:var(--gcx-text)}
.gcx-rail-btn.is-active{background:var(--gcx-accent-bg);color:var(--gcx-accent-ink)}
.gcx-rail-btn:focus-visible{outline:2px solid var(--gcx-accent);outline-offset:1px}
.gcx-rail-sep{width:24px;height:1px;background:var(--gcx-divider);margin:4px 0}
.gcx-rail-dot{position:absolute;top:5px;right:5px;width:7px;height:7px;border-radius:50%;background:var(--gcx-accent);box-shadow:0 0 0 2px var(--gcx-bg)}
.gcx-rail-dot.is-up{background:var(--gcx-up)}.gcx-rail-dot.is-down{background:var(--gcx-down)}

/* Docked panel between the chart and the rail */
.gcx-dock{position:fixed;top:0;bottom:0;right:48px;width:340px;z-index:29;display:flex;flex-direction:column;
  background:var(--gcx-panel);border-left:1px solid var(--gcx-border)}
.gcx-dock[hidden]{display:none}
/* A panel's own display (Nimo's flush body is a flex column) must never beat [hidden], or a
   closed panel stays on screen above the open one */
.gcx-root [hidden]{display:none!important}
.gcx-dock.is-floating{box-shadow:var(--gcx-shadow)}
.gcx-dock-head{display:flex;align-items:center;gap:8px;height:41px;padding:0 8px 0 14px;border-bottom:1px solid var(--gcx-border);flex:none}
.gcx-dock-title{margin:0;font-size:14px;font-weight:500;color:var(--gcx-text);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcx-dock-sub{font-size:12px;color:var(--gcx-muted);white-space:nowrap}
.gcx-dock-body{flex:1;min-height:0;overflow:auto;padding:12px 14px 16px}
.gcx-dock-body.is-flush{padding:0;display:flex;flex-direction:column;overflow:hidden}
.gcx-icon-btn{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;
  background:transparent;color:var(--gcx-text-2);cursor:pointer;flex:none;text-decoration:none}
.gcx-icon-btn:hover{background:var(--gcx-hover);color:var(--gcx-text)}

/* Building blocks */
.gcx-label{margin:16px 0 8px;font-size:11px;font-weight:300;letter-spacing:2px;text-transform:uppercase;color:var(--gcx-text-2)}
.gcx-label:first-child{margin-top:2px}
.gcx-muted{color:var(--gcx-muted)}
.gcx-up{color:var(--gcx-up)}.gcx-down{color:var(--gcx-down)}
.gcx-num{font-variant-numeric:tabular-nums}
.gcx-row{display:flex;align-items:center;gap:8px}
.gcx-row.is-between{justify-content:space-between}
.gcx-row.is-wrap{flex-wrap:wrap}
.gcx-grow{flex:1;min-width:0}
.gcx-divider{height:1px;background:var(--gcx-divider);margin:12px 0}
.gcx-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border:1px solid var(--gcx-btn-border);
  border-radius:6px;background:transparent;color:var(--gcx-text);font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap;text-decoration:none}
.gcx-btn:hover{background:var(--gcx-hover)}
.gcx-btn:disabled{opacity:.45;cursor:default;background:transparent}
.gcx-btn.is-small{height:26px;padding:0 9px;font-size:12px}
.gcx-confirm-text{margin:0;font-size:13px;line-height:1.5;white-space:pre-line}
.gcx-confirm-actions{display:flex;justify-content:flex-end;gap:8px;width:100%}
.gcx-btn.is-block{width:100%}
.gcx-btn.is-primary{background:var(--gcx-accent);border-color:var(--gcx-accent);color:rgb(21,23,30)}
.gcx-btn.is-primary:hover{filter:brightness(.96)}
.gcx-btn.is-buy{background:var(--gcx-up);border-color:var(--gcx-up);color:#fff}
.gcx-btn.is-sell{background:var(--gcx-down);border-color:var(--gcx-down);color:#fff}
.gcx-btn.is-danger{color:var(--gcx-down);border-color:rgba(242,54,69,.45)}
.gcx-btn.is-buy:hover,.gcx-btn.is-sell:hover{filter:brightness(.95)}
.gcx-seg{display:inline-flex;border:1px solid var(--gcx-btn-border);border-radius:6px;overflow:hidden}
.gcx-seg button{height:28px;padding:0 10px;border:0;background:transparent;font-size:12px;font-weight:500;color:var(--gcx-text-2);cursor:pointer}
.gcx-seg button+button{border-left:1px solid var(--gcx-btn-border)}
.gcx-seg button.is-active{background:var(--gcx-accent-bg);color:var(--gcx-accent-ink)}
.gcx-item{display:flex;align-items:center;gap:10px;width:100%;padding:9px 6px;border:0;border-radius:6px;background:transparent;
  text-align:left;font-size:13px;color:var(--gcx-text);cursor:pointer}
.gcx-item:hover{background:var(--gcx-hover)}
.gcx-item.is-active{background:var(--gcx-accent-bg)}
.gcx-item-sub{font-size:12px;color:var(--gcx-muted)}
.gcx-item-wrap{display:flex;align-items:center;gap:2px}
.gcx-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.gcx-btn.is-small{height:26px;padding:0 9px;font-size:12px}
.gcx-link-btn{border:0;background:none;padding:0;color:var(--gcx-accent-ink);font-size:12px;cursor:pointer}
.gcx-link-btn:hover{text-decoration:underline}

/* Trader bar above the chart: the trend strip and the market context */
.gcx-traderbar{position:fixed;top:0;left:0;right:48px;height:32px;z-index:28;display:flex;align-items:center;gap:14px;padding:0 10px;
  background:var(--gcx-bg);border-bottom:1px solid var(--gcx-border);font-size:12px;white-space:nowrap;overflow:hidden;font-variant-numeric:tabular-nums;
  container-type:inline-size}
.gcx-tb-strip,.gcx-tb-group{display:flex;align-items:center;gap:4px;flex:none}
.gcx-tb-group{gap:14px}
.gcx-traderbar .gcx-grow{flex:1 1 0;min-width:0}
.gcx-traderbar>*:not(.gcx-grow){flex:none}
/* Narrow chart (a drawer open): keep the trend and the headline numbers */
@container (max-width:900px){.gcx-tb-opt{display:none!important}}
@container (max-width:560px){.gcx-tb-opt2{display:none!important}}
.gcx-tb-label{color:var(--gcx-muted);margin-right:5px}
.gcx-tb-item{display:inline-flex;align-items:center;gap:2px}
.gcx-tb-item b{font-weight:600}
.gcx-tb-chip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border:1px solid var(--gcx-btn-border);border-radius:5px;
  background:transparent;color:var(--gcx-text-2);font-size:12px;cursor:pointer}
.gcx-tb-chip:hover{background:var(--gcx-hover)}
.gcx-tb-chip.is-current{border-color:var(--gcx-accent);background:var(--gcx-accent-bg)}
.gcx-tb-chip.is-up .gcx-tb-arrow{color:var(--gcx-up)}
.gcx-tb-chip.is-down .gcx-tb-arrow{color:var(--gcx-down)}
.gcx-tb-chip.is-mixed .gcx-tb-arrow{color:var(--gcx-accent-ink)}
.gcx-tb-arrow{font-size:10px;color:var(--gcx-muted)}
.gcx-tb-chip:focus-visible{outline:2px solid var(--gcx-accent);outline-offset:1px}
.gcx-item-wrap>.gcx-item{flex:1;min-width:0}
.gcx-learn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;border-radius:6px;color:var(--gcx-muted);text-decoration:none}
.gcx-learn:hover{background:var(--gcx-hover);color:var(--gcx-accent)}
.gcx-learn:focus-visible{outline:2px solid var(--gcx-accent);outline-offset:1px}
.gcx-swatch{width:10px;height:10px;border-radius:3px;flex:none}
.gcx-toggle{position:relative;width:30px;height:16px;flex:none;border-radius:8px;background:var(--gcx-divider);transition:background .15s}
.gcx-toggle::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .15s}
.gcx-toggle.is-on{background:var(--gcx-accent)}
.gcx-toggle.is-on::after{transform:translateX(14px)}
.gcx-range-row{display:flex;align-items:center;gap:10px;padding:6px 6px 6px 14px;font-size:13px;color:var(--gcx-text)}
.gcx-range{flex:none;width:110px;height:16px;margin:0;accent-color:var(--gcx-accent);cursor:pointer}
.gcx-range-value{flex:none;width:34px;text-align:right;font-size:12px;color:var(--gcx-muted);font-variant-numeric:tabular-nums}
.gcx-tag{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:4px;font-size:11px;font-weight:500;
  background:var(--gcx-hover);color:var(--gcx-text-2);white-space:nowrap}
.gcx-tag.is-up{background:var(--gcx-up-bg);color:var(--gcx-up)}
.gcx-tag.is-down{background:var(--gcx-down-bg);color:var(--gcx-down)}
.gcx-tag.is-accent{background:var(--gcx-accent-bg);color:var(--gcx-accent-ink)}
.gcx-tag.is-info{background:rgba(41,98,255,.12);color:var(--gcx-info)}
.gcx-card{border:1px solid var(--gcx-border);border-radius:9px;padding:12px;background:var(--gcx-panel)}
.gcx-card+.gcx-card{margin-top:8px}
.gcx-card.is-click{cursor:pointer}
.gcx-card.is-click:hover{border-color:var(--gcx-btn-border);background:var(--gcx-sunken)}
.gcx-card.is-active{border-color:var(--gcx-accent)}
/* Signal cards: a very light tint of the side while live (buy green, sell red), grey once finished */
.gcx-card.is-buy{background:var(--gcx-up-tint)}.gcx-card.is-buy.is-click:hover{background:var(--gcx-up-tint-hover)}
.gcx-card.is-sell{background:var(--gcx-down-tint)}.gcx-card.is-sell.is-click:hover{background:var(--gcx-down-tint-hover)}
.gcx-card.is-idle{background:var(--gcx-idle-tint)}.gcx-card.is-idle.is-click:hover{background:var(--gcx-idle-tint-hover)}
.gcx-card.is-skipped{opacity:.72}
.gcx-card.is-skipped:hover,.gcx-card.is-skipped.is-active{opacity:1}
.gcx-kv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}
.gcx-kv.is-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.gcx-kv dt{font-size:11px;color:var(--gcx-muted);margin:0}
.gcx-kv dd{margin:1px 0 0;font-size:13px;font-weight:500;font-variant-numeric:tabular-nums;color:var(--gcx-text)}
.gcx-note{padding:10px 12px;border-radius:6px;background:var(--gcx-sunken);color:var(--gcx-text-2);font-size:12px}
.gcx-note.is-error{background:var(--gcx-down-bg);color:var(--gcx-down)}
.gcx-note.is-ok{background:var(--gcx-up-bg);color:var(--gcx-up)}
.gcx-note a{color:inherit}
.gcx-empty{padding:28px 8px;text-align:center;color:var(--gcx-muted);font-size:13px}
.gcx-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.gcx-field>span{font-size:11px;color:var(--gcx-muted)}
.gcx-input,.gcx-select,.gcx-textarea{height:32px;width:100%;padding:0 10px;border:1px solid var(--gcx-btn-border);border-radius:6px;
  background:var(--gcx-panel);color:var(--gcx-text);font-size:13px;outline:none}
.gcx-textarea{height:auto;padding:8px 10px;resize:none;line-height:1.4}
.gcx-input:focus,.gcx-select:focus,.gcx-textarea:focus{border-color:var(--gcx-accent)}
.gcx-table{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
.gcx-table th{padding:6px 4px;text-align:right;font-weight:400;color:var(--gcx-muted);border-bottom:1px solid var(--gcx-divider);white-space:nowrap}
.gcx-table td{padding:7px 4px;text-align:right;border-bottom:1px solid var(--gcx-divider);white-space:nowrap}
.gcx-table th:first-child,.gcx-table td:first-child{text-align:left}
.gcx-table tr.is-click{cursor:pointer}
.gcx-table tr.is-click:hover td{background:var(--gcx-hover)}
.gcx-table tr.is-active td{background:var(--gcx-accent-bg)}
.gcx-spin{width:14px;height:14px;border:2px solid var(--gcx-divider);border-top-color:var(--gcx-accent);border-radius:50%;animation:gcx-spin .8s linear infinite;flex:none}
@keyframes gcx-spin{to{transform:rotate(360deg)}}
.gcx-meter{height:4px;border-radius:2px;background:var(--gcx-divider);overflow:hidden}
.gcx-meter>i{display:block;height:100%;background:var(--gcx-accent)}
.gcx-list{display:flex;flex-direction:column;gap:2px}

/* Ask Nimo */
.gcx-chat{flex:1;min-height:0;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px}
.gcx-msg{max-width:100%;font-size:13px;line-height:1.5;color:var(--gcx-text);word-wrap:break-word}
.gcx-msg p{margin:0 0 6px}.gcx-msg p:last-child{margin-bottom:0}
.gcx-msg ul{margin:0 0 6px;padding-left:18px}
.gcx-msg code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;padding:1px 4px;border-radius:4px;background:var(--gcx-hover)}
.gcx-msg.is-user{align-self:flex-end;max-width:85%;padding:8px 11px;border-radius:9px 9px 2px 9px;background:var(--gcx-accent-bg)}
.gcx-msg.is-error{color:var(--gcx-down)}
.gcx-msg-who{display:flex;align-items:center;gap:6px;margin-bottom:4px;font-size:12px;font-weight:500;color:var(--gcx-text-2)}
.gcx-avatar{width:20px;height:20px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;background:var(--gcx-accent);color:rgb(21,23,30)}
.gcx-tool{display:flex;align-items:center;gap:6px;margin:4px 0;font-size:12px;color:var(--gcx-muted)}
.gcx-tool.is-error{color:var(--gcx-down)}
.gcx-tool-dot{width:6px;height:6px;border-radius:50%;background:var(--gcx-up);flex:none}
.gcx-tool.is-error .gcx-tool-dot{background:var(--gcx-down)}
.gcx-chips{display:flex;flex-wrap:wrap;gap:6px}
.gcx-chip{height:28px;padding:0 10px;border:1px solid var(--gcx-btn-border);border-radius:14px;background:transparent;font-size:12px;color:var(--gcx-text-2);cursor:pointer}
.gcx-chip:hover{border-color:var(--gcx-accent);color:var(--gcx-text)}
/* Nimo's trade plan cards (entry, declined candidate, watch setups) */
.gcx-plans{display:flex;flex-direction:column;gap:8px;margin-top:10px}
.gcx-plan{display:flex;flex-direction:column;gap:4px;padding:9px 10px;border:1px solid var(--gcx-border);border-left:3px solid var(--gcx-muted);border-radius:6px;font-size:12px}
.gcx-plan.is-long{border-left-color:var(--gcx-up)}.gcx-plan.is-short{border-left-color:var(--gcx-down)}
.gcx-plan.is-declined{border-left-color:var(--gcx-muted)}
.gcx-plan-tag{font-size:11px;font-weight:600;letter-spacing:.4px;text-transform:uppercase;color:var(--gcx-text-2)}
.gcx-plan.is-entry .gcx-plan-tag{color:var(--gcx-accent-ink)}
.gcx-plan-trigger{font-size:13px;font-weight:500;color:var(--gcx-text)}
.gcx-plan-levels{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--gcx-text-2)}
.gcx-plan-levels b{font-weight:600;color:var(--gcx-text)}.gcx-plan-levels b.gcx-up{color:var(--gcx-up)}.gcx-plan-levels b.gcx-down{color:var(--gcx-down)}
.gcx-plan-odds{color:var(--gcx-text-2)}.gcx-plan-odds.is-negative{color:var(--gcx-down)}
.gcx-plan-warn{color:var(--gcx-down)}
.gcx-plan-actions{display:flex;justify-content:flex-end;gap:6px;margin-top:2px}
.gcx-plan-alert{color:var(--gcx-accent-ink)}
.gcx-composer{flex:none;padding:10px 12px 12px;border-top:1px solid var(--gcx-border)}
.gcx-composer-box{display:flex;align-items:flex-end;gap:6px;padding:6px 6px 6px 10px;border:1px solid var(--gcx-btn-border);border-radius:9px;background:var(--gcx-panel)}
.gcx-composer-box:focus-within{border-color:var(--gcx-accent)}
/* One line is as tall as the send button (30px), so the text sits on the button's centre line */
.gcx-composer textarea{flex:1;height:30px;min-height:30px;max-height:140px;border:0;outline:none;background:transparent;resize:none;font-size:13px;line-height:20px;padding:5px 0}
.gcx-send{width:30px;height:30px;border:0;border-radius:6px;background:var(--gcx-accent);color:rgb(21,23,30);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.gcx-send:disabled{opacity:.4;cursor:default}
.gcx-composer-foot{display:flex;justify-content:space-between;gap:8px;margin-top:6px;font-size:11px;color:var(--gcx-muted)}

/* Modal: GoCharting's dialog (white / near-black card, 8px radius, dimmed page) */
.gcx-modal-backdrop{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.4)}
.gcx-modal{display:flex;flex-direction:column;width:50vw;min-width:50vw;max-width:100%;height:60vh;max-height:60vh;border:1px solid var(--gcx-border);border-radius:8px;
  background:var(--gcx-panel);box-shadow:0 12px 32px rgba(0,0,0,.3);outline:none}
/* Narrow windows (phones, a split screen): half the width is too tight to read */
@media (max-width:720px){.gcx-modal{width:100%;min-width:0;height:80vh;max-height:80vh}}
.gcx-modal-head{display:flex;align-items:center;gap:8px;padding:12px 12px 12px 16px;border-bottom:1px solid var(--gcx-border)}
.gcx-modal-title{flex:1;min-width:0;margin:0;font-size:15px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gcx-modal-body{flex:1;min-height:0;overflow:auto;padding:4px 16px 16px}
.gcx-modal-foot{display:flex;justify-content:flex-end;gap:8px;padding:10px 16px;border-top:1px solid var(--gcx-border)}

/* AI check: donut + percentage on the signal card, details in the modal */
.gcx-donut{flex:none;display:block}
.gcx-donut-label{font-size:12px;font-weight:600;fill:var(--gcx-text)}
.gcx-ai-card{padding:10px 8px 10px 10px;border:1px solid var(--gcx-border);border-radius:6px;background:var(--gcx-sunken)}
.gcx-ai-head{display:flex;align-items:center;gap:12px;min-width:0}
.gcx-ai-head.is-modal{padding:12px 0 4px}
.gcx-ai-text{min-width:0;display:flex;flex-direction:column;gap:3px}
.gcx-ai-pct{display:flex;align-items:baseline;gap:6px}
.gcx-ai-pct strong{font-size:22px;font-weight:700;line-height:1;color:var(--gcx-text)}
.gcx-ai-head.is-modal .gcx-ai-pct strong{font-size:28px}
.gcx-ai-pct span{font-size:12px;color:var(--gcx-muted)}
.gcx-ai-stats{display:flex;flex-wrap:wrap;gap:2px 10px;font-size:12px;color:var(--gcx-text-2)}
.gcx-ai-stats>span{display:inline-flex;align-items:center;gap:4px}
.gcx-ai-dot{display:inline-block;width:6px;height:6px;border-radius:50%;flex:none}
.gcx-ai-meta{font-size:11px;color:var(--gcx-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcx-ai-info{flex:none;margin:-4px 0 0}
.gcx-ai-summary{margin:8px 0 0;font-size:12px;line-height:1.5;color:var(--gcx-text-2)}
.gcx-ai-summary.is-clamped{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.gcx-ai-details .gcx-ai-summary{font-size:13px}
.gcx-ai-breakdown{padding:8px 10px;border-radius:6px;background:var(--gcx-sunken);font-size:12px}
.gcx-ai-brow{display:flex;justify-content:space-between;gap:12px;padding:2px 0;color:var(--gcx-text-2)}
.gcx-ai-brow.is-total{margin-top:4px;padding-top:6px;border-top:1px solid var(--gcx-divider);font-weight:600;color:var(--gcx-text)}
.gcx-term{display:flex;align-items:flex-start;gap:10px;padding:8px 2px 8px 6px;border-bottom:1px solid var(--gcx-divider)}
.gcx-term:last-child{border-bottom:0}
.gcx-term-abbr{flex:none;min-width:52px;height:22px;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;
  border:1px solid var(--gcx-btn-border);border-radius:4px;font-size:12px;font-weight:600;letter-spacing:.3px;color:var(--gcx-text);
  font-variant-numeric:tabular-nums}
.gcx-term-full{font-weight:500;margin-bottom:1px}
.gcx-term .gcx-icon-btn{flex:none;margin-top:-2px}
.gcx-mono{font-variant-numeric:tabular-nums;font-family:"GoCharting Numerals",ui-monospace,SFMono-Regular,Menlo,monospace}
.gcx-ai-reasons{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:1.5;color:var(--gcx-text-2)}
.gcx-ai-reasons li{display:flex;align-items:flex-start;gap:8px}
.gcx-ai-reasons .gcx-ai-dot{margin-top:6px}
.gcx-ai-note{margin:12px 0 0;font-size:12px}
/* Trade panel: GoCharting's own Trade panel (spin fields, Market | Limit, TP / SL in ticks, big
   Buy / Sell in its trade colours #008468 / #a41029) */
.gcx-trade{display:flex;flex-direction:column;gap:14px}
.gcx-trade [hidden]{display:none!important}
.gcx-trade-symbol{display:flex;align-items:flex-start;gap:8px;padding-bottom:12px;border-bottom:1px solid var(--gcx-divider)}
.gcx-trade-name{font-size:15px;font-weight:600;color:var(--gcx-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcx-trade-quote{margin-top:2px;font-size:12px;color:var(--gcx-text-2)}
.gcx-seg.is-block{display:flex;width:100%}
.gcx-seg.is-block button{flex:1;height:32px}
.gcx-spin-field{display:flex;align-items:stretch;height:34px;border:1px solid var(--gcx-btn-border);border-radius:6px;background:var(--gcx-panel);overflow:hidden}
.gcx-spin-field:focus-within{border-color:var(--gcx-accent)}
.gcx-spin-input{flex:1;min-width:0;border:0;outline:none;background:transparent;padding:0 8px;text-align:center;font-size:13px;font-variant-numeric:tabular-nums}
.gcx-spin-unit{display:flex;align-items:center;padding-right:8px;font-size:12px;color:var(--gcx-muted)}
.gcx-step{width:34px;flex:none;border:0;background:var(--gcx-sunken);color:var(--gcx-text-2);font-size:16px;line-height:1;cursor:pointer}
.gcx-step:first-child{border-right:1px solid var(--gcx-btn-border)}
.gcx-step:last-child{border-left:1px solid var(--gcx-btn-border)}
.gcx-step:hover{background:var(--gcx-hover);color:var(--gcx-text)}
.gcx-brackets{display:flex;flex-direction:column;border:1px solid var(--gcx-border);border-radius:6px}
.gcx-bracket+.gcx-bracket{border-top:1px solid var(--gcx-border)}
.gcx-bracket-head{display:flex;align-items:center;gap:8px;width:100%;height:38px;padding:0 10px;border:0;background:transparent;font-size:13px;font-weight:500;color:var(--gcx-text);cursor:pointer;text-align:left}
.gcx-bracket-head:hover{background:var(--gcx-hover)}
.gcx-bracket.is-tp .gcx-bracket-head .gcx-grow::before,.gcx-bracket.is-sl .gcx-bracket-head .gcx-grow::before{content:"";display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:2px;vertical-align:1px}
.gcx-bracket.is-tp .gcx-bracket-head .gcx-grow::before{background:var(--gcx-up)}
.gcx-bracket.is-sl .gcx-bracket-head .gcx-grow::before{background:var(--gcx-down)}
.gcx-bracket-body{display:flex;flex-direction:column;gap:8px;padding:0 10px 10px}
.gcx-bracket-at{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;font-size:12px}
.gcx-bracket-line{display:flex;gap:6px;align-items:baseline;white-space:nowrap}
.gcx-bracket-line:last-child{justify-content:flex-end;font-weight:500}
.gcx-trade-meta{font-size:12px}
.gcx-trade-sides{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gcx-trade-side{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:52px;border:0;border-radius:6px;color:#fff;cursor:pointer;transition:filter .12s,box-shadow .12s}
/* white on both themes: beats the panel's own .gcx-root button{color:inherit} */
.gcx-root .gcx-trade-side.is-buy{background:#008468;color:#fff}
.gcx-root .gcx-trade-side.is-sell{background:#a41029;color:#fff}
.gcx-trade-side:hover{filter:brightness(1.08)}
.gcx-trade-side:disabled{opacity:.45;cursor:default;filter:none}
.gcx-trade-side:focus-visible,.gcx-trade-side.is-armed{box-shadow:0 0 0 2px var(--gcx-panel),0 0 0 4px var(--gcx-accent)}
.gcx-trade-side-label{font-size:15px;font-weight:600;letter-spacing:.2px}
.gcx-trade-side-sub{font-size:11px;opacity:.9;font-variant-numeric:tabular-nums;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;padding:0 6px}
.gcx-trade-pos{display:flex;flex-direction:column;gap:6px}
.gcx-trade-posrow{display:flex;align-items:center;gap:8px;font-size:13px}
.gcx-trade-flat{font-size:12px}
.gcx-trade-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.gcx-trade-actions .gcx-btn{height:30px}
.gcx-trade-hint{margin:0;font-size:11px;line-height:1.5}
/* Sell / Buy in GoCharting's header (our own buttons there, in its trade colours) */
[data-gcx-trade]{color:#fff!important;border-radius:4px!important;padding:0 12px!important;font-weight:600!important;margin:0 2px!important}
[data-gcx-trade="buy"]{background:#008468!important}
[data-gcx-trade="sell"]{background:#a41029!important}
[data-gcx-trade]:hover{filter:brightness(1.1)}
/* Group: Sell Buy | Fix candles | */
[data-gcx-fix-candles]{position:relative;margin:0 8px!important;padding:0 10px!important}
[data-gcx-fix-candles]::before,[data-gcx-fix-candles]::after{content:"";position:absolute;top:22%;bottom:22%;width:1px;background:rgba(128,128,128,.35)}
[data-gcx-fix-candles]::before{left:0}
[data-gcx-fix-candles]::after{right:0}

/* Toast: a GoCharting-style notice above the chart's bottom bar */
.gcx-toast{position:fixed;left:50%;bottom:44px;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:8px;max-width:min(560px,calc(100vw - 120px));
  padding:8px 6px 8px 12px;border:1px solid var(--gcx-border);border-radius:6px;background:var(--gcx-panel);box-shadow:var(--gcx-shadow);font-size:13px;color:var(--gcx-text)}
.gcx-toast-dot{width:8px;height:8px;border-radius:50%;background:var(--gcx-info);flex:none}
.gcx-toast.is-up .gcx-toast-dot{background:var(--gcx-up)}.gcx-toast.is-down .gcx-toast-dot{background:var(--gcx-down)}

/* Symbol search popup (features/symbolSearch.ts) */
.gcx-search-backdrop{position:fixed;inset:0;z-index:61;display:flex;align-items:flex-start;justify-content:center;padding:10vh 24px 24px;
  background:rgba(0,0,0,.28);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
.gcx-search{display:flex;flex-direction:column;width:min(900px,100%);max-height:min(660px,80vh);border:1px solid var(--gcx-border);border-radius:12px;overflow:hidden;
  background:radial-gradient(120% 70% at 0% 0%,rgba(255,170,1,.10),transparent 55%),var(--gcx-panel);box-shadow:0 18px 50px rgba(0,0,0,.28)}
.gcx-root[data-gcx-theme="dark"] .gcx-search{background:radial-gradient(120% 70% at 0% 0%,rgba(255,170,1,.07),transparent 55%),var(--gcx-panel);box-shadow:0 18px 50px rgba(0,0,0,.7)}
.gcx-search-head{display:flex;align-items:center;gap:12px;padding:18px 20px 16px 24px}
.gcx-search-field{flex:1;min-width:0;display:flex;align-items:center;gap:10px;height:46px;padding:0 12px 0 14px;border:1px solid var(--gcx-border);border-radius:10px;
  background:var(--gcx-sunken);cursor:text}
.gcx-search-field:focus-within{border-color:var(--gcx-accent);box-shadow:0 0 0 3px var(--gcx-accent-bg)}
.gcx-search-icon{display:flex;color:var(--gcx-muted)}
.gcx-search-input{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;font-size:17px!important;font-weight:500;letter-spacing:.2px}
.gcx-search-input::placeholder{color:var(--gcx-muted);font-weight:400}
.gcx-search-clear{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:50%;background:var(--gcx-muted);
  color:var(--gcx-panel)!important;cursor:pointer;flex:none}
.gcx-search-clear:hover{background:var(--gcx-text-2)}
.gcx-search-close{width:34px;height:34px}
.gcx-search-tabs{display:flex;align-items:flex-end;gap:4px;padding:0 24px;border-bottom:1px solid var(--gcx-border);overflow-x:auto;overflow-y:hidden;scrollbar-width:none;flex:none}
.gcx-search-tabs::-webkit-scrollbar,.gcx-search-list::-webkit-scrollbar{display:none}
.gcx-search-tab{position:relative;height:38px;padding:0 9px;border:0;background:transparent;color:var(--gcx-text-2);font-size:14px!important;cursor:pointer;white-space:nowrap}
.gcx-search-tab:hover{color:var(--gcx-text)}
.gcx-search-tab.is-active{color:var(--gcx-text);font-weight:500}
.gcx-search-tab.is-active::after{content:"";position:absolute;left:6px;right:6px;bottom:0;height:2px;border-radius:2px;background:var(--gcx-text)}
.gcx-search-tab:focus-visible{outline:2px solid var(--gcx-accent);outline-offset:-2px;border-radius:4px}
.gcx-search-list{flex:1;min-height:120px;overflow:auto;scrollbar-width:none}
.gcx-search-section{padding:10px 24px 6px;font-size:11px;font-weight:300;letter-spacing:2px;text-transform:uppercase;color:var(--gcx-text-2)}
.gcx-search-row{display:grid;grid-template-columns:52px minmax(110px,170px) minmax(0,1fr) auto 20px;align-items:center;gap:12px;height:43px;padding:0 20px 0 24px;
  border-bottom:1px solid var(--gcx-divider);cursor:pointer}
.gcx-search-row.is-active{background:var(--gcx-hover)}
.gcx-search-marks{position:relative;display:flex;align-items:center;height:20px}
.gcx-search-initial{width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:600;
  box-shadow:0 0 0 2px var(--gcx-panel)}
.gcx-search-flag,.gcx-search-coin{position:relative;margin-left:-5px;width:18px;height:18px;border-radius:50%;box-shadow:0 0 0 2px var(--gcx-panel);flex:none}
.gcx-search-flag{background:linear-gradient(#FF9933 0 33.4%,#FFFFFF 33.4% 66.6%,#138808 66.6%)}
.gcx-search-flag::after{content:"";position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border:1px solid #000080;border-radius:50%;box-sizing:border-box}
.gcx-search-coin{display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff}
.gcx-search-coin.is-usd{background:#26A17B}.gcx-search-coin.is-inr{background:#3B5BDB}
.gcx-search-symbol{font-size:14px;font-weight:600;color:var(--gcx-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcx-search-desc{font-size:13px;color:var(--gcx-text-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gcx-search-venue{font-size:12px;color:var(--gcx-muted);text-transform:uppercase;letter-spacing:.3px;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis}
.gcx-search-chip{width:20px;height:20px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:var(--gcx-text);color:var(--gcx-panel);
  font-size:10px;font-weight:700}
.gcx-search-row.is-current .gcx-search-symbol::after{content:"";display:inline-block;width:6px;height:6px;margin-left:8px;border-radius:50%;background:var(--gcx-accent);vertical-align:middle}
.gcx-search-note{padding:28px 24px;color:var(--gcx-muted);font-size:13px;text-align:center}
.gcx-search-note.is-error{color:var(--gcx-down)}
.gcx-search-foot{display:flex;align-items:center;gap:22px;padding:10px 24px;border-top:1px solid var(--gcx-border);background:var(--gcx-sunken);flex:none}
.gcx-search-hint{display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--gcx-muted)}
.gcx-search-hint kbd{min-width:28px;height:22px;padding:0 7px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--gcx-btn-border);
  border-bottom-width:2px;border-radius:5px;background:var(--gcx-panel);color:var(--gcx-text-2);font:500 11px/1 inherit}
/* GoCharting's own dialogs (Compare, settings: its base modal) overflow their box by a few px and
   show a scroll bar for it; they still scroll, without the bar */
[data-basemodal-overlay] > div{scrollbar-width:none}
[data-basemodal-overlay] > div::-webkit-scrollbar{display:none}
@media (max-width:720px){
  .gcx-search-backdrop{padding:12px}
  .gcx-search-row{grid-template-columns:44px minmax(90px,1fr) auto;padding:0 14px}
  .gcx-search-desc,.gcx-search-chip{display:none}
  .gcx-search-foot{display:none}
}
`;

let injected = false;

/** Add the panel styles to the page once. */
export function injectStyles(): void {
    if (injected || typeof document === 'undefined') return;
    injected = true;
    const style = document.createElement('style');
    style.id = 'gcx-styles';
    style.textContent = CSS;
    document.head.appendChild(style);
}
