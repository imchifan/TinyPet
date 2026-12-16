// A chubby paw (hers: white sleeve, scalloped cuff, round paw) reaches in from outside the phone and presses the button you click
// in the help panel (user: 肉嘟嘟的小手去点一下, 模拟用户去点). It comes from the nearer side edge, a little from below, so the arm
// stays short, with its fingertip on the click. Only a picture: it takes no mouse and never delays what the button does, except
// that a panel that is about to close waits until the tap has landed (`landed()`).
const LAND = 120, TOTAL = 430;
const LN = '#8d84bd', SKIN = '#fde9e0', EDGE = '#4a3a48';

// The paw that follows the mouse has no arm reaching in from the edge, only a short sleeve: solid (user: 袖口不要半透明), and open at the
// back — its side lines run out there, no line closes it (user: 袖口的后面不要画实线)
const SHORT = 'M-42 -12.5 C-60 -14.5 -76 -17 -92 -17 Q-97 0 -92 17.5 C-76 17.5 -60 15.5 -42 12.5 Z';
/** along the x axis: fingertip at 0,0, the arm goes off to -len (0: just the short sleeve); id = prefix of its gradients */
const art = (len: number, id = 'paw') => `
  ${
    len
      ? `<path d="M${-len} -19 C${-len * 0.6} -18 -70 -15 -42 -12.5 L-42 12.5 C-70 16 ${-len * 0.6} 19 ${-len} 20 Z" fill="url(#${id}-sl)" stroke="${LN}" stroke-width="1.6"/>`
      : `<path d="${SHORT}" fill="url(#${id}-sl)"/><path d="M-42 -12.5 C-60 -14.5 -76 -17 -92 -17 M-42 12.5 C-60 15.5 -76 17.5 -92 17.5" fill="none" stroke="url(#${id}-ln)" stroke-width="1.6"/>`
  }
  <path d="M-56 -7 Q-68 -9 -78 -7.5 M-58 6.5 Q-67 8 -75 7.5" fill="none" stroke="${LN}" stroke-opacity=".45" stroke-width="1.2" stroke-linecap="round"/>
  <g class="paw">
    <ellipse cx="-10.5" cy="-1" rx="11" ry="8" fill="${SKIN}" stroke="${EDGE}" stroke-width="1.8"/>
    <circle cx="-27" cy="0" r="16.5" fill="${SKIN}" stroke="${EDGE}" stroke-width="1.8"/>
    <ellipse cx="-13.5" cy="-1" rx="9" ry="6.9" fill="${SKIN}"/>
    <path d="M-13.5 8.5 q3.5 1.5 2.5 5 M-18.5 12 q2 1.8 .8 4" fill="none" stroke="${EDGE}" stroke-opacity=".55" stroke-width="1.5" stroke-linecap="round"/>
    <ellipse cx="-31" cy="-7" rx="5" ry="3.6" fill="#fff" opacity=".8"/>
    <ellipse cx="-24" cy="4.5" rx="5.5" ry="3.4" fill="#f7b9b4" opacity=".45"/>
  </g>
  <g fill="#fbfaff" stroke="${LN}" stroke-width="1.5">${[-14, -7, 0, 7, 14].map((y) => `<circle cx="${-42.5 - Math.abs(y) * 0.1}" cy="${y}" r="5.4"/>`).join('')}</g>
  <rect x="-49" y="-14.5" width="6.5" height="29" rx="3.2" fill="#fbfaff"/>`;

const sleeve = (id: string) =>
  `<linearGradient id="${id}-sl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f8f6fc"/><stop offset="1" stop-color="#ddd6f0"/></linearGradient><linearGradient id="${id}-ln" gradientUnits="userSpaceOnUse" x1="-66" y1="0" x2="-91" y2="0"><stop offset="0" stop-color="${LN}"/><stop offset="1" stop-color="${LN}" stop-opacity="0"/></linearGradient>`;

