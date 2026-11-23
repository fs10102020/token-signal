// Floating statistics card (PiP): drag with momentum and elastic edges, release
// docking into a chevron tab, device-local position and dock state.
//
// Extracted from app.js so the PiP physics and DOM handling live on their own;
// the binder owns all of its state (nothing here reads the page's filter state)
// and reads/writes only the `ts-stats-card` device key.
import { t } from './i18n.js';
import { morphFrames } from './app-core.js';

export function bindFloatingStats($ = selector => document.querySelector(selector)){
  const shell=$('#stats-shell'),handle=$('#stats-handle'),cardEl=$('#stats-card'),dock=$('#stats-dock');
  if(!shell||!handle||!cardEl)return;
  const wide=matchMedia('(min-width: 761px) and (min-aspect-ratio: 4/3)');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const KEY='ts-stats-card',MARGIN=12,GAP=10,TAB_GUTTER=6,DOCK_OVERLAP=24,FRICTION=6,SPRING=200,DAMPING=26,MAX_SPEED=6000,SETTLE_MS=1200,MORPH_MS=320,MORPH_BLUR=10,EASE_MORPH='cubic-bezier(.28,.85,.3,1)',STEP=1/120;
  const card={x:0,y:0,vx:0,vy:0,w:0,h:0,drag:false,pointer:null,offX:0,offY:0,downY:0,dockDrag:false,dockMoved:false,samples:[],raf:0,last:0,startedAt:0,docked:null,restore:null,morph:null,startX:0,pending:null,moveRaf:0};
  let bounds=null;
  const viewport=()=>({w:document.documentElement.clientWidth,h:document.documentElement.clientHeight});
  const measure=()=>{card.w=shell.offsetWidth;card.h=shell.offsetHeight;bounds=null;};
  // Bounds are cached and refreshed on resize/content/tray changes, never per frame.
  const refreshBounds=()=>{
    const view=viewport();
    let bottom=view.h;
    const tray=$('#compare-tray');
    if(tray&&!tray.hidden){const rect=tray.getBoundingClientRect();if(rect.height)bottom=Math.min(bottom,rect.top);}
    bounds={w:view.w,h:view.h,minX:MARGIN,maxX:Math.max(MARGIN,view.w-card.w-MARGIN),minY:MARGIN,maxY:Math.max(MARGIN,bottom-card.h-GAP)};
    return bounds;
  };
  const limits=()=>bounds||refreshBounds();
  const clamp=pos=>{const b=limits();return {x:Math.min(b.maxX,Math.max(b.minX,pos.x)),y:Math.min(b.maxY,Math.max(b.minY,pos.y))};};
  // Direct transform writes replace inherited custom properties during motion.
  const place=(x,y)=>{card.x=x;card.y=y;shell.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;};
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({x:Math.round(card.x),y:Math.round(card.y),docked:card.docked,restore:card.restore?{x:Math.round(card.restore.x),y:Math.round(card.restore.y)}:null}));}catch{}};
  const cancel=()=>{if(card.raf)cancelAnimationFrame(card.raf);card.raf=0;shell.style.willChange='';};
  const cancelMove=()=>{if(card.moveRaf)cancelAnimationFrame(card.moveRaf);card.moveRaf=0;card.pending=null;};
  // The dock morph slides the card as a unit while its clip window tracks the
  // screen edge - nothing is trimmed until it has actually exited the viewport
  // - and the content ramps into a blur. The chevron lives in a tab slot
  // pinned to the card's trailing edge, so it is revealed by the slide itself.
  // Tuck reset: inline drag-time writes only (morph-owned state is
  // morphCleanup's). Called from every path that can end a drag.
  const clearTuck = () => {
    cardEl.style.clipPath = '';
    for (const el of [$('#stats'), handle]) if (el) { el.style.opacity = ''; el.style.filter = ''; }
    shell.classList.remove('tucking');
    if (!card.morph) cardEl.style.willChange = '';
  };
  const morphCleanup=()=>{
    // A promoted dock inherits the drag's tuck writes as its seed; they must
    // not outlive the morph, or an undock would restore the content at the
    // seeded opacity/blur (a deep tuck left the card fully invisible).
    clearTuck();
    shell.classList.remove('morphing','morph-right');
    shell.style.willChange = '';
    cardEl.style.clipPath='';
    cardEl.style.width='';cardEl.style.height='';
    if(dock){dock.style.opacity='';dock.style.transform='';dock.style.visibility='';}
  };
  const finishMorph=()=>{
    const m=card.morph;if(!m||m.done)return;
    m.done=true;
    for(const a of m.anims)a.cancel();
    card.morph=null;
    morphCleanup();
    place(m.target.x,m.target.y);
    measure();
    if(!m.side)card.restore=null;
    setDockExpanded(!card.docked);
    save();
  };
  const stopMorph=()=>{finishMorph();};
  const setDockedAttr=side=>{if(side)document.documentElement.dataset.statsDocked=side;else delete document.documentElement.dataset.statsDocked;};
  const setDockExpanded=expanded=>{if(dock)dock.setAttribute('aria-expanded',expanded?'true':'false');};
  const dockPos=(side,fromHeight)=>{const view=viewport();const offset=Number.isFinite(fromHeight)?(fromHeight-card.h)/2:0;const y=Math.min(limits().maxY,Math.max(MARGIN,card.y+offset));const x=side==='left'?0:Math.max(0,view.w-card.w-TAB_GUTTER);return {x,y};};
  const settle=()=>{clearTuck();const c=clamp({x:card.x,y:card.y});cancel();place(c.x,c.y);card.vx=card.vy=0;save();};
  const rubber=(distance,dimension)=>distance*dimension/(distance+dimension);
  const defaultPos=()=>{const b=limits();return {x:b.maxX,y:b.maxY};};
  const animate=now=>{
    card.raf=0;
    let elapsed=(now-card.last)/1000;
    card.last=now;
    if(!(elapsed>0)){card.raf=requestAnimationFrame(animate);return;}
    if(elapsed>.1)elapsed=.1;
    // Fixed sub-steps keep the spring frame-rate independent across displays.
    let remaining=elapsed;
    // In bounds the card glides on friction; out of bounds it springs back
    // to the edge. Targets follow the boundaries, not the moving card.
    const b=limits(),tx=Math.min(b.maxX,Math.max(b.minX,card.x)),ty=Math.min(b.maxY,Math.max(b.minY,card.y));
    while(remaining>0){
      const dt=Math.min(STEP,remaining);remaining-=dt;
      if(card.x!==tx)card.vx+=(-SPRING*(card.x-tx)-DAMPING*card.vx)*dt;else card.vx*=Math.exp(-FRICTION*dt);
      if(card.y!==ty)card.vy+=(-SPRING*(card.y-ty)-DAMPING*card.vy)*dt;else card.vy*=Math.exp(-FRICTION*dt);
      card.x+=card.vx*dt;card.y+=card.vy*dt;
    }
    place(card.x,card.y);
    const settled=Math.abs(card.x-tx)<.05&&Math.abs(card.y-ty)<.05&&Math.abs(card.vx)<2&&Math.abs(card.vy)<2;
    if(settled||now-card.startedAt>SETTLE_MS){settle();return;}
    card.raf=requestAnimationFrame(animate);
  };
  const launch=()=>{cancel();card.last=performance.now();card.startedAt=card.last;shell.style.willChange='transform';card.raf=requestAnimationFrame(animate);};
  const fling=()=>{
    const last=card.samples[card.samples.length-1];
    if(!last||card.samples.length<2||performance.now()-last.t>100){card.vx=card.vy=0;return;}
    const first=card.samples.find(s=>last.t-s.t<=100)||card.samples[0];
    const dt=(last.t-first.t)/1000;
    if(dt<=0){card.vx=card.vy=0;return;}
    const speed=value=>Math.max(-MAX_SPEED,Math.min(MAX_SPEED,value));
    card.vx=speed((last.x-first.x)/dt);card.vy=speed((last.y-first.y)/dt);
  };
  // Only a release with the card at least 24px past an edge docks, and only
  // after the drag moved toward that edge. Momentum can settle or rebound but
  // cannot initiate docking after release.
  const dockSideFor=()=>{
    const view=viewport();
    const left=card.x<=-DOCK_OVERLAP&&card.x<card.startX;
    const right=card.x+card.w>=view.w+DOCK_OVERLAP&&card.x>card.startX;
    if(left&&right)return card.x+card.w/2<view.w/2?'left':'right';
    return left?'left':right?'right':null;
  };
  const cardRadius=()=>parseFloat(getComputedStyle(cardEl).borderTopLeftRadius)||14;
  const PILL_H = 112; // must match html[data-stats-docked] .stats-card height in styles.css
  let cachedPillW = 0, cachedRadius = 0;
  // Pill width follows --control (40px desktop fine-pointer, 44px coarse).
  const pillWpx = () => cachedPillW || (cachedPillW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control')) || 40);
  const setDocked = (side, animateIt) => {
    stopMorph();
    const first = cardEl.getBoundingClientRect();
    // Seeded promote: capture the live tuck writes before the class/attr swaps
    // so the dock content animation starts where the drag left it.
    const liveOp = parseFloat(getComputedStyle($('#stats')).opacity);
    const liveFilter = getComputedStyle($('#stats')).filter;
    const liveSeed = Number.isFinite(liveOp) && liveOp < 1;
    cancel(); cancelMove();
    shell.style.willChange = 'transform';
    card.vx = card.vy = 0;
    const fromSide = card.docked;
    if (side) { if (card.docked !== side) card.restore = clamp({x: card.x, y: card.y}); card.docked = side; }
    else card.docked = null;
    const dir = side ? 'dock' : 'undock', dockSide = side || fromSide;
    const animate = !!animateIt && !reduced.matches && first.width > 0 && !!dockSide && !(side && fromSide === side);
    // Class first, attribute second: one recalc straight to the full box, so the
    // 40px pill box is never laid out mid-release (was: 3+ forced layouts).
    if (animate) { shell.classList.add('morphing'); if (dockSide === 'right') shell.classList.add('morph-right'); }
    setDockedAttr(card.docked);
    measure();
    // Dock targets need pill metrics, but card.w/h now read full size: swap the
    // plain numbers (no layout) just for the dockPos computation.
    let target;
    if (side) {
      const w = card.w, h = card.h;
      card.w = pillWpx(); card.h = PILL_H; bounds = null;
      target = dockPos(side, first.height);
      card.w = w; card.h = h; bounds = null;
    } else if (card.restore && first.width > 0) {
      // Undock emerges from the repositioned pill: y is derived live from
      // the pill rect (center-on-center via pad, so the slide's vertical
      // component is zero); x keeps restore.x because the pill can never
      // move horizontally (dockDrag is Y-only, x re-pinned per frame).
      const pad = (card.h - first.height) / 2;
      target = clamp({x: card.restore.x, y: first.y - pad});
    } else target = clamp(card.restore || defaultPos());
    if (animate) {
      const fullW = card.w, fullH = card.h;
      // Lock the box for the morph duration so clip+slide can never reflow content.
      cardEl.style.width = fullW + 'px'; cardEl.style.height = fullH + 'px';
      const pillW = side ? pillWpx() : first.width, pillH = side ? PILL_H : first.height;
      const pad = Math.max(0, (fullH - pillH) / 2), r = cachedRadius || (cachedRadius = cardRadius());
      // Endpoints, per direction: the visible band is [y + tb, y + fullH - tb]
      // with tb = -64 + (64 + pad) * pv. Dock starts untrimmed (pv 0 -> y0 is the
      // current top) and parks the trimmed band on the pill; undock mirrors it.
      const x0 = side ? card.x : (dockSide === 'left' ? first.x + pillW - fullW : first.x), y0 = side ? card.y : first.y - pad;
      const x1 = side ? (dockSide === 'left' ? target.x + pillW - fullW : target.x) : target.x;
      const y1 = side ? target.y - pad : target.y;
      // Capped scale-down (measured 2026-10-14): a short remaining span spends
      // most of the full duration in a sub-2px/frame crawl (233ms at a 20px
      // release, 329ms at 10px; full 430-477px flights crawl only 67ms), so the
      // one shared morph duration follows the remaining span, floored at 180ms
      // (180-320 stays inside the :425 <= 340 bound; single end time kept).
      const remaining = Math.abs(x1 - x0);
      const dur = Math.max(180, Math.min(MORPH_MS, Math.round(MORPH_MS * remaining / 576)));
      const frames=morphFrames(dockSide,fullW,pad,pillW,r,x0,x1,viewport().w,dir,TAB_GUTTER);
      const anims=[
        shell.animate([{transform:`translate3d(${x0}px,${y0}px,0)`},{transform:`translate3d(${x1}px,${y1}px,0)`}],{duration:dur,easing:EASE_MORPH}),
        cardEl.animate(frames,{duration:dur})
      ];
      // Content melts behind the window on the way in, and materialises only
      // as the card is back out; the tab slot fades in with the tuck and out
      // with the reveal, riding the card's trailing edge the whole way.
      const content=[$('#stats'),handle].filter(Boolean);
      if(dir==='dock')for(const el of content)anims.push(el.animate([{opacity:liveSeed?liveOp:1,filter:liveSeed&&liveFilter!=='none'?liveFilter:'blur(0px)'},{opacity:.5,filter:'blur(5px)',offset:.55},{opacity:0,filter:`blur(${MORPH_BLUR}px)`}],{duration:dur,easing:'ease-in',fill:'forwards'}));
      else for(const el of content)anims.push(el.animate([{opacity:0,filter:`blur(${MORPH_BLUR}px)`},{opacity:.5,filter:'blur(5px)',offset:.45},{opacity:1,filter:'blur(0px)'}],{duration:Math.round(dur*.82),delay:Math.round(dur*.18),easing:'ease-out',fill:'backwards'}));
      if(dock)anims.push(dir==='dock'
        ?dock.animate([{opacity:0,offset:0},{opacity:0,offset:.35},{opacity:1,offset:1}],{duration:dur,easing:'ease-in-out'})
        :dock.animate([{opacity:1,offset:0},{opacity:0,offset:.4}],{duration:Math.round(dur*.8),easing:'ease-out'}));
      card.morph={anims,side,target,done:false};
      Promise.allSettled(anims.map(a=>a.finished)).then(finishMorph);
      return;
    }
    clearTuck();
    place(target.x,target.y);
    if(!side)card.restore=null;
    measure();setDockExpanded(!card.docked);save();
  };
  const applyPointer=()=>{
    card.moveRaf=0;
    const point=card.pending;card.pending=null;
    if(!point||!card.drag||point.id!==card.pointer)return;
    if (card.dockDrag) {
      // Docked reposition: Y only, x re-derived every frame so the pill can never
      // leave the edge. Direct transform writes only — never WAAPI/clip/filter.
      const b = limits();
      const y = Math.min(b.maxY, Math.max(b.minY, point.y - card.offY));
      if (Math.abs(point.y - card.downY) > 4) card.dockMoved = true;
      place(dockPos(card.docked).x, y);
      return;
    }
    const b=limits(),view=viewport();
    let x=point.x-card.offX,y=point.y-card.offY;
    if(x<b.minX)x=b.minX-rubber(b.minX-x,view.w);else if(x>b.maxX)x=b.maxX+rubber(x-b.maxX,view.w);
    if(y<b.minY)y=b.minY-rubber(b.minY-y,view.h);else if(y>b.maxY)y=b.maxY+rubber(y-b.maxY,view.h);
    place(x,y);
    // Live tuck: the clip window is a pure function of x (same formula as
    // morphFrames), so it can never lead the slide. Reduced motion: inert.
    if (!reduced.matches && !card.docked) {
      const b2 = limits(), view2 = viewport();
      const overlap = Math.max(b2.minX - x, x - b2.maxX);
      if (overlap > 0) {
        const L = x < b2.minX ? Math.min(card.w - pillWpx(), Math.max(-64, -x)) : -64;
        const R = x > b2.maxX ? card.w - Math.min(card.w + 64, Math.max(pillWpx(), (view2.w - TAB_GUTTER) - x)) : -64;
        cardEl.style.clipPath = `inset(-64px ${R.toFixed(2)}px -64px ${L.toFixed(2)}px round ${cachedRadius || (cachedRadius = cardRadius())}px)`;
        const q = Math.min(1, Math.max(0, (overlap - DOCK_OVERLAP) / (Math.min(160, card.w * 0.25) - DOCK_OVERLAP)));
        const sm = q * q * (3 - 2 * q);
        for (const el of [$('#stats'), handle]) if (el) { el.style.opacity = String(1 - sm); el.style.filter = sm > 0 ? `blur(${(sm * MORPH_BLUR).toFixed(2)}px)` : ''; }
        shell.classList.add('tucking');
        cardEl.style.willChange = 'clip-path';
      } else clearTuck();
    } else clearTuck();
  };
  const onDown=e=>{
    if(!wide.matches||card.docked||e.button!==0||!e.isPrimary)return;
    stopMorph();
    e.preventDefault();cancel();cancelMove();refreshBounds();
    card.drag=true;card.pointer=e.pointerId;card.offX=e.clientX-card.x;card.offY=e.clientY-card.y;card.startX=card.x;
    card.samples=[{t:performance.now(),x:e.clientX,y:e.clientY}];
    shell.classList.add('dragging');
    shell.style.willChange='transform';
    handle.setPointerCapture(e.pointerId);
    handle.focus({preventScroll:true});
  };
  const onDockDown = e => {
    if (!wide.matches || !card.docked || card.morph || e.button !== 0 || !e.isPrimary) return;
    // No preventDefault: canceling pointerdown would kill click synthesis and
    // break tap-to-undock. The dockMoved flag disambiguates instead.
    stopMorph();
    cancelMove(); refreshBounds();
    card.drag = true; card.pointer = e.pointerId;
    card.offY = e.clientY - card.y; card.downY = e.clientY;
    card.dockDrag = true; card.dockMoved = false;
    shell.classList.add('dragging', 'dock-dragging');
    if (dock) { try { dock.setPointerCapture(e.pointerId); } catch { } dock.focus({preventScroll: true}); }
  };
  const onMove=e=>{
    if(!card.drag||e.pointerId!==card.pointer)return;
    e.preventDefault();
    const now=performance.now();card.samples.push({t:now,x:e.clientX,y:e.clientY});
    while(card.samples.length>1&&card.samples[1].t<now-120)card.samples.shift();
    card.pending={id:e.pointerId,x:e.clientX,y:e.clientY};
    if(!card.moveRaf)card.moveRaf=requestAnimationFrame(applyPointer);
  };
  const onUp=e=>{
    if(!card.drag||e.pointerId!==card.pointer)return;
    if(card.pending)applyPointer();
    cancelMove();
    if (card.dockDrag) {
      card.drag = false; card.pointer = null; card.dockDrag = false;
      shell.classList.remove('dragging', 'dock-dragging');
      if (dock && dock.hasPointerCapture?.(e.pointerId)) dock.releasePointerCapture(e.pointerId);
      save();
      return;
    }
    card.drag=false;card.pointer=null;
    shell.classList.remove('dragging');
    if(handle.hasPointerCapture?.(e.pointerId))handle.releasePointerCapture(e.pointerId);
    if(e.type==='pointercancel'){clearTuck();settle();return;}
    fling();
    const side=dockSideFor();
    // The handle keeps :focus-visible from the press, and the docked state
    // holds the content for one more frame while the tab fades in — long
    // enough to see an accent ring on the finished pill. A pointer release has
    // no focus to preserve (keyboard docking never comes through here).
    if(side){handle.blur();setDocked(side,!reduced.matches);return;}
    // The spring rebound re-places the card only, so a leftover drag clip
    // would stay frozen for the whole settle (and the trim would flash back
    // into view as the card returns). At release any trim is already
    // off-screen, so dropping it now is invisible.
    clearTuck();
    if(reduced.matches)settle();else launch();
  };
  const onLostCapture = e => {
    if (!card.drag || e.pointerId !== card.pointer) return;
    cancelMove();
    const wasDock = card.dockDrag;
    card.drag = false; card.pointer = null; card.dockDrag = false; card.dockMoved = false;
    shell.classList.remove('dragging', 'dock-dragging');
    cancel();
    if (wasDock) {
      if (dock && dock.hasPointerCapture?.(e.pointerId)) dock.releasePointerCapture(e.pointerId);
      save();
      return;
    }
    if (handle.hasPointerCapture?.(e.pointerId)) handle.releasePointerCapture(e.pointerId);
    clearTuck();
    settle();
  };
  const syncBounds=()=>{
    if(card.morph)return;
    measure();
    if(card.docked){const pos=dockPos(card.docked);if(pos.x!==card.x||pos.y!==card.y){cancel();place(pos.x,pos.y);save();}return;}
    const pos=clamp({x:card.x,y:card.y});
    if(pos.x!==card.x||pos.y!==card.y){cancel();card.vx=card.vy=0;place(pos.x,pos.y);save();}
  };
  handle.addEventListener('pointerdown',onDown);
  handle.addEventListener('pointermove',onMove);
  handle.addEventListener('pointerup',onUp);
  handle.addEventListener('pointercancel',onUp);
  handle.addEventListener('lostpointercapture',onLostCapture);
  if (dock) {
    dock.addEventListener('pointerdown', onDockDown);
    dock.addEventListener('pointermove', onMove);
    dock.addEventListener('pointerup', onUp);
    dock.addEventListener('pointercancel', onUp);
    dock.addEventListener('lostpointercapture', onLostCapture);
  }
  handle.addEventListener('keydown',e=>{
    if(!wide.matches)return;
    if(e.key==='Home'){e.preventDefault();if(card.docked)setDocked(null,false);else clearTuck();cancel();const p=defaultPos();place(p.x,p.y);card.vx=card.vy=0;save();return;}
    if(e.key==='End'){e.preventDefault();if(card.docked)return;const view=viewport();setDocked(card.x+card.w/2<view.w/2?'left':'right',!reduced.matches);if(dock)dock.focus({preventScroll:true});return;}
    if(card.docked)return;
    const step=e.shiftKey?96:32;
    const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0;
    const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0;
    if(!dx&&!dy)return;
    e.preventDefault();cancel();
    const pos=clamp({x:card.x+dx,y:card.y+dy});
    place(pos.x,pos.y);card.vx=card.vy=0;save();
  });
  if (dock) dock.addEventListener('click', () => {
    if (!card.docked) return;
    if (card.dockMoved) { card.dockMoved = false; return; }
    setDocked(null, !reduced.matches);
    handle.focus({preventScroll: true});
  });
  if(dock)dock.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(card.docked)setDocked(null,!reduced.matches);handle.focus({preventScroll:true});return;}
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && card.docked) {
      e.preventDefault();
      const step = (e.shiftKey ? 96 : 32) * (e.key === 'ArrowUp' ? -1 : 1);
      const b = limits();
      const y = Math.min(b.maxY, Math.max(b.minY, card.y + step));
      place(dockPos(card.docked).x, y); card.vx = card.vy = 0; save();
      return;
    }
    if(e.key!=='Home')return;
    e.preventDefault();
    if(card.docked)setDocked(null,false);
    const p=defaultPos();place(p.x,p.y);card.vx=card.vy=0;save();
  });
  // A keyboard visitor only meets the overlay by tabbing into the table, and by
  // then it is covering the row controls focus is moving through (WCAG 2.4.11).
  // Dock it on the first Tab rather than moving the page: same figures, in a tab
  // that never covers content. Not `{once:true}` — that would unregister on the
  // first key of any kind, so a visitor who pressed nothing else would still be
  // left with a floating card.
  let dockedForKeyboard = false;
  document.addEventListener('keydown', event => {
    if (dockedForKeyboard || event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    dockedForKeyboard = true;
    if (card.docked || cardEl.getBoundingClientRect().width === 0) return;
    const view = viewport();
    setDocked(card.x + card.w / 2 < view.w / 2 ? 'left' : 'right', false);
  });
  const activate=()=>{
    refreshBounds();
    measure();
    refreshBounds();
    let stored=null;
    try{const value=JSON.parse(localStorage.getItem(KEY));if(value&&Number.isFinite(value.x)&&Number.isFinite(value.y))stored=value;}catch{}
    if(stored){card.x=stored.x;card.y=stored.y;}
    if(stored&&(stored.docked==='left'||stored.docked==='right')){
      card.docked=stored.docked;
      card.restore=stored.restore&&Number.isFinite(stored.restore.x)&&Number.isFinite(stored.restore.y)?{x:stored.restore.x,y:stored.restore.y}:null;
      setDockedAttr(card.docked);
      measure();
      const pos=dockPos(card.docked);place(pos.x,pos.y);card.vx=card.vy=0;
    }else{
      card.docked=null;card.restore=null;
      setDockedAttr(null);
      const pos=clamp(stored||defaultPos());place(pos.x,pos.y);card.vx=card.vy=0;
    }
    setDockExpanded(!card.docked);
    document.documentElement.dataset.statsReady='1';
  };
  const deactivate=()=>{
    stopMorph();cancelMove();cancel();clearTuck();
    if(card.drag){
      const pointer=card.pointer;
      card.drag=false;card.pointer=null;card.dockDrag = false; card.dockMoved = false;shell.classList.remove('dragging', 'dock-dragging');
      if (pointer != null) {
        if (handle.hasPointerCapture?.(pointer)) handle.releasePointerCapture(pointer);
        if (dock && dock.hasPointerCapture?.(pointer)) dock.releasePointerCapture(pointer);
      }
      card.vx=card.vy=0;save();
    }
    delete document.documentElement.dataset.statsReady;
    setDockedAttr(null);
  };
  wide.addEventListener('change',()=>{if(wide.matches)activate();else deactivate();});
  window.addEventListener('resize',()=>{
    bounds=null;
    if(!wide.matches){deactivate();return;}
    if(card.drag)return;
    syncBounds();
  });
  if('ResizeObserver'in window){
    // Shell observation catches content-size changes; the document element
    // catches layout-viewport changes such as a classic scrollbar appearing,
    // which fires no resize event. Both snap in bounds directly, no spring.
    const onBox=()=>{if(!wide.matches||card.drag||card.morph)return;measure();syncBounds();};
    new ResizeObserver(onBox).observe(shell);
    new ResizeObserver(onBox).observe(document.documentElement);
  }
  // One-shot post-load snap: covers engines that report the scrollbar late.
  window.addEventListener('load',()=>{
    if(!wide.matches||card.drag||card.morph||card.raf)return;
    refreshBounds();
    const pos = card.docked ? dockPos(card.docked) : clamp({x: card.x, y: card.y});
    if(pos.x!==card.x||pos.y!==card.y){place(pos.x,pos.y);save();}
  },{once:true});
  const tray=$('#compare-tray');
  if(tray&&'MutationObserver'in window)new MutationObserver(()=>{
    if(!wide.matches||card.drag||card.raf||card.morph)return;
    measure();
    if(card.docked){const pos=dockPos(card.docked);if(pos.x!==card.x||pos.y!==card.y){place(pos.x,pos.y);save();}return;}
    const pos=clamp({x:card.x,y:card.y});
    if(pos.x!==card.x||pos.y!==card.y){card.vx=card.vy=0;launch();}
  }).observe(tray,{attributes:true,attributeFilter:['hidden']});
  // Stop all motion when the page is hidden; settle in place without docking.
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)return;
    cancelMove();
    if (card.drag) clearTuck(); // clear the tuck only; the drag itself stays live and re-applies on the next move.
    if (card.raf || card.morph) { stopMorph(); cancel(); clearTuck(); const c = card.docked ? dockPos(card.docked) : clamp({x: card.x, y: card.y}); place(c.x, c.y); card.vx = card.vy = 0; }
  });
  if(wide.matches)activate();
}
