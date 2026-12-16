// Made-up numbers for the browser preview of 这台电脑.
import type { Stats } from './usage';
/** (a function, so that nothing of it is left in the package) */
export const sampleUsage = () => {
const G = 1073741824, g = (name: string, cpu: number, mem: number, n: number, ...procs: string[]) => ({ name, path: null, cpu, mem: mem * G, n, procs: procs.map((p, i) => ({ name: p, pid: 4000 + i * 37, cpu: (cpu * 0.6) / (i + 1), mem: (mem * G * 0.5) / (i + 1) })) });
const l = [g('屏幕画面', 5, 1.05, 1, 'WindowServer'), g('Visual Studio Code', 4.2, 5.23, 32, 'Code Helper (Renderer)', 'Code', 'Code Helper (Plugin)'), g('系统后台', 3.1, 3.28, 370, 'launchservicesd', 'distnoted'), g('微信', 2.4, 3.57, 18, 'WeChat', 'WeChatAppEx Helper (Renderer)'), g('WPS Office', 2.1, 2.94, 10, 'wpsoffice', 'wpscloudsvr'), g('G娘（我自己）', 1.9, 0.6, 4, 'com.apple.WebKit.WebContent', 'TinyPet')];
return {
  stats: { battery: { percent: 82, charging: false, onAc: false }, cpu: { user: 11, sys: 9, cores: [51, 40, 26, 14, 14, 6, 24, 17, 91, 6] }, mem: { total: 16 * G, app: 3.7 * G, wired: 4 * G, packed: 4 * G, files: 3.3 * G, swap: 11.7 * G, pressure: 1 }, disk: { free: 329e9, total: 494e9 } } as Stats,
  top: { cpu: [...l].sort((a, b) => b.cpu - a.cpu), mem: [...l].sort((a, b) => b.mem - a.mem), n: 717 },
  big: { places: ([['macOS 系统', 27.5], ['VS Code 的扩展', 17.5], ['软件的数据', 14.1], ['内存挪过来的', 13.6], ['下载', 11.7], ['应用', 10.1], ['文稿', 9.8], ['缓存', 9.6], ['iCloud 云盘', 4.7]] as [string, number][]).map(([name, n]) => ({ name, path: name.startsWith('macOS') ? '/System' : name.startsWith('内存') ? '/System/Volumes/VM' : '/' + name, bytes: n * 1e9 })), files: ([['一个很大的文件.zip', 6.95], ['ChatGPT', 1.73], ['Google Chrome', 1.52]] as [string, number][]).map(([name, n]) => ({ name, path: '/' + name, bytes: n * 1e9 })) },
};
};