/** tapped: something was pressed; at01: where the following paw is over the phone, −1…1 (null = gone) */
export function createPawTap(phone: HTMLElement, surfaces: HTMLElement[], tapped: () => void = () => {}, at01: (x: number | null, y: number) => void = () => {}) {
  const layer = document.createElement('div');
  layer.className = 'paws';
  layer.setAttribute('aria-hidden', 'true');
  phone.append(layer);
  let at = -1e9;
  /** x, y: client px */
  function tap(x: number, y: number) {
    at = performance.now();
    tapped();
    if (follow && over) return burst(x - layer.getBoundingClientRect().left, y - layer.getBoundingClientRect().top, 40);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const b = layer.getBoundingClientRect(), px = x - b.left, py = y - b.top, left = px < b.width / 2;
    const reach = left ? px : b.width - px, drop = Math.min(46, 14 + reach * 0.22), ang = (Math.atan2(-drop, left ? reach : -reach) * 180) / Math.PI, len = Math.hypot(reach, drop) + 60;
    layer.replaceChildren(); // a quick second click: the paw simply comes again
    const arm = document.createElement('div');
    arm.className = 'arm';
    // (from the right the drawing is mirrored, so the light stays on top)
    arm.style.cssText = `left:${px}px;top:${py}px;transform:rotate(${ang}deg) scaleY(${left ? 1 : -1})`;
    arm.innerHTML = `<svg width="1" height="1" overflow="visible"><defs>${sleeve('paw')}</defs><g class="slide">${art(len)}</g></svg>`;
    layer.append(arm);
    burst(px, py, LAND);
    const slide = arm.querySelector<SVGGElement>('.slide')!, paw = arm.querySelector<SVGGElement>('.paw')!, off = -(len + 10);
    slide.animate(
      [
        { transform: `translateX(${off}px)`, easing: 'cubic-bezier(.2,.75,.35,1)' },
        { transform: 'translateX(-9px)', offset: 0.2, easing: 'ease-in' },
        { transform: 'translateX(2px)', offset: LAND / TOTAL, easing: 'ease-out' },
        { transform: 'translateX(0)', offset: 0.46, easing: 'ease-in' },
        { transform: 'translateX(-10px)', offset: 0.58, easing: 'cubic-bezier(.5,0,.8,.5)' },
        { transform: `translateX(${off}px)` },
      ],
      { duration: TOTAL, fill: 'both' },
    );
    // the soft paw squashes on the press
    paw.animate([{ transform: 'none' }, { transform: 'scale(.86,1.13)', offset: 0.35 }, { transform: 'scale(1.05,.96)', offset: 0.75 }, { transform: 'none' }], { delay: LAND - 25, duration: 170, easing: 'ease-out' });
    window.setTimeout(() => arm.isConnected && layer.replaceChildren(), TOTAL + 20);
  }
  /** the press itself (user: 要给小手做一个点击的特效，而不是点击没反应): a flash and two rings spread from the fingertip, small stars and dots fly
   *  off, in her pink / violet / blue */
  const HUES = ['#ff9acb', '#b39bff', '#7cc3ff', '#ffd36e', '#c9b8ff'];
  function burst(px: number, py: number, delay: number) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div');
    box.className = 'burst';
    box.style.cssText = `left:${px}px;top:${py}px`;
    const add = (cls: string, frames: Keyframe[], o: KeyframeAnimationOptions, css = '', text = '') => {
      const e = document.createElement('i');
      e.className = cls;
      e.style.cssText = css;
      e.textContent = text;
      box.append(e);
      e.animate(frames, { fill: 'both', easing: 'cubic-bezier(.15,.7,.3,1)', ...o, delay: delay + Number(o.delay ?? 0) });
    };
    add('flash', [{ transform: 'scale(.2)', opacity: 0.75 }, { transform: 'scale(1)', opacity: 0 }], { duration: 300 });
    add('ring', [{ transform: 'scale(.25)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 380 });
    add('ring two', [{ transform: 'scale(.2)', opacity: 0.9 }, { transform: 'scale(1)', opacity: 0 }], { duration: 480, delay: 90 });
    const turn = Math.random() * 60;
    for (let i = 0; i < 8; i++) {
      // all round, but fewer behind the paw (lower right)
      const a = ((turn + i * 45) * Math.PI) / 180, far = (i % 2 ? 25 : 36) + Math.random() * 9, x = Math.cos(a) * far, y = Math.sin(a) * far;
      const star = i % 2 === 0, col = HUES[i % HUES.length];
      add(star ? 'star' : 'dot', [{ transform: 'translate(0,0) scale(.3)', opacity: 1 }, { transform: `translate(${x * 0.85}px,${y * 0.85}px) scale(1) rotate(60deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(${x}px,${y + 5}px) scale(.2) rotate(130deg)`, opacity: 0 }], { duration: 460 + Math.random() * 120 }, star ? `color:${col}` : `background:${col}`, star ? '✦' : '');
    }
    layer.append(box);
    window.setTimeout(() => box.remove(), delay + 680);
  }

  // ---- following (user: 用户的鼠标在哪里，人物的小手在哪里; switch `pawFollow` in 设置): over the phone the paw IS the pointer — its fingertip
  // is the hot spot and the system's arrow is hidden. It comes from the lower right with a short solid sleeve (a fading one was
  // rejected: 袖口不要半透明), so it covers little of what lies up and left of the tip, and leans a bit against the movement.
  const REST = 228; // degrees: the arm goes off to the lower right
  let follow = false, over = false, raf = 0, tx = 0, ty = 0, x0 = 0, y0 = 0, lean = 0, leanV = 0, last = 0;
  // how far the paw is pressed onto the glass (0…1, springs back past 0 when you let go); held down it stays pressed
  let push = 0, pushV = 0, downAt = -1e9, isDown = false;
  const hand = document.createElement('div');
  hand.className = 'arm hand';
  hand.innerHTML = `<svg width="1" height="1" overflow="visible"><defs>${sleeve('hand')}</defs><g class="slide">${art(0, 'hand')}</g></svg>`;
  phone.append(hand);
  function place() {
    // pressing: the whole hand goes down toward the fingertip, shorter and fatter, and tips forward a little
    const s = 0.92 * (1 - 0.13 * push);
    hand.style.transform = `translate(${x0}px, ${y0}px) rotate(${REST + lean - 7 * push}deg) scale(${s * (1 - 0.14 * push)}, ${-s * (1 + 0.1 * push)})`;
  }
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016), q = 1 - Math.exp(-42 * dt), vx = (tx - x0) * q;
    last = now;
    x0 += vx;
    y0 += (ty - y0) * q;
    leanV += ((Math.max(-16, Math.min(16, (vx / dt) * 0.016)) - lean) * 150 - leanV * 15) * dt;
    lean += leanV * dt;
    const want = isDown || now - downAt < 90 ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      pushV += ((want - push) * (want ? 1500 : 620) - pushV * (want ? 62 : 17)) * (dt / 4); // down fast, back up with a bounce
      push += pushV * (dt / 4);
    }
    place();
    raf = over || Math.abs(lean) > 0.05 ? requestAnimationFrame(frame) : 0;
  }
  let toldAt = -1e9;
  function seen(on: boolean) {
    if (on === over) return;
    over = on;
    toldAt = -1e9;
    isDown = false;
    if (!on) at01(null, 0); // her own paw goes back to her small phone
    hand.classList.toggle('on', on);
    if (on && !raf) ((last = performance.now()), (raf = requestAnimationFrame(frame)));
  }
  function moved(e: PointerEvent) {
    if (!follow) return;
    if (!(e.buttons & 1)) isDown = false;
    const b = phone.getBoundingClientRect();
    tx = e.clientX - b.left;
    ty = e.clientY - b.top;
    if (!over) ((x0 = tx + 26), (y0 = ty + 30), (lean = leanV = 0)); // it comes in from where its arm is
    seen(true);
    const now = performance.now();
    if (now - toldAt > 40) ((toldAt = now), at01((tx / b.width) * 2 - 1, (ty / b.height) * 2 - 1));
  }
  function press(e: PointerEvent) {
    isDown = true;
    downAt = performance.now();
    if (e.target instanceof Element && e.target.closest('.g-paper .g-now')) return; // (writing a signature: no fireworks at every stroke)
    const b = layer.getBoundingClientRect();
    burst(e.clientX - b.left, e.clientY - b.top, 45);
  }
  addEventListener('pointerup', () => (isDown = false));
  for (const card of surfaces) {
  card.addEventListener('pointermove', moved);
  card.addEventListener('pointerenter', moved);
  card.addEventListener('pointerleave', () => seen(false));
  }

  const button = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLButtonElement>('button') : null);
  for (const card of surfaces) card.addEventListener('pointerdown', (e) => {
    moved(e); // (a press can come without a move before it)
    if (e.button !== 0) return;
    if (follow) {
      // anywhere on the phone, not only on buttons
      at = performance.now();
      tapped();
      return press(e);
    }
    const b = button(e.target);
    if (b && !b.disabled) tap(e.clientX, e.clientY);
  });
  // pressed with the keyboard: the middle of the button
  for (const card of surfaces) card.addEventListener('click', (e) => {
    const b = button(e.target);
    if (!b || e.detail !== 0) return;
    const r = b.getBoundingClientRect();
    if (r.width) tap(r.left + r.width / 2, r.top + r.height * 0.6);
  });
  return {
    tap,
    /** the paw follows the mouse over the phone (true), or only comes to press what you click (false) */
    setFollow(on: boolean) {
      follow = on;
      phone.classList.toggle('follow', on);
      if (!on) seen(false);
    },
    /** ms until the paw has landed and started back (0: no tap going on) */
    landed: () => Math.max(0, at + 230 - performance.now()),
  };
}
