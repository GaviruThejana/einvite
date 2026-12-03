import { useEffect, useRef } from 'react';

export type ExecutiveSceneState = {
  title: string;
  status: 'ATTENDING' | 'MAYBE' | 'DECLINED';
  tier: 'STANDARD' | 'VIP' | 'EXECUTIVE';
  guestCount: number;
  submitted: boolean;
};

/** Full-viewport Three.js background. The invitation controls never own or cover its canvas. */
export function ExecutiveThreeScene({ state }: { state: ExecutiveSceneState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let renderer: any;
    let frame = 0;
    let scene: any;
    const removers: Array<() => void> = [];

    const boot = async () => {
      try {
        // The app import map pins Three.js + examples to one matching CDN release.
        // @vite-ignore leaves browser import-map resolution intact.
        const threeSpecifier: string = 'three';
        const fontLoaderSpecifier: string = 'three/addons/loaders/FontLoader.js';
        const textGeometrySpecifier: string = 'three/addons/geometries/TextGeometry.js';
        const THREE: any = await import(/* @vite-ignore */ threeSpecifier);
        const { FontLoader }: any = await import(/* @vite-ignore */ fontLoaderSpecifier);
        const { TextGeometry }: any = await import(/* @vite-ignore */ textGeometrySpecifier);
        if (disposed) return;

        scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
        camera.position.set(0, 0, 13.5);
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.2;

        const main = new THREE.Group();
        scene.add(main);
        scene.add(new THREE.AmbientLight(0x4a1720, 1.5));
        const key = new THREE.DirectionalLight(0xff1e27, 3.8);
        key.position.set(5, 6, 8);
        scene.add(key);
        const goldRim = new THREE.DirectionalLight(0xffd27d, 2.8);
        goldRim.position.set(-5, 6, 5);
        scene.add(goldRim);
        const glow = new THREE.PointLight(0xff303a, 4.8, 18);
        glow.position.set(0, -1.4, 3.5);
        scene.add(glow);

        const textGroup = new THREE.Group();
        main.add(textGroup);
        const redMaterial = new THREE.MeshPhysicalMaterial({
          color: 0xd90818, emissive: 0x3a0005, metalness: 0.64, roughness: 0.17,
          clearcoat: 1, clearcoatRoughness: 0.1,
        });
        const goldMaterial = new THREE.MeshPhysicalMaterial({
          color: 0xf5c26b, emissive: 0x4a2605, metalness: 0.84, roughness: 0.2, clearcoat: 0.9,
        });
        let font: any;
        let titleMesh: any;
        const setTitle = (raw: string) => {
          if (!font || !titleMesh) return;
          const label = String(raw || 'Executive Summit').trim().toUpperCase().slice(0, 38) || 'SUMMIT';
          const geometry = new TextGeometry(label, {
            font, size: 0.24, height: 0.2, curveSegments: 8, bevelEnabled: true,
            bevelThickness: 0.015, bevelSize: 0.01, bevelSegments: 2,
          });
          geometry.computeBoundingBox();
          const width = geometry.boundingBox.max.x - geometry.boundingBox.min.x;
          geometry.center();
          const old = titleMesh.geometry;
          titleMesh.geometry = geometry;
          titleMesh.scale.setScalar(width > 4.7 ? 4.7 / width : 1);
          old.dispose();
        };
        const addText = (text: string, size: number, y: number, material: any) => {
          const geometry = new TextGeometry(text, {
            font, size, height: 0.72, curveSegments: 12, bevelEnabled: true,
            bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 4,
          });
          geometry.center();
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(0, y, 0.18);
          textGroup.add(mesh);
          return mesh;
        };
        new FontLoader().load(
          'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json',
          (loaded: any) => {
            if (disposed) return;
            font = loaded;
            addText('VIP', 1.72, 1.12, redMaterial);
            addText('ROOM', 1.08, -0.26, redMaterial);
            titleMesh = addText(stateRef.current.title || 'Executive Summit', 0.24, -1.22, goldMaterial);
            setTitle(stateRef.current.title);
          },
          undefined,
          () => console.info('3D typeface unavailable; invitation controls remain usable.'),
        );

        const diamondGeometry = new THREE.OctahedronGeometry(1, 0);
        const diamondMaterial = new THREE.MeshPhysicalMaterial({
          color: 0xffe9bd, emissive: 0x3b0710, metalness: 0.55, roughness: 0.12, clearcoat: 1, flatShading: true,
        });
        const diamonds: Array<{ mesh: any; y: number; phase: number; scale: number }> = [];
        [[-3, 2.9, -1.2, 0.27], [3, 2.25, -0.8, 0.38], [-2.8, 0.2, 0.5, 0.3], [3.2, -0.2, 0.7, 0.24]].forEach((point, index) => {
          const mesh = new THREE.Mesh(diamondGeometry, diamondMaterial);
          mesh.position.set(point[0], point[1], point[2]);
          mesh.scale.setScalar(point[3]);
          main.add(mesh);
          diamonds.push({ mesh, y: point[1], phase: index * 1.4, scale: point[3] });
        });

        const business = new THREE.Group();
        business.position.set(0.45, -2.35, 0.65);
        main.add(business);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.82, 32, 32), new THREE.MeshPhysicalMaterial({
          color: 0x15080d, metalness: 0.85, roughness: 0.2, clearcoat: 1,
        }));
        business.add(core);
        const globeMaterial = new THREE.MeshBasicMaterial({ color: 0xf5c26b, wireframe: true, transparent: true, opacity: 0.4 });
        const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), globeMaterial);
        business.add(globe);
        const goldRingMaterial = new THREE.MeshStandardMaterial({ color: 0xffcf70, emissive: 0x553300, metalness: 0.9, roughness: 0.15 });
        const redRingMaterial = new THREE.MeshStandardMaterial({ color: 0xff2a38, emissive: 0x660008, metalness: 0.82, roughness: 0.19 });
        const ringOne = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.021, 12, 80), goldRingMaterial);
        ringOne.rotation.set(1.15, 0.35, 0);
        const ringTwo = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.018, 12, 80), redRingMaterial);
        ringTwo.rotation.set(-0.95, -0.45, 0.2);
        business.add(ringOne, ringTwo);
        [[ringOne, 1.3], [ringTwo, -1.55]].forEach(([ring, x]: any) => {
          const node = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 16), ring.material);
          node.position.set(x, 0, 0);
          ring.add(node);
        });

        const barGroup = new THREE.Group();
        barGroup.position.set(-1.42, -0.5, 0.62);
        barGroup.rotation.y = 0.28;
        business.add(barGroup);
        const bars: any[] = [];
        [0.55, 0.82, 1.08, 1.37, 1.62].forEach((height: number, index: number) => {
          const geometry = new THREE.BoxGeometry(0.18, height, 0.18);
          geometry.translate(0, height / 2, 0);
          const bar = new THREE.Mesh(geometry, index % 2 ? goldRingMaterial : redRingMaterial);
          bar.position.set(-0.38 + index * 0.24, -0.35, 0);
          barGroup.add(bar);
          bars.push(bar);
        });

        const particleGeometry = new THREE.BufferGeometry();
        const particlePositions = new Float32Array(160 * 3);
        for (let i = 0; i < particlePositions.length; i += 3) {
          particlePositions[i] = (Math.random() - 0.5) * 15;
          particlePositions[i + 1] = (Math.random() - 0.5) * 17;
          particlePositions[i + 2] = (Math.random() - 0.5) * 8;
        }
        particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
        const particleMaterial = new THREE.PointsMaterial({ color: 0xffc875, size: 0.045, transparent: true, opacity: 0.58 });
        const particles = new THREE.Points(particleGeometry, particleMaterial);
        scene.add(particles);

        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let targetX = 0;
        let targetY = 0;
        const onPointer = (event: PointerEvent) => {
          targetX = (event.clientX / window.innerWidth - 0.5) * 2;
          targetY = (event.clientY / window.innerHeight - 0.5) * 2;
        };
        const onResize = () => {
          camera.aspect = window.innerWidth / window.innerHeight;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
          renderer.setSize(window.innerWidth, window.innerHeight);
        };
        const onState = (event: Event) => {
          const next = (event as CustomEvent<ExecutiveSceneState>).detail;
          setTitle(next.title);
          const attending = next.status === 'ATTENDING';
          const declined = next.status === 'DECLINED';
          const tierBoost = next.tier === 'EXECUTIVE' ? 1.55 : next.tier === 'VIP' ? 1.3 : 1;
          const activity = declined ? 0.45 : attending ? 1 : 0.7;
          bars.forEach((bar, index) => {
            const base = 0.5 + Math.min(0.95, next.guestCount / 20) * 0.76 +
              (next.tier === 'EXECUTIVE' ? 0.2 : next.tier === 'VIP' ? 0.1 : 0);
            bar.userData.baseScale = declined ? 0.55 : Math.min(1.8, base * (0.87 + index * 0.045));
            bar.material.emissiveIntensity = activity * tierBoost * (next.submitted ? 1.55 : 1);
            bar.material.color.set(declined ? 0x6a4850 : index % 2 === 0 ? 0xff263b : 0xffcf70);
          });
          goldRingMaterial.emissiveIntensity = activity * tierBoost * (next.submitted ? 1.8 : 1);
          redRingMaterial.emissiveIntensity = activity * (next.tier === 'STANDARD' ? 1 : 1.5);
          globeMaterial.opacity = declined ? 0.2 : attending ? 0.46 : 0.32;
          particleMaterial.color.set(declined ? 0xa08087 : next.tier === 'STANDARD' ? 0xffc875 : 0xffdf9c);
          particleMaterial.opacity = next.submitted ? 0.9 : declined ? 0.25 : 0.58;
          diamondMaterial.emissive.set(next.submitted ? 0x65101a : declined ? 0x17080a : 0x3b0710);
          glow.intensity = (attending ? 5 : declined ? 1.8 : 3.2) * tierBoost * (next.submitted ? 1.35 : 1);
          diamonds.forEach((diamond) => diamond.mesh.scale.setScalar(diamond.scale * (next.submitted ? 1.08 : 1)));
        };
        window.addEventListener('pointermove', onPointer, { passive: true });
        window.addEventListener('resize', onResize);
        window.addEventListener('executive-invite-state', onState);
        removers.push(() => window.removeEventListener('pointermove', onPointer));
        removers.push(() => window.removeEventListener('resize', onResize));
        removers.push(() => window.removeEventListener('executive-invite-state', onState));
        onState(new CustomEvent('executive-invite-state', { detail: stateRef.current }));

        const clock = new THREE.Clock();
        const animate = () => {
          if (disposed) return;
          frame = window.requestAnimationFrame(animate);
          const time = clock.getElapsedTime();
          const motion = reduceMotion ? 0.15 : 1;
          main.rotation.y += (targetX * 0.27 - main.rotation.y) * 0.045 * motion;
          main.rotation.x += (targetY * 0.18 - main.rotation.x) * 0.045 * motion;
          textGroup.position.y = Math.sin(time * 1.3) * 0.08 * motion;
          diamonds.forEach((diamond) => {
            diamond.mesh.rotation.x += 0.004 * motion;
            diamond.mesh.rotation.y += 0.007 * motion;
            diamond.mesh.position.y = diamond.y + Math.sin(time * 1.25 + diamond.phase) * 0.12 * motion;
          });
          globe.rotation.y = time * 0.32 * motion;
          globe.rotation.x = Math.sin(time * 0.35) * 0.14;
          core.rotation.y = -time * 0.18 * motion;
          const current = stateRef.current;
          ringOne.rotation.z = time * (current.status === 'ATTENDING' ? 0.68 : 0.32) * motion *
            (current.tier === 'EXECUTIVE' ? 1.45 : current.tier === 'VIP' ? 1.2 : 1);
          ringTwo.rotation.z = -time * (current.status === 'DECLINED' ? 0.26 : 0.48) * motion;
          bars.forEach((bar, index) => {
            const pulse = reduceMotion ? 0 : Math.sin(time * 2 + index * 0.6) * 0.05;
            bar.scale.y = (bar.userData.baseScale || 1) * (1 + pulse);
          });
          particles.rotation.y = time * 0.026 * motion;
          renderer.render(scene, camera);
        };
        animate();
      } catch (error) {
        if (!disposed) console.warn('Three.js could not load; the invitation remains available.', error);
        if (renderer) renderer.dispose();
      }
    };

    void boot();
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      removers.forEach((remove) => remove());
      if (scene) {
        scene.traverse((object: any) => {
          if (object.geometry) object.geometry.dispose();
          if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((material: any) => material.dispose());
        });
      }
      if (renderer) renderer.dispose();
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('executive-invite-state', { detail: state }));
  }, [state]);

  return <canvas ref={canvasRef} className="exec-scene-canvas" aria-hidden="true" />;
}
