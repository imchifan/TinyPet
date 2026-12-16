// wardrobe.html: the phone's 表情 / 动作 page on a page of its own — only for checking in the browser (the app shows it in the help phone)
import { mountActs } from './acts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
mountActs({ canvas: $<HTMLCanvasElement>('preview'), box: $('wear'), now: $('now') }).start();
