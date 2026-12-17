// TuneSmith가 만든 소리를 public/audio/로 가져옵니다. OGG는 그대로 복사하고, OGG를 못 트는 브라우저(아이폰 Safari 등)를 위해 MP3도 만듭니다
// 쓰는 법: node tools/audio-copy.mjs
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const T = 'D:/Claude/TuneSmith/outputs/makerhub/', FF = process.env.FFMPEG ?? 'D:/Cursor/SpriteGen/node_modules/ffmpeg-static/ffmpeg.exe', OUT = 'public/audio/';
const music = { village: 'hub-20261217051732-3f21', field: 'hub-20261217051803-2020', boss: 'hub-20261217051810-6608', quest: 'hub-20261217051839-42c3', item: 'hub-20261217051841-637c', victory: 'hub-20261217051842-da7b' };
const SFX = 'hub-20261217052235-b63a', sfx = ['swing', 'heavy', 'hit', 'smash', 'block', 'hurt', 'roll', 'step', 'splash', 'wade', 'stroke', 'bounce', 'pop', 'slam', 'fire', 'boom', 'zap', 'river', 'campfire'];
mkdirSync(OUT, { recursive: true });
const put = (wav, ogg, name, rate) => {
  copyFileSync(ogg, OUT + name + '.ogg');
  const r = spawnSync(FF, ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', rate, OUT + name + '.mp3']);
  if (r.status !== 0) throw new Error(name + ': ' + r.stderr);
  console.log('ok', name);
};
for (const [k, j] of Object.entries(music)) put(T + j + '/' + k + '.wav', T + j + '/' + k + '.ogg', k, '128k');
for (const k of sfx) put(T + SFX + '/' + k + '_1.wav', T + SFX + '/' + k + '_1.ogg', k, '96k');
if (!existsSync(FF)) console.log('ffmpeg 없음');
