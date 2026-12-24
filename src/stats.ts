import type { WebGPURenderer } from 'three/webgpu';
import { find } from './dom';

const REFRESH_MS = 500;

/** Frame rate and graphics card, shown by pressing F. For working out why it's slow. */
export class Stats {
  private readonly root = find('#stats');
  private frames = 0;
  private slowest = 0;
  private since = 0;
  private last = 0;

  constructor(private readonly renderer: WebGPURenderer) {
    window.addEventListener('keydown', (event) => {
      if (event.key.toLowerCase() !== 'f' || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLInputElement) return;
      this.root.hidden = !this.root.hidden;
    });
  }

  update(now: number) {
    this.slowest = Math.max(this.slowest, now - this.last);
    this.last = now;
    this.frames++;
    if (now - this.since < REFRESH_MS) return;
    if (!this.root.hidden) {
      const fps = Math.round((this.frames * 1000) / (now - this.since));
      const { width, height } = this.renderer.domElement;
      this.root.textContent = [
        `${fps} fps · slowest frame ${Math.round(this.slowest)} ms`,
        `${width} × ${height}`,
        describeGraphics(this.renderer),
      ].join('\n');
    }
    this.frames = this.slowest = 0;
    this.since = now;
  }
}

function describeGraphics({ backend }: WebGPURenderer) {
  const { device, gl } = backend as { device?: GPUDevice; gl?: WebGL2RenderingContext };
  if (gl) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return `WebGL2 · ${gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)}`;
  }
  const { vendor, architecture, description } = device?.adapterInfo ?? {};
  return `WebGPU · ${description || [vendor, architecture].filter(Boolean).join(' ') || 'unknown card'}`;
}
