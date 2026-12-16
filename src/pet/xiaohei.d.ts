export type Mode = 'idle' | 'shy' | 'meh' | 'surprise' | 'cover' | 'sleep';
export type Pose = 'auto' | 'sit' | 'stand';
export interface Wear {
  /** which character: 小黑 (black cat girl), GPT (white-haired dragon girl) or 大肥鱼 (blue whale maid, bitmap layers) */
  char?: 'xiaohei' | 'gpt' | 'dafeiyu';
  top: string; bottom: string; hat: string; eye: string; hair: string; look: string;
  col: Record<string, string>;
}
interface Named { n: string }
export interface Catalog {
  WEAR: Record<'top' | 'bottom' | 'hat', Record<string, Named & { c?: string }>>;
  PAL: string[];
  EYES: Record<string, Named & { i: string[]; r?: string[] }>;
  LOOKS: Record<string, Named>;
  HAIR: Record<string, Named>;
}
/** an expression layered on the current mode; every field optional, 0 = unchanged */
export interface Face {
  /** eyelids: + heavier / narrowed (≈ 16 = half shut), − wider (≈ −13 = wide open) */
  op?: number;
  /** brow height: − raised, + lowered */
  by?: number;
  /** brow angle: + inner ends up (worried, pondering), − inner ends down (frowning, focused) */
  bt?: number;
  /** closed-mouth shape when the mouth is not open */
  mouth?: 'flat' | 'smile' | 'grin' | 'hmm' | 'pout' | 'smirk' | 'wavy';
  /** mouth opening 0..1 (0.25 = a small "o") */
  mo?: number;
  /** cheek blush 0..1 */
  blush?: number;
  /** head tilt in radians (+ tilts to her left) */
  roll?: number;
  /** ahoge bend */
  aho?: number;
  /** ears, each: + perked up, − drooped (≈ ±0.3) */
  earL?: number;
  earR?: number;
  /** eyes closed extra 0..1 (1 = shut) */
  lid?: number;
  /** turn her body and head to a three-quarter view: −1 (to her right / screen left) … 1 */
  turn?: number;
  /** lean in toward something: [x shift, y shift (world units), nearness 0..1 (head a touch bigger)] */
  lean?: [number, number, number];
  /** happy closed eyes "^ ^" (0..1, shown above 0.5) */
  smileEyes?: number;
  /** tail energy: + faster and wider swish, − lazy (≈ −0.6 … 1.5) */
  tail?: number;
  /** G娘: one of the art's own expressions (eyes from the art, its mouth drawn to match) */
  art?: Expr;
}
/** G娘's expressions: happy ^ ^, stretch (eyes from her art); shy (her normal eyes, a drawn blush) */
/** 'huff' = 假装生气, 'hum' = 哼歌 */
export type Expr = 'happy' | 'shy' | 'stretch' | 'huff' | 'hum';
export type Spring = 'yaw' | 'pit' | 'roll' | 'bounce' | 'aho' | 'earL' | 'earR' | 'tail' | 'sway' | 'lift';
export interface XiaoheiOptions {
  /** read/write the outfit in localStorage (default true) */
  storage?: boolean;
  /** show the finished picture on a canvas of its own right below this one when WebGL isn't needed for it (much less work); this one keeps taking the mouse */
  direct?: boolean;
  /** the canvas always has the shape of her box (her own window): keep her at its left edge, sized by its height */
  pin?: boolean;
  /** world-space framing [x0, y0, x1, y1] */
  box?: [number, number, number, number];
}
export interface Xiaohei {
  catalog: Catalog;
  start(): void;
  stop(): void;
  resize(): void;
  /** active: keeps her seated at the desk; mouse (default true): her hand goes to the mouse */
  lookAt(x: number, y: number, active?: boolean, mouse?: boolean): void;
  /** being dragged: spiral eyes, a wobbly mouth, stars circling her head */
  dizzy(on: boolean): void;
  /** lie against a screen edge: the scene turns 90° so her head peeks in from that side; null = upright */
  setEdge(side: 'left' | 'right' | null): void;
  /** where the screen edge should cut the canvas in edge pose (CSS px from the canvas's left) */
  edgeX(side: 'left' | 'right'): number;
  sideX(side: 'left' | 'right'): [number, number];
  edgeTo(side: 'left' | 'right', x: number): number;
  /** at the edge, your cursor is over her: lean out a little */
  edgeLean(on: boolean): void;
  /** picked up (being dragged): a shy blush, eyes on you */
  held(on: boolean): void;
  bump(side: 'left' | 'right' | 'top', hard?: boolean): boolean;
  bumped(): boolean;
  headBox(): { l: number; r: number; t: number; b: number };
  /** the window moved by dx CSS px while she is held: her body swings like a pendulum */
  /** dizzy right now (she then ignores your keys, clicks and mouse moves) */
  isDizzy(): boolean;
  /** she ducks by dip and holds on at hands (world; null = paws free) — set every frame, null when over */
  haul(o: { dip: number; hands: [[number, number], [number, number]] | null; speed: number } | null): void;
  /** she pulls out a flip phone, held in both paws, and flips it open (the help panel is open); false = put away */
  phone(on: boolean): void;
  /** a file is held over her at canvas CSS px: she holds out her paws (null = it left); show = draw a sheet there, for a preview */
  offer(x: number | null, y?: number, show?: boolean, n?: number): void;
  /** it was let go: it drops into her paws; ms until she has it, 0 = she can't take it just now */
  take(n?: number): number;
  /** whatever was played on her ends at once and leaves nothing behind (the 表情 page, before the next one) */
  calm(): void;
  /** 砸键盘: both paws, six times, > <; ms it takes, 0 = she can't just now */
  smash(): number;
  /** 清理截图: she looks down at her keyboard and her tail slaps the delete key; ms until it hits, 0 = she can't just now (held, dizzy, at an edge, her phone is out) */
  wipe(): number;
  /** 镜头签: she pulls out a small tablet and a pen (false: puts it away); `phoneHand` moves the pen over its screen */
  pad(on: boolean): void;
  /** your mouse over the big phone (−1…1 each way; null = not over it): her finger goes to the same spot of her small phone's screen, the other paw holds it */
  phoneHand(x: number | null, y?: number): void;
  /** which of HER hands holds the phone while the other works its screen ('right' is on the left of the picture) */
  phoneHold(side: 'right' | 'left'): void;
  /** the panel lies dx, dy CSS px from where it opened: her phone shifts and tilts that way, and swings while it moves */
  phoneAt(dx: number, dy: number): void;
  /** a key of a password was pressed (never which one): dots on the plate over her keyboard, a small shiver */
  coverKey(): void;
  /** a thumb taps on it */
  phoneTap(): void;
  /** take back a pat (it turned out to be a double click) */
  unpat(): void;
  /** her paws take no keys and no mouse: held, dizzy, or the desk not fully back yet */
  handsOff(): boolean;
  /** her window is being dragged: she ignores your mouse until 0.7 s after it ends */
  dragging(on: boolean): void;
  /** the art's own (still) eyes instead of the painted moving ones, for ms; she also switches by herself on some blinks */
  origEyes(on?: boolean, ms?: number): void;
  swing(dx: number): void;
  /** where you grabbed her (canvas CSS px): the held swing hangs from there */
  grabAt(x: number, y: number): void;
  /** the window's position while you drag her (logical pt); drives the smooth swing */
  dragMove(x: number, y: number): void;
  /** confetti from two party poppers and a few small fireworks over her head */
  celebrate(): void;
  /** a key typed for the AI: tapped, auto-released, its bubble shows ch in lilac */
  aiKey(ch: string): void;
  /** a small faint card in her top-left corner while the AI works; null = gone */
  workCard(kind: 'run' | 'list' | 'page' | null, title?: string, text?: string): void;
  /** a key went down (a real label stays held until keyUp) */
  key(label: string | null, cmd?: boolean): void;
  /** ⌘C was pressed: a little folder leaps out of the keys beside her paw and back in, another colour each time; ok = false: nothing was copied, she tilts her head */
  copied(ok?: boolean): void;
  /** ⌘V: that folder looks out of any key and a sheet springs out of it */
  pasted(): void;
  /** ⌘X (ok = false: nothing was cut), ⌘Z, ⇧⌘Z, ⌘S, ⌘A */
  combo(name: 'cut' | 'undo' | 'redo' | 'save' | 'all', ok?: boolean): void;
  keyUp(label: string | null): void;
  /** a mouse button was clicked */
  click(button?: 'left' | 'right' | 'middle'): void;
  hit(x: number, y: number): boolean;
  onHead(x: number, y: number): boolean;
  /** what of her is at this point (canvas CSS px) */
  partAt(x: number, y: number): { part: 'key' | 'mouse' | 'head' | 'body'; key?: string } | null;
  /** you clicked a key of her keyboard: she types exactly that one; its label, or null when she can't type now */
  tapAt(x: number, y: number): string | null;
  /** head: happy */
  pat(): void;
  /** body: shy; x = where (canvas CSS px), she leans away from it */
  poke(x?: number): void;
  /** show one of G娘's art expressions for ms (default 2.6 s); null = back to normal */
  expr(name: Expr | null, ms?: number): void;
  exprs(): Expr[];
  setMode(m: Mode): void;
  getMode(): Mode;
  setPose(p: Pose): void;
  getPose(): Pose;
  setAuto(on: boolean): void;
  getWear(): Wear;
  setWear(w: Partial<Wear>, persist?: boolean): void;
  colOf(slot: 'top' | 'bottom' | 'hat'): string;
  shot(o?: Partial<Wear> & { mode?: Mode; yaw?: number; pitch?: number; desk?: boolean; type?: boolean; mouse?: boolean }): void;
  unfreeze(): void;
  tick(dt?: number): void;
  /** calls `f` before the next picture; while she is stopped, when she starts again */
  next(f: () => void): void;
  /** at most 30 / 45 / 60 pictures a second; fewer by itself while little moves */
  setMost(n: number): void;
  /** how many pictures were drawn so far (tests); 60 = always at full pace, 0 = as needed */
  drawn(pace?: number): number;
  /** hold her hands at world points [[lx, ly], [rx, ry]] (either may be null); null = back to normal */
  setHands(h: [[number, number] | null, [number, number] | null] | null, speed?: number): void;
  /** hide the desk and keyboard while she stays seated */
  setDesk(visible: boolean): void;
  /** tap the keys at the right edge with the tail instead of a paw */
  setTailTaps(on: boolean): void;
  /** the faster you type the happier she gets */
  setTypingJoy(on: boolean): void;
  /** 0 as always, 1 happy, 2 overjoyed, 3 sweating, 4 a little tired, 5 worn out */
  joyTier(): 0 | 1 | 2 | 3 | 4 | 5;
  /** who took the last key: 'left' / 'right' paw or 'tail' */
  tookBy(): string;
  /** her running pace (keys a second), mood 0…1, weariness 0…1 */
  joyState(): [number, number, number];
  /** 0 awake, 1 drowsy (nodding off), 2 asleep */
  sleepy(level: 0 | 1 | 2, quick?: boolean): void;
  sleepyLevel(): 0 | 1 | 2;
  /** the preview: one level (for 1: which smile) at once, for ms */
  joyDemo(tier: 0 | 1 | 2 | 3 | 4 | 5, open: boolean, ms: number): void;
  /** the idle pose: 0 both arms short, 1 mouse side short + the other long, null chosen when activity starts */
  idlePose(n: 0 | 1 | null): void;
  /** where her hands are right now, world coords [[lx, ly], [rx, ry]] */
  handPos(): [[number, number], [number, number]];
  /** look in a direction, x and y in −1..1 (negative = left / up) */
  gaze(x: number, y: number, active?: boolean, mouse?: boolean): void;
  /** where a key sits on her desk keyboard, canvas CSS px (unknown keys: the middle) */
  keyAt(label: string | null): [number, number];
  /** where her desk mouse is, canvas CSS px */
  mouseAt(): [number, number];
  /** move only the eyes toward a point (canvas CSS px); null = eyes follow the head again */
  /** desk angle: 0 keyboard straight, 1 angled (right end lower) with her turned toward it, 2 angled the other way; the mouse is always under her right hand */
  setDeskLayout(i: number): void;
  deskLayout(): number;
  /** keyboard model on G娘's desk */
  setKeyboard(id: string): void;
  keyboard(): string;
  /** which way her keyboard and mouse face: 'her' (mirrored, toward her) or 'user' (toward you, legends upright) */
  setKbFacing(f: 'her' | 'user'): void;
  kbFacing(): 'her' | 'user';
  keyboards(): { id: string; name: string; count: number }[];
  /** world box shown by the canvas [x0, y0, x1, y1]; wider than the default while a long keyboard is out */
  box(): [number, number, number, number];
  /** your real cursor (canvas CSS px): her desk mouse slides a little the same way */
  aimMouse(x: number, y: number): void;
  /** overall look (prototype): line 'ink' (thick black) | 'thin' (tinted anime line art); post 'none' | 'paint' (brushy filter + paper grain) */
  setLook(o: { line?: 'ink' | 'thin'; post?: 'none' | 'paint' }): void;
  /** a line around her whole silhouette: width in CSS px (0 = none), colour as CSS hex (default dark lilac) */
  setOutline(width: number, color?: string): void;
  /** crown highlight style */
  setCrown(v: 'blobs' | 'crescent' | 'shards' | 'plain'): void;
  /** anime cel-shaded hair: hard shadow shapes and highlight shards */
  setCel(on: boolean): void;
  /** hair detail: angel ring, clump shading, more strands, cool tips */
  setHairDetail(on: boolean): void;
  /** 2.5D light from the upper left (form shading, rim light, contact shadows) */
  setShade(on: boolean): void;
  /** eyes down on a key of her desk keyboard (null = its middle) */
  keyGaze(label: string | null): void;
  /** direction (−1…1) from her head to a point in canvas CSS px */
  toward(x: number, y: number): [number, number];
  eyesAt(x: number | null, y?: number): void;
  /** push springs for a lively pop that settles by itself */
  kick(o: Partial<Record<Spring, number>>): void;
  blink(kind?: 'quick' | 'slow' | 'double'): void;
  /** an expression on top of the mode; null = plain */
  setFace(f: Face | null): void;
  /** world → canvas CSS px is x * sc + ox, y * sc + oy; drop = how far the body is lowered (seated) */
  view(): { sc: number; ox: number; oy: number; drop: number };
}
export const BOX: [number, number, number, number];
export function createXiaohei(canvas: HTMLCanvasElement, opts?: XiaoheiOptions): Xiaohei;
