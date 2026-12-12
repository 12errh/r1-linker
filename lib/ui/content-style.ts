/**
 * Shadow-DOM styles for in-page R1 Linker surfaces.
 * Deliberately self-contained: the host page cannot restyle these widgets and
 * these widgets do not leak styles into the host page.
 */
export const contentCss = String.raw`
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
.r1-root {
  --r1-bg: rgba(250, 250, 252, 0.88);
  --r1-bg-solid: #fbfbfd;
  --r1-elevated: rgba(255, 255, 255, 0.86);
  --r1-ink: #1d1d1f;
  --r1-ink-2: #6e6e73;
  --r1-ink-3: #8e8e93;
  --r1-line: rgba(60, 60, 67, 0.14);
  --r1-line-strong: rgba(60, 60, 67, 0.22);
  --r1-accent: #0a84ff;
  --r1-accent-deep: #0066d6;
  --r1-accent-soft: rgba(10, 132, 255, 0.12);
  --r1-green: #34c759;
  --r1-red: #ff3b30;
  --r1-orange: #ff9f0a;
  --r1-shadow: 0 18px 55px rgba(0, 0, 0, 0.18), 0 2px 8px rgba(0, 0, 0, 0.08);
  --r1-radius: 22px;
  --r1-radius-sm: 14px;
  --r1-font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
  font-family: var(--r1-font);
  color: var(--r1-ink);
  -webkit-font-smoothing: antialiased;
  font-size: 13px;
  line-height: 1.45;
}
@media (prefers-color-scheme: dark) {
  .r1-root {
    --r1-bg: rgba(28, 28, 30, 0.88);
    --r1-bg-solid: #1c1c1e;
    --r1-elevated: rgba(44, 44, 46, 0.9);
    --r1-ink: #f5f5f7;
    --r1-ink-2: #a1a1a6;
    --r1-ink-3: #8e8e93;
    --r1-line: rgba(255, 255, 255, 0.12);
    --r1-line-strong: rgba(255, 255, 255, 0.2);
    --r1-accent: #0a84ff;
    --r1-accent-deep: #409cff;
    --r1-accent-soft: rgba(10, 132, 255, 0.18);
    --r1-shadow: 0 22px 65px rgba(0, 0, 0, 0.55), 0 2px 10px rgba(0, 0, 0, 0.35);
  }
}
button, input, textarea, select { font: inherit; color: inherit; }
button { cursor: pointer; }
.r1-fab {
  position: fixed; right: 22px; bottom: 22px; z-index: 2147483000;
  width: 48px; height: 48px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.22);
  background: linear-gradient(160deg, #2b2b2e, #111113);
  color: #fff; display: grid; place-items: center;
  box-shadow: 0 14px 32px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.18);
  transition: transform 220ms cubic-bezier(.2,.9,.2,1), box-shadow 220ms ease, opacity 160ms ease;
  opacity: 0; transform: translateY(8px) scale(.96);
}
.r1-fab.r1-in { opacity: 1; transform: none; }
.r1-fab:hover { transform: translateY(-2px) scale(1.03); box-shadow: 0 18px 40px rgba(0,0,0,0.32); }
.r1-fab:active { transform: scale(.96); }
.r1-fab.r1-hidden { opacity: 0; pointer-events: none; }
.r1-fab svg { width: 22px; height: 22px; }
.r1-fab-dot { position: absolute; top: 9px; right: 9px; width: 7px; height: 7px; border-radius: 50%; background: var(--r1-green); box-shadow: 0 0 0 2px #111; }
.r1-panel {
  position: fixed; right: 22px; bottom: 80px; z-index: 2147483001;
  width: min(380px, calc(100vw - 28px));
  max-height: min(620px, calc(100vh - 110px));
  display: flex; flex-direction: column;
  background: var(--r1-bg);
  -webkit-backdrop-filter: blur(28px) saturate(1.7);
  backdrop-filter: blur(28px) saturate(1.7);
  border: 0.5px solid var(--r1-line-strong);
  border-radius: var(--r1-radius);
  box-shadow: var(--r1-shadow);
  overflow: hidden;
  transform-origin: bottom right;
  opacity: 0; transform: translateY(14px) scale(.97); pointer-events: none;
  transition: opacity 180ms ease, transform 260ms cubic-bezier(.2,.9,.2,1);
}
.r1-panel.r1-open { opacity: 1; transform: none; pointer-events: auto; }
.r1-header { display: flex; align-items: center; gap: 10px; padding: 15px 16px 11px; }
.r1-brand { width: 28px; height: 28px; border-radius: 9px; background: linear-gradient(160deg,#2c2c2e,#0c0c0d); color:#fff; display:grid; place-items:center; font-weight: 700; font-size: 12px; letter-spacing: -.02em; box-shadow: inset 0 1px 0 rgba(255,255,255,.2); flex: none; }
.r1-title { font-size: 14px; font-weight: 650; letter-spacing: -0.01em; }
.r1-sub { font-size: 11px; color: var(--r1-ink-2); margin-top: 1px; }
.r1-header-spacer { flex: 1; }
.r1-iconbtn { width: 28px; height: 28px; border-radius: 9px; border: 0; background: transparent; color: var(--r1-ink-2); display: grid; place-items: center; transition: background 140ms ease, color 140ms ease; }
.r1-iconbtn:hover { background: var(--r1-line); color: var(--r1-ink); }
.r1-iconbtn:active { transform: scale(.93); }
.r1-iconbtn svg { width: 16px; height: 16px; }
.r1-tabs { display: flex; gap: 3px; margin: 0 12px 10px; padding: 3px; background: var(--r1-line); border-radius: 12px; }
.r1-tab { flex: 1; border: 0; background: transparent; border-radius: 9px; padding: 7px 4px; font-size: 11.5px; font-weight: 550; color: var(--r1-ink-2); display: flex; align-items: center; justify-content: center; gap: 5px; transition: background 180ms ease, color 180ms ease, box-shadow 180ms ease; }
.r1-tab svg { width: 13px; height: 13px; }
.r1-tab.r1-active { background: var(--r1-elevated); color: var(--r1-ink); box-shadow: 0 1px 4px rgba(0,0,0,.1), 0 0 0 .5px var(--r1-line); }
.r1-body { padding: 0 14px 14px; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.r1-body::-webkit-scrollbar { width: 5px; }
.r1-body::-webkit-scrollbar-thumb { background: var(--r1-line-strong); border-radius: 10px; }
.r1-view { display: none; animation: r1-fade 200ms ease; }
.r1-view.r1-active { display: block; }
@keyframes r1-fade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.r1-card { background: var(--r1-elevated); border: 0.5px solid var(--r1-line); border-radius: var(--r1-radius-sm); padding: 13px; margin-bottom: 9px; }
.r1-row { display: flex; align-items: center; gap: 9px; }
.r1-between { justify-content: space-between; }
.r1-grow { flex: 1; min-width: 0; }
.r1-muted { color: var(--r1-ink-2); }
.r1-small { font-size: 11px; }
.r1-tiny { font-size: 10px; }
.r1-strong { font-weight: 600; }
.r1-truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.r1-stack { display: flex; flex-direction: column; gap: 9px; }
.r1-badge { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px; border-radius: 999px; font-size: 9.5px; font-weight: 650; letter-spacing: .02em; text-transform: uppercase; background: var(--r1-line); color: var(--r1-ink-2); }
.r1-badge.r1-ok { background: rgba(52,199,89,.14); color: #248a3d; }
.r1-badge.r1-warn { background: rgba(255,159,10,.16); color: #b25000; }
.r1-badge.r1-bad { background: rgba(255,59,48,.14); color: #d70015; }
@media (prefers-color-scheme: dark) {
  .r1-badge.r1-ok { color: #6ee7a0; }
  .r1-badge.r1-warn { color: #ffcf70; }
  .r1-badge.r1-bad { color: #ff9a94; }
}
.r1-btn { appearance: none; border: 0; border-radius: 11px; padding: 9px 13px; font-size: 12px; font-weight: 600; background: var(--r1-accent); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: transform 140ms cubic-bezier(.2,.9,.2,1), filter 140ms ease, background 140ms ease; }
.r1-btn:hover { filter: brightness(1.06); }
.r1-btn:active { transform: scale(.97); }
.r1-btn:disabled { opacity: .5; cursor: default; transform: none; filter: none; }
.r1-btn svg { width: 14px; height: 14px; }
.r1-btn-secondary { background: var(--r1-line); color: var(--r1-ink); }
.r1-btn-ghost { background: transparent; color: var(--r1-accent); padding: 6px 4px; }
.r1-btn-danger { background: rgba(255,59,48,.12); color: var(--r1-red); }
.r1-btn-block { width: 100%; }
.r1-btn-sm { padding: 6px 10px; font-size: 11px; border-radius: 9px; }
.r1-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 9px; }
.r1-label { font-size: 10.5px; font-weight: 600; color: var(--r1-ink-2); letter-spacing: .01em; }
.r1-input, .r1-select, .r1-textarea { width: 100%; border: 0.5px solid var(--r1-line-strong); border-radius: 10px; background: var(--r1-bg-solid); padding: 8px 10px; font-size: 12px; outline: none; transition: border-color 140ms ease, box-shadow 140ms ease; }
.r1-input:focus, .r1-select:focus, .r1-textarea:focus { border-color: var(--r1-accent); box-shadow: 0 0 0 3px var(--r1-accent-soft); }
.r1-textarea { min-height: 74px; resize: vertical; }
.r1-seg { display: flex; gap: 2px; padding: 2px; background: var(--r1-line); border-radius: 9px; }
.r1-seg button { flex: 1; border: 0; border-radius: 7px; padding: 5px 4px; font-size: 10.5px; font-weight: 600; background: transparent; color: var(--r1-ink-2); }
.r1-seg button.r1-active { background: var(--r1-elevated); color: var(--r1-ink); box-shadow: 0 1px 3px rgba(0,0,0,.1); }
.r1-divider { height: 0.5px; background: var(--r1-line); margin: 10px 0; }
.r1-note { font-size: 10.5px; color: var(--r1-ink-2); line-height: 1.4; }
.r1-empty { text-align: center; padding: 22px 12px; color: var(--r1-ink-2); font-size: 11.5px; }
.r1-empty svg { width: 24px; height: 24px; opacity: .4; margin-bottom: 7px; }
.r1-media-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
.r1-thumb { position: relative; aspect-ratio: 1; border-radius: 9px; overflow: hidden; background: var(--r1-line); border: 1.5px solid transparent; padding: 0; transition: border-color 140ms ease, transform 140ms ease; }
.r1-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.r1-thumb.r1-selected { border-color: var(--r1-accent); }
.r1-thumb:active { transform: scale(.95); }
.r1-thumb-check { position: absolute; top: 4px; right: 4px; width: 15px; height: 15px; border-radius: 50%; background: var(--r1-accent); color: #fff; display: none; place-items: center; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
.r1-thumb.r1-selected .r1-thumb-check { display: grid; }
.r1-thumb-check svg { width: 9px; height: 9px; }
.r1-thumb-label { position: absolute; left: 3px; bottom: 3px; background: rgba(0,0,0,.55); color: #fff; font-size: 8px; padding: 1px 4px; border-radius: 4px; max-width: calc(100% - 6px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.r1-counts { display: flex; gap: 4px; flex-wrap: wrap; }
.r1-count { font-size: 9.5px; padding: 3px 6px; border-radius: 6px; background: var(--r1-line); color: var(--r1-ink-2); }
.r1-result { background: var(--r1-accent-soft); border: 0.5px solid rgba(10,132,255,.24); border-radius: 11px; padding: 10px; margin-top: 8px; animation: r1-fade 220ms ease; }
.r1-result-url { font-size: 10.5px; color: var(--r1-accent); word-break: break-all; line-height: 1.35; max-height: 46px; overflow: auto; }
.r1-spinner { width: 13px; height: 13px; border: 2px solid rgba(128,128,128,.25); border-top-color: currentColor; border-radius: 50%; animation: r1-spin .7s linear infinite; }
@keyframes r1-spin { to { transform: rotate(360deg); } }
.r1-switch { position: relative; width: 34px; height: 20px; flex: none; }
.r1-switch input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; z-index: 1; }
.r1-switch span { position: absolute; inset: 0; border-radius: 999px; background: var(--r1-line-strong); transition: background 180ms ease; }
.r1-switch span::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.25); transition: transform 220ms cubic-bezier(.2,.9,.2,1); }
.r1-switch input:checked + span { background: var(--r1-green); }
.r1-switch input:checked + span::after { transform: translateX(14px); }
.r1-toast { position: fixed; left: 50%; bottom: 24px; transform: translate(-50%, 12px); background: rgba(28,28,30,.94); color: #fff; border-radius: 11px; padding: 8px 13px; font-size: 11.5px; font-weight: 500; box-shadow: 0 10px 28px rgba(0,0,0,.3); opacity: 0; pointer-events: none; transition: opacity 180ms ease, transform 220ms cubic-bezier(.2,.9,.2,1); z-index: 2147483002; max-width: 320px; text-align: center; }
.r1-toast.r1-show { opacity: 1; transform: translate(-50%, 0); }
.r1-credit { text-align: center; font-size: 9px; color: var(--r1-ink-3); padding: 0 0 9px; }
.r1-link { color: var(--r1-accent); text-decoration: none; }
.r1-link:hover { text-decoration: underline; }
.r1-list { display: flex; flex-direction: column; gap: 6px; }
.r1-list-item { display: flex; gap: 8px; align-items: center; padding: 7px; border-radius: 10px; background: var(--r1-bg-solid); border: .5px solid var(--r1-line); }
.r1-list-img { width: 34px; height: 34px; border-radius: 7px; object-fit: cover; background: var(--r1-line); flex: none; }
.r1-pillbtn { border: 0; background: var(--r1-accent-soft); color: var(--r1-accent); border-radius: 8px; padding: 5px 8px; font-size: 10px; font-weight: 650; white-space: nowrap; }
.r1-banner { padding: 9px 11px; border-radius: 11px; background: var(--r1-accent-soft); color: var(--r1-ink); font-size: 11px; display: flex; gap: 8px; align-items: flex-start; margin-bottom: 9px; }
.r1-banner svg { width: 14px; height: 14px; flex: none; margin-top: 1px; color: var(--r1-accent); }
.r1-kbd { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9.5px; padding: 1px 4px; border-radius: 4px; background: var(--r1-line); }
.r1-section-title { font-size: 10.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--r1-ink-3); margin: 10px 2px 6px; }
.r1-top { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); z-index: 2147483001; width: min(470px, calc(100vw - 24px)); }
.r1-floating { background: var(--r1-bg); -webkit-backdrop-filter: blur(26px) saturate(1.6); backdrop-filter: blur(26px) saturate(1.6); border: .5px solid var(--r1-line-strong); border-radius: 16px; box-shadow: var(--r1-shadow); padding: 12px; }
.r1-hud { position: fixed; right: 18px; bottom: 18px; z-index: 2147483001; width: min(330px, calc(100vw - 24px)); }
.r1-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.r1-chip { display: inline-flex; align-items: center; gap: 4px; border: 0; border-radius: 7px; padding: 3px 7px; font-size: 10px; font-weight: 600; background: var(--r1-line); color: var(--r1-ink-2); }
.r1-chip.r1-active { background: var(--r1-accent); color: #fff; }
.r1-ok-ink { color: #248a3d; }
.r1-bad-ink { color: var(--r1-red); }
.r1-warn-ink { color: #b25000; }
.r1-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; }
.r1-candidate { display: grid; grid-template-columns: 40px 1fr auto; gap: 8px; align-items: center; padding: 7px; border-radius: 10px; background: var(--r1-bg-solid); border: .5px solid var(--r1-line); }
.r1-candidate img { width: 40px; height: 40px; border-radius: 8px; object-fit: cover; background: var(--r1-line); }
.r1-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.r1-table th { text-align: left; font-size: 9.5px; text-transform: uppercase; letter-spacing: .04em; color: var(--r1-ink-3); padding: 4px 5px; }
.r1-table td { padding: 5px; border-top: .5px solid var(--r1-line); }
@media (prefers-reduced-motion: reduce) {
  .r1-root *, .r1-fab, .r1-panel, .r1-toast { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
@media (max-width: 480px) {
  .r1-fab { right: 14px; bottom: 14px; }
  .r1-panel { right: 8px; bottom: 70px; width: calc(100vw - 16px); max-height: calc(100vh - 90px); }
}
`;
