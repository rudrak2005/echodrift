import { Application, Graphics } from 'pixi.js';

async function boot(): Promise<void> {
  const app = new Application();
  // Spec 16.4: webgpu->webgl->canvas | DPR cap 2 | antialias off.
  // app.init() Partial<ApplicationOptions> leta hai — direct literal, no cast.
  // Note: `manageImports` PixiJS v8 ka real option nahi (spec flag tha) —
  // runtime unknown keys ignore karta hai; typed literal me sirf real options.
  await app.init({
    preference: ['webgpu', 'webgl', 'canvas'],
    resizeTo: window,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    antialias: false,
    autoDensity: true,
    background: '#0e1630',
  });
  const mount = document.querySelector<HTMLDivElement>('#app');
  if (!mount) throw new Error('#app mount not found');
  mount.appendChild(app.canvas);

  // Day 1 greybox smoke: ground strip + car block @24% left ancho
  const scene = new Graphics();
  scene.rect(0, app.screen.height - 80, app.screen.width, 80).fill(0x1d2a52);
  scene.rect(app.screen.width * 0.24, app.screen.height - 140, 120, 60).fill(0x2757ff);
  app.stage.addChild(scene);

  console.info('[EchoDrift] boot ok', {
    build: import.meta.env.VITE_BUILD_TAG ?? 'dev',
    pokiDev: import.meta.env.VITE_POKI_DEV ?? '0',
    screen: { w: app.screen.width, h: app.screen.height }
  });
}

boot().catch((error) => {
  console.error('[EchoDrift] boot failed', error);
  const mount = document.getElementById('app');
  if (mount) mount.textContent = 'Renderer failed';
});
