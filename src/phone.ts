// The help panel as a flip phone (user: 小人要类似翻开一个手机, its screen is the panel). `#phone` grows out of her paw's height at the
// edge that faces her while its upper half swings open over the hinge; closing is the same backwards. Her small phone does it at the
// same time (xiaohei.js `drawPhone`).
//
// The upper half is a real 3D box (`.leaf`): the screen (a throw-away copy of the card) on one side, the cover on the other, and the
// phone's THICKNESS between them. A half without thickness shrank to a bare line when it stood edge-on, and cover and screen were two
// animations with a hitch between them (user: 中间那格瞬间好像就是一个线). Now it is one turn of one box, and edge-on you see its rim.
// Light and shadow follow the turn. The live card shows only its lower half until the leaf lies flat.
export interface From { side: 'left' | 'right'; y: number }

const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.2l2.9 6.2 6.8.8-5 4.7 1.3 6.7-6-3.3-6 3.3 1.3-6.7-5-4.7 6.8-.8z"/></svg>';
const THICK = 9, SLICES = 8, RIM_TONES = ['#a99be0', '#d9d0fa', '#f3efff', '#e2daff', '#c3b6f2', '#a99be0'];
const OPEN = { wait: 130, grow: 480, turnAt: 70, turn: 510 };
export const CLOSE = { turn: 250, shrinkAt: 120, shrink: 180 }; // windows.rs MENU_FOLD hides the window right after

export function createPhone(phone: HTMLElement, card: HTMLElement) {
  let run = 0, flip: HTMLElement | null = null, anims: Animation[] = [];
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tidy() {
    for (const a of anims) a.cancel();
    anims = [];
    flip?.remove();
    flip = null;
    card.style.clipPath = '';
  }
  function play(el: Element, frames: Keyframe[], delay: number, duration: number, easing = 'linear') {
    anims.push(el.animate(frames, { delay, duration, easing, fill: 'both' }));
  }
  /** builds the box over the live card, which keeps only its lower half */
  function build() {
    const div = (cls: string, ...kids: HTMLElement[]) => {
      const e = document.createElement('div');
      e.className = cls;
      e.append(...kids);
      return e;
    };
    const copy = card.cloneNode(true) as HTMLElement;
    copy.inert = true;
    // the same look as the live one, or the command bar changes the moment the flip ends
    if (card.contains(document.activeElement)) document.activeElement!.closest('.bar') && copy.querySelector('.bar')?.classList.add('lit');
    const typed = card.querySelector<HTMLInputElement>('input'), shown = copy.querySelector<HTMLInputElement>('input');
    if (typed && shown) shown.value = typed.value; // (cloning leaves out what was typed)
    for (const [i, e] of [...card.querySelectorAll<HTMLElement>('#home, #results, #acts-list, #setup-list')].entries()) void (copy.querySelectorAll<HTMLElement>('#home, #results, #acts-list, #setup-list')[i].dataset.top = String(e.scrollTop));
    // a canvas is copied empty: draw what it shows (the 表情 / 动作 page's G娘) onto the copy
    for (const [i, c] of [...card.querySelectorAll('canvas')].entries()) {
      const to = copy.querySelectorAll('canvas')[i];
      if (c.width && c.offsetParent) ((to.width = c.width), (to.height = c.height), to.getContext('2d')?.drawImage(c, 0, 0));
    }
    copy.style.height = card.offsetHeight + 'px';
    const cover = div('cover');
    cover.innerHTML = STAR;
    // the thickness: the same rounded outline, slice behind slice, so it follows the corners exactly (straight strips along the edges poked
    // out of the round corners while it turned, user: 上半部分的边缘好像有点穿模); one strip inside fills the gaps when it stands edge-on
    const slices = Array.from({ length: SLICES }, (_, i) => {
      const e = div('slice');
      const u = (i + 1) / (SLICES + 1); // light in the middle of the rim, darker toward both faces
      e.style.transform = `translateZ(${(-THICK * u).toFixed(2)}px)`;
      e.style.background = RIM_TONES[Math.min(RIM_TONES.length - 1, Math.floor(u * RIM_TONES.length))];
      return e;
    });
    const dim = div('dim'), leaf = div('leaf', div('front', copy, dim), div('line'), ...slices, div('fill'), cover), shade = div('shade'), cast = div('cast');
    leaf.style.setProperty('--thick', THICK + 'px');
    flip = div('flip', cast, shade, leaf);
    flip.setAttribute('aria-hidden', 'true');
    phone.append(flip); // (after the card: ids still find the live one)
    for (const e of copy.querySelectorAll<HTMLElement>('[data-top]')) e.scrollTop = Number(e.dataset.top);
    card.style.clipPath = 'inset(calc(50% - 1px) -40px -40px -40px)'; // 1 px under the leaf, or a hairline shows between the halves
    return { leaf, dim, shade, cast };
  }
  const origin = (f: From) => (phone.style.transformOrigin = `${f.side === 'left' ? 'calc(100% + 26px)' : '-26px'} ${f.y - phone.offsetTop}px`);
  return {
    /** unfold; wait = ms her own phone needs to come up first */
    open(from: From, wait = OPEN.wait) {
      const id = ++run;
      tidy();
      origin(from);
      if (still()) return void phone.classList.add('on');
      phone.classList.remove('on');
      window.setTimeout(() => {
        if (id !== run) return;
        const { leaf, dim, shade, cast } = build();
        phone.classList.add('on');
        play(phone, [{ transform: 'scale(.12)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'none', opacity: 1 }], 0, OPEN.grow, 'cubic-bezier(.25,.7,.3,1)');
        // −180° = folded down over the lower half, 0 = open; one continuous turn that slows down and settles
        const turn = 'cubic-bezier(.42,.02,.2,1)';
        play(leaf, [{ transform: 'rotateX(-180deg)' }, { transform: 'rotateX(0deg)' }], OPEN.turnAt, OPEN.turn, turn);
        play(cast, [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], OPEN.turnAt, OPEN.turn, turn);
        play(dim, [{ opacity: 0.5 }, { opacity: 0.34, offset: 0.55 }, { opacity: 0 }], OPEN.turnAt, OPEN.turn, turn);
        play(shade, [{ opacity: 0.9 }, { opacity: 0.5, offset: 0.5 }, { opacity: 0 }], OPEN.turnAt, OPEN.turn, turn);
      }, wait);
      // by the clock, not by the animations' own events: a window that is covered up may pause those
      window.setTimeout(() => id === run && tidy(), wait + OPEN.turnAt + OPEN.turn + 30);
    },
    /** fold shut; the window hides right after (windows.rs MENU_FOLD) */
    close(to?: From) {
      const id = ++run;
      if (!phone.classList.contains('on')) return;
      tidy();
      if (to) origin(to);
      if (!still()) {
        const { leaf, dim, shade, cast } = build(), turn = 'cubic-bezier(.5,0,.35,1)';
        play(leaf, [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-180deg)' }], 0, CLOSE.turn, turn);
        play(cast, [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }], 0, CLOSE.turn, turn);
        play(dim, [{ opacity: 0 }, { opacity: 0.5 }], 0, CLOSE.turn, turn);
        play(shade, [{ opacity: 0 }, { opacity: 0.9 }], 0, CLOSE.turn, turn);
        play(phone, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: 'scale(.1)', opacity: 0 }], CLOSE.shrinkAt, CLOSE.shrink, 'cubic-bezier(.5,0,.8,.5)');
      }
      window.setTimeout(() => id === run && (phone.classList.remove('on'), tidy()), CLOSE.shrinkAt + CLOSE.shrink + 5);
    },
  };
}
