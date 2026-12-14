/** The drive's own scene, set up in a bare page for render.mjs to photograph. */
import { WebGLRenderer } from 'three';
import { DriveScene } from '../../src/lib/drive/scene';
import { createDrive, type Town } from '../../src/lib/drive/shot';

type Stage = { start(town: Town, width: number, height: number): Promise<void>; shoot(p: number): string };
const stage: Stage = {
  async start(town, width, height) {
    const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    // Twice the size, then halved by the encoder: software antialiasing alone leaves thin roads broken.
    renderer.setSize(width * 2, height * 2, false);
    const scene = await DriveScene.create(renderer, town, createDrive(town), { light: false, font: 'Manrope' });
    stage.shoot = (p) => {
      scene.render(p, width, height);
      return renderer.domElement.toDataURL('image/png');
    };
  },
  shoot: () => '',
};
(window as unknown as { stage: Stage }).stage = stage;
