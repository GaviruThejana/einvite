import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import type { EventData } from '../types/models';
import { media } from '../services/api';

type CorporatePreviewInvitation = {
  slug: string;
  title: string;
  date: string;
  venue: string;
  data: EventData;
  template: { category: string };
};

export type CorporateInvitationVisualState = { status: 'ATTENDING' | 'DECLINED' | 'MAYBE'; count: number; tier: 'STANDARD' | 'VIP' | 'EXECUTIVE'; submitted: boolean };
type Props = { invitation: CorporatePreviewInvitation; viewport: 'desktop' | 'mobile'; mode?: 'preview' | 'public'; children?: ReactNode; visualState?: CorporateInvitationVisualState };

/** CORPORATE 3D TEMPLATE PREVIEW — isolated from wedding, birthday, engagement, and anniversary designs. */
export function CorporateInvitationPreview({ invitation, viewport, mode = 'preview', children, visualState }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latestTitleRef = useRef(invitation.title);
  const syncTitleRef = useRef<(title: string) => void>(() => undefined);
  latestTitleRef.current = invitation.title;
  const dateLabel = useMemo(() => {
    const date = new Date(invitation.date);
    return Number.isNaN(date.getTime()) ? 'Date and time to be confirmed' : date.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }, [invitation.date]);
  const agenda = useMemo(() => {
    const raw = invitation.data?.agenda;
    const entries = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
    return entries.map(value => typeof value === 'string' ? value.trim() : '').filter(Boolean).slice(0, 5);
  }, [invitation.data?.agenda]);
  const mapUrl = useMemo(() => {
    try {
      const url = new URL(typeof invitation.data?.mapUrl === 'string' ? invitation.data.mapUrl : '');
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch { return ''; }
  }, [invitation.data?.mapUrl]);
  const coverImage = typeof invitation.data?.imageUrl === 'string' ? media(invitation.data.imageUrl) : '';
  const gallery = Array.isArray(invitation.data?.gallery) ? Array.from(new Set(invitation.data.gallery.filter((url): url is string => typeof url === 'string' && Boolean(url)).map(media))).slice(0, 8) : [];
  const videoUrl = typeof invitation.data?.videoUrl === 'string' ? media(invitation.data.videoUrl) : '';

  useEffect(() => {
    if (!visualState) return;
    (window as Window & { __corporateInvitationVisual?: CorporateInvitationVisualState }).__corporateInvitationVisual = visualState;
    window.dispatchEvent(new CustomEvent('corporate-invitation-visual', { detail: visualState }));
  }, [visualState]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    let renderer: any;
    let frame = 0;
    let disposed = false;
    let targetX = 0;
    let targetY = 0;
    const cleanups: Array<() => void> = [];
    const loadModule = (specifier: string) => (new Function('specifier', 'return import(specifier)') as (value: string) => Promise<any>)(specifier);

    const onPointerMove = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
      targetY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
    };
    const onPointerLeave = () => { targetX = 0; targetY = 0; };
    root.addEventListener('pointermove', onPointerMove, { passive: true });
    root.addEventListener('pointerleave', onPointerLeave);
    cleanups.push(() => root.removeEventListener('pointermove', onPointerMove), () => root.removeEventListener('pointerleave', onPointerLeave));

    void Promise.all([loadModule('three'), loadModule('three/addons/loaders/FontLoader.js'), loadModule('three/addons/geometries/TextGeometry.js')])
      .then(([THREE, fontModule, geometryModule]) => {
        if (disposed) return;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 100);
        camera.position.set(0, 0, 13.5);
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;
        const resize = () => {
          const rect = root.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          camera.aspect = rect.width / rect.height;
          camera.updateProjectionMatrix();
          renderer.setSize(rect.width, rect.height, false);
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        };
        const observer = new ResizeObserver(resize);
        observer.observe(root);
        cleanups.push(() => observer.disconnect());
        resize();

        const main = new THREE.Group(); scene.add(main);
        scene.add(new THREE.AmbientLight(0x4a1720, 1.45));
        const redLight = new THREE.DirectionalLight(0xff1e27, 3.6); redLight.position.set(5, 6, 8); scene.add(redLight);
        const goldLight = new THREE.DirectionalLight(0xffd27d, 2.6); goldLight.position.set(-5, 6, 5); scene.add(goldLight);
        const glow = new THREE.PointLight(0xff303a, 4.8, 17); glow.position.set(0, -1.3, 3.5); scene.add(glow);

        const titleGroup = new THREE.Group(); main.add(titleGroup);
        const redMetal = new THREE.MeshPhysicalMaterial({ color: 0xd90818, emissive: 0x3a0005, metalness: 0.62, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 });
        const goldMetal = new THREE.MeshPhysicalMaterial({ color: 0xf5c26b, emissive: 0x482607, metalness: 0.82, roughness: 0.2, clearcoat: 0.9 });
        let font: any;
        let eventTitleMesh: any;
        const syncText = (mesh: any, label: string, size: number) => {
          if (!font || !mesh) return;
          const geometry = new geometryModule.TextGeometry(label.toUpperCase().slice(0, 32) || 'CORPORATE', { font, size, height: 0.2, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.01, bevelSegments: 2 });
          geometry.computeBoundingBox();
          const width = geometry.boundingBox.max.x - geometry.boundingBox.min.x;
          geometry.center();
          const previous = mesh.geometry;
          mesh.geometry = geometry;
          mesh.scale.setScalar(width > 4.7 ? 4.7 / width : 1);
          previous.dispose();
        };
        new fontModule.FontLoader().load('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json', (loaded: any) => {
          if (disposed) return;
          font = loaded;
          const addText = (text: string, size: number, y: number, material: any) => {
            const geometry = new geometryModule.TextGeometry(text, { font, size, height: 0.62, curveSegments: 12, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035, bevelSegments: 4 });
            geometry.center();
            const mesh = new THREE.Mesh(geometry, material); mesh.position.set(0, y, 0.15); titleGroup.add(mesh); return mesh;
          };
          addText('VIP', 1.72, 1.04, redMetal);
          addText('ROOM', 1.08, -0.27, redMetal);
          eventTitleMesh = addText(latestTitleRef.current || 'Corporate Invitation', 0.22, -1.24, goldMetal);
          syncTitleRef.current = (nextTitle) => syncText(eventTitleMesh, nextTitle, 0.22);
          syncText(eventTitleMesh, latestTitleRef.current, 0.22);
        }, undefined, () => undefined);

        // Faceted floating diamonds, corporate wire globe, orbit rings, and capacity bars.
        const diamondGeometry = new THREE.OctahedronGeometry(1, 0);
        const diamondMaterial = new THREE.MeshPhysicalMaterial({ color: 0xffe9bd, emissive: 0x3b0710, metalness: 0.55, roughness: 0.12, clearcoat: 1, flatShading: true });
        const diamonds: Array<{ mesh: any; baseY: number; phase: number; speed: number }> = [];
        [[-3.05, 2.7, -1.1], [3.1, 2.1, -0.8], [-3, 0, 0.4], [3.1, -0.45, 0.5]].forEach(([x, y, z], index) => {
          const mesh = new THREE.Mesh(diamondGeometry, diamondMaterial); mesh.position.set(x, y, z); mesh.scale.setScalar(index === 1 ? 0.38 : 0.28); main.add(mesh); diamonds.push({ mesh, baseY: y, phase: index * 1.4, speed: index % 2 ? -1 : 1 });
        });
        const business = new THREE.Group(); business.position.set(0.45, -2.2, 0.65); main.add(business);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.78, 28, 28), new THREE.MeshPhysicalMaterial({ color: 0x15080d, metalness: 0.84, roughness: 0.22, clearcoat: 1 })); business.add(core);
        const wireMaterial = new THREE.MeshBasicMaterial({ color: 0xf5c26b, wireframe: true, transparent: true, opacity: 0.45 });
        const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.98, 2), wireMaterial); business.add(globe);
        const goldRingMaterial = new THREE.MeshStandardMaterial({ color: 0xffcf70, emissive: 0x553300, metalness: 0.9, roughness: 0.15 });
        const redRingMaterial = new THREE.MeshStandardMaterial({ color: 0xff2a38, emissive: 0x660008, metalness: 0.82, roughness: 0.19 });
        const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.02, 12, 72), goldRingMaterial); ring1.rotation.set(1.15, 0.35, 0); business.add(ring1);
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.018, 12, 72), redRingMaterial); ring2.rotation.set(-0.95, -0.45, 0.2); business.add(ring2);
        [[ring1, 1.25], [ring2, -1.5]].forEach(([ring, x]) => { const node = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), ring.material); node.position.set(x, 0, 0); ring.add(node); });
        const barsGroup = new THREE.Group(); barsGroup.position.set(-1.36, -0.52, 0.62); barsGroup.rotation.y = 0.28; business.add(barsGroup);
        const bars: any[] = [];
        [0.58, 0.82, 1.06, 1.32, 1.54].forEach((height, index) => { const geometry = new THREE.BoxGeometry(0.18, height, 0.18); geometry.translate(0, height / 2, 0); const bar = new THREE.Mesh(geometry, index % 2 ? goldRingMaterial : redRingMaterial); bar.position.set(-0.4 + index * 0.23, -0.36, 0); barsGroup.add(bar); bars.push(bar); });
        const particleGeometry = new THREE.BufferGeometry();
        const particlePositions = new Float32Array(126 * 3);
        for (let index = 0; index < particlePositions.length; index += 3) { particlePositions[index] = (Math.random() - 0.5) * 14; particlePositions[index + 1] = (Math.random() - 0.5) * 15; particlePositions[index + 2] = (Math.random() - 0.5) * 7; }
        particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
        const particlesMaterial = new THREE.PointsMaterial({ color: 0xffc875, size: 0.045, transparent: true, opacity: 0.62 });
        const particles = new THREE.Points(particleGeometry, particlesMaterial); scene.add(particles);
        const visual: CorporateInvitationVisualState = { status: 'ATTENDING', count: 1, tier: 'EXECUTIVE', submitted: false };
        const applyVisual = (next: CorporateInvitationVisualState) => {
          Object.assign(visual, next);
          const declined = visual.status === 'DECLINED';
          const activity = declined ? 0.42 : visual.status === 'ATTENDING' ? 1 : 0.7;
          const tierBoost = visual.tier === 'EXECUTIVE' ? 1.55 : visual.tier === 'VIP' ? 1.28 : 1;
          bars.forEach((bar, index) => {
            const height = Math.min(1.8, (0.48 + Math.min(0.9, visual.count / 20) * 0.72 + (visual.tier === 'EXECUTIVE' ? 0.22 : visual.tier === 'VIP' ? 0.12 : 0)) * (0.88 + index * 0.04));
            bar.userData.baseHeight = declined ? 0.52 : height;
            bar.material.emissiveIntensity = activity * tierBoost * (visual.submitted ? 1.6 : 1);
            bar.material.color.set(declined ? 0x72525a : index % 2 ? 0xffcf70 : 0xff263b);
          });
          goldRingMaterial.emissiveIntensity = activity * tierBoost * (visual.submitted ? 1.8 : 1);
          redRingMaterial.emissiveIntensity = activity * (visual.tier === 'STANDARD' ? 1 : 1.5);
          wireMaterial.opacity = declined ? 0.22 : visual.status === 'ATTENDING' ? 0.48 : 0.34;
          particlesMaterial.opacity = visual.submitted ? 0.95 : declined ? 0.24 : 0.64;
          particlesMaterial.color.set(declined ? 0xa08087 : visual.tier === 'STANDARD' ? 0xffc875 : 0xffe0a0);
          diamondMaterial.emissive.set(visual.submitted ? 0x68101c : declined ? 0x19080b : 0x3b0710);
          glow.intensity = (declined ? 1.8 : visual.status === 'ATTENDING' ? 5 : 3.2) * tierBoost * (visual.submitted ? 1.4 : 1);
        };
        const onVisualChange = (event: Event) => applyVisual((event as CustomEvent<CorporateInvitationVisualState>).detail);
        window.addEventListener('corporate-invitation-visual', onVisualChange);
        cleanups.push(() => window.removeEventListener('corporate-invitation-visual', onVisualChange));
        const initialVisual = (window as Window & { __corporateInvitationVisual?: CorporateInvitationVisualState }).__corporateInvitationVisual;
        if (initialVisual) applyVisual(initialVisual);

        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const clock = new THREE.Clock();
        const animate = () => {
          frame = window.requestAnimationFrame(animate);
          const time = clock.getElapsedTime(); const motion = reduceMotion ? 0.12 : 1;
          main.rotation.y += (targetX * 0.24 - main.rotation.y) * 0.045 * motion;
          main.rotation.x += (targetY * 0.16 - main.rotation.x) * 0.045 * motion;
          titleGroup.position.y = Math.sin(time * 1.25) * 0.08 * motion;
          diamonds.forEach((diamond) => { diamond.mesh.rotation.x += 0.005 * motion * diamond.speed; diamond.mesh.rotation.y += 0.008 * motion; diamond.mesh.position.y = diamond.baseY + Math.sin(time * 1.25 + diamond.phase) * 0.12 * motion; });
          globe.rotation.y = time * 0.32 * motion; globe.rotation.x = Math.sin(time * 0.35) * 0.14; core.rotation.y = -time * 0.18 * motion;
          ring1.rotation.z = time * (visual.status === 'ATTENDING' ? 0.68 : 0.32) * motion * (visual.tier === 'EXECUTIVE' ? 1.45 : visual.tier === 'VIP' ? 1.2 : 1);
          ring2.rotation.z = -time * (visual.status === 'DECLINED' ? 0.26 : 0.48) * motion;
          bars.forEach((bar, index) => { bar.scale.y = (bar.userData.baseHeight || 1) * (1 + Math.sin(time * 2.2 + index * 0.65) * (reduceMotion ? 0 : 0.05)); });
          particles.rotation.y = time * 0.025 * motion;
          renderer.render(scene, camera);
        };
        animate();
        const cleanupScene = () => { window.cancelAnimationFrame(frame); observer.disconnect(); scene.traverse((object: any) => { object.geometry?.dispose(); if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((material: any) => material.dispose()); }); renderer?.dispose(); };
        cleanups.push(cleanupScene);
      })
      .catch(() => { root.dataset.sceneFallback = 'true'; });

    return () => { disposed = true; window.cancelAnimationFrame(frame); cleanups.forEach(cleanup => cleanup()); };
  }, [invitation.slug]);

  useEffect(() => { syncTitleRef.current(invitation.title); }, [invitation.title]);

  return (
    <section ref={rootRef} className="corporate-3d-preview" data-viewport={viewport} data-mode={mode} aria-label={mode === 'public' ? 'Corporate 3D invitation' : 'Corporate 3D invitation preview'}>
      <style>{CORPORATE_3D_PREVIEW_CSS}</style>
      {mode === 'public' && <style>{CORPORATE_PUBLIC_CSS}</style>}
      <div className="corporate-3d-glow" aria-hidden="true" />
      <canvas ref={canvasRef} className="corporate-3d-canvas" aria-hidden="true" />
      {mode === 'public' && <header className="corporate-public-header"><a href="#corporate-invitation" aria-label="VIP Room invitation"><span>✦</span><b>VIP ROOM</b></a><span>EXECUTIVE INVITATION · {invitation.template.category}</span></header>}
      <div className="corporate-3d-content">
        <div className="corporate-3d-top"><span>EXECUTIVE PASS</span><span>CORPORATE · VIP ROOM</span></div>
        <div className="corporate-3d-title"><p>YOU’RE INVITED TO</p><h2>{invitation.title || 'Corporate Invitation'}</h2><span aria-hidden="true" /></div>
        <div className="corporate-3d-details">
          <div><small>DATE &amp; TIME</small><strong>{dateLabel}</strong></div>
          <div><small>VENUE / MEETING</small><strong>{invitation.venue || 'Venue to be confirmed'}</strong>{mapUrl && <a href={mapUrl} target="_blank" rel="noopener noreferrer">Open directions ↗</a>}</div>
          {typeof invitation.data?.hostName === 'string' && invitation.data.hostName.trim() && <div><small>HOST / ORGANIZER</small><strong>{invitation.data.hostName}</strong></div>}
          <div><small>DRESS CODE</small><strong>{typeof invitation.data?.dress === 'string' && invitation.data.dress.trim() ? invitation.data.dress : 'Business formal'}</strong></div>
        </div>
        {typeof invitation.data?.message === 'string' && invitation.data.message.trim() && <p className="corporate-3d-note">{invitation.data.message}</p>}
        {agenda.length > 0 && <p className="corporate-3d-agenda"><span>AGENDA / HIGHLIGHTS</span>{agenda.join(' · ')}</p>}
        {(coverImage || gallery.length > 0 || videoUrl) && <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Invitation media">
          {videoUrl && <video controls playsInline preload="metadata" poster={coverImage || undefined} src={videoUrl} className="col-span-2 max-h-72 w-full rounded-lg bg-black object-contain sm:col-span-3" aria-label="Invitation video" />}
          {!videoUrl && coverImage && <img src={coverImage} alt="Invitation cover" className="col-span-2 max-h-72 w-full rounded-lg object-cover sm:col-span-3" loading="lazy" />}
          {gallery.map((src, index) => <img key={`${src}-${index}`} src={src} alt={`Invitation gallery photo ${index + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" loading="lazy" />)}
        </div>}
        <div className="corporate-3d-actions"><span>VIP ROOM · A PRIVATE GATHERING</span>{mode === 'public' ? <a className="corporate-3d-cta" href="#corporate-public-rsvp">CONFIRM ATTENDANCE ↗</a> : <span className="corporate-3d-cta">CONFIRM ATTENDANCE ↗</span>}</div>
        {mode === 'public' && <div className="corporate-public-rsvp" id="corporate-public-rsvp"><div className="corporate-public-rsvp-heading"><span>EXECUTIVE RESPONSE</span><h3>Will you be there?</h3><p>Let the hosts know by filling in the form below.</p></div>{children}</div>}
      </div>
    </section>
  );
}

const CORPORATE_3D_PREVIEW_CSS = `
.corporate-3d-preview{--gold:#f5c26b;--gold2:#ffcf70;position:relative;isolation:isolate;min-height:560px;height:100%;width:100%;overflow:hidden;border-radius:7px;color:#fff8f1;background:radial-gradient(ellipse at 50% 40%,rgba(165,15,35,.32),rgba(40,8,18,.5) 43%,rgba(7,3,6,.98) 85%),linear-gradient(180deg,#0b0509,#14060c 50%,#060204);font-family:Montserrat,Arial,sans-serif;touch-action:pan-y}.corporate-3d-preview[data-viewport=mobile]{min-height:680px}.corporate-3d-preview *{box-sizing:border-box}.corporate-3d-glow{position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse at 50% 100%,rgba(245,194,107,.08),transparent 45%);pointer-events:none}.corporate-3d-canvas{position:absolute;inset:0;z-index:0;width:100%;height:100%;pointer-events:none}.corporate-3d-content{position:relative;z-index:1;display:flex;min-height:inherit;flex-direction:column;justify-content:space-between;gap:20px;padding:22px 21px;background:linear-gradient(180deg,rgba(8,4,7,.38),rgba(8,4,7,.18) 48%,rgba(8,4,7,.68))}.corporate-3d-top,.corporate-3d-actions{display:flex;align-items:center;justify-content:space-between;gap:12px}.corporate-3d-top span:first-child{padding:7px 9px;border:1px solid rgba(245,194,107,.62);background:rgba(245,194,107,.09);color:var(--gold2);font:800 .48rem Orbitron,Montserrat,sans-serif;letter-spacing:.13em}.corporate-3d-top span:last-child,.corporate-3d-actions>span:first-child{color:rgba(255,255,255,.63);font:600 .43rem Orbitron,Montserrat,sans-serif;letter-spacing:.1em}.corporate-3d-title{text-align:center;margin:auto 0 0;padding:30px 0 20px}.corporate-3d-title p{margin:0;color:var(--gold);font:700 .48rem Orbitron,Montserrat,sans-serif;letter-spacing:.19em}.corporate-3d-title h2{margin:10px auto;color:#f2d7d6;font:900 clamp(1.4rem,4.2vw,2.5rem)/1.1 Orbitron,Montserrat,sans-serif;letter-spacing:.025em;text-shadow:0 2px 0 #92202b,0 5px 0 #610d18,0 9px 19px rgba(0,0,0,.72),0 0 26px rgba(255,31,50,.43);overflow-wrap:anywhere}.corporate-3d-title>span{display:block;width:58px;height:1px;margin:14px auto 0;background:linear-gradient(90deg,transparent,var(--gold),transparent)}.corporate-3d-details{display:grid;grid-template-columns:1fr 1fr;gap:8px}.corporate-3d-details>div{min-width:0;padding:10px;border-top:1px solid rgba(245,194,107,.35);background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.015))}.corporate-3d-details>div:nth-child(2){grid-column:1/-1}.corporate-3d-details small{display:block;margin-bottom:5px;color:var(--gold);font:700 .42rem Orbitron,Montserrat,sans-serif;letter-spacing:.12em}.corporate-3d-details strong{display:block;color:#fff;font-size:.62rem;line-height:1.45;overflow-wrap:anywhere}.corporate-3d-details a{display:inline-block;margin-top:4px;color:var(--gold2);font-size:.54rem}.corporate-3d-note{margin:0;padding:9px 10px;border-left:2px solid var(--gold);background:rgba(245,194,107,.06);color:#d8cbcc;font-size:.59rem;line-height:1.5}.corporate-3d-agenda{margin:0;color:#c9bbbd;font-size:.53rem;line-height:1.55}.corporate-3d-agenda span{display:block;margin-bottom:4px;color:var(--gold);font:700 .43rem Orbitron,Montserrat,sans-serif;letter-spacing:.12em}.corporate-3d-cta{display:inline-flex;align-items:center;min-height:34px;padding:0 11px;border:1px solid rgba(255,225,171,.6);background:linear-gradient(135deg,#ffd881,#c88936 48%,#f7c562);color:#241108;font:900 .44rem Orbitron,Montserrat,sans-serif;letter-spacing:.07em;white-space:nowrap}.corporate-3d-preview[data-viewport=mobile] .corporate-3d-content{padding:20px 16px;gap:23px}.corporate-3d-preview[data-viewport=mobile] .corporate-3d-title{padding-top:42px}.corporate-3d-preview[data-viewport=mobile] .corporate-3d-title h2{font-size:1.65rem}.corporate-3d-preview[data-viewport=mobile] .corporate-3d-details{grid-template-columns:1fr}.corporate-3d-preview[data-viewport=mobile] .corporate-3d-details>div:nth-child(2){grid-column:auto}.corporate-3d-preview[data-viewport=mobile] .corporate-3d-top span:last-child{font-size:.38rem}.corporate-3d-preview[data-viewport=mobile] .corporate-3d-actions{align-items:flex-start;flex-direction:column}.corporate-3d-preview[data-scene-fallback=true] .corporate-3d-title:before{content:'VIP ROOM';display:block;margin-bottom:8px;color:#e62336;font:900 1.2rem Orbitron,Montserrat,sans-serif;letter-spacing:.12em;text-shadow:0 3px 0 #650b15,0 0 20px rgba(239,38,57,.6)}
@media(prefers-reduced-motion:reduce){.corporate-3d-preview *{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;

const CORPORATE_PUBLIC_CSS = `
.corporate-3d-preview[data-mode=public]{min-height:100svh;height:auto;overflow:visible;border-radius:0}.corporate-3d-preview[data-mode=public] .corporate-3d-canvas{position:fixed}.corporate-3d-preview[data-mode=public] .corporate-3d-content{min-height:78svh;padding:clamp(30px,6vh,68px) clamp(18px,7vw,100px);gap:24px;background:linear-gradient(180deg,rgba(8,4,7,.3),rgba(8,4,7,.2) 42%,rgba(8,4,7,.76))}.corporate-public-header{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:15px clamp(18px,7vw,100px);border-bottom:1px solid rgba(245,194,107,.25)}.corporate-public-header a{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font:800 .7rem Orbitron,Montserrat,sans-serif;letter-spacing:.14em}.corporate-public-header a span{color:#ffcf70;font-size:1.7rem}.corporate-public-header>span{color:#f5c26b;font:600 .49rem Orbitron,Montserrat,sans-serif;letter-spacing:.13em}.corporate-3d-preview[data-mode=public] .corporate-3d-title h2{font-size:clamp(2rem,6vw,4.5rem)}.corporate-public-rsvp{width:min(100%,680px);margin:12px auto 0;padding:20px;border:1px solid rgba(245,194,107,.32);background:linear-gradient(145deg,rgba(22,8,14,.9),rgba(7,5,7,.94));box-shadow:0 22px 65px rgba(0,0,0,.4);backdrop-filter:blur(10px);scroll-margin-top:24px}.corporate-public-rsvp-heading{text-align:center}.corporate-public-rsvp-heading>span{color:#f5c26b;font:700 .48rem Orbitron,Montserrat,sans-serif;letter-spacing:.16em}.corporate-public-rsvp-heading h3{margin:7px 0;color:#fff;font:800 clamp(1.25rem,3vw,1.8rem) Orbitron,Montserrat,sans-serif}.corporate-public-rsvp-heading p{margin:0;color:#c5b8ba;font-size:.7rem}.corporate-rsvp-form{margin-top:18px!important;padding:16px!important;border:1px solid rgba(245,194,107,.2);border-radius:9px!important;background:rgba(7,5,7,.55)!important;box-shadow:none!important}.corporate-rsvp-form>div>h2{color:#fff!important;font:700 .68rem Orbitron,Montserrat,sans-serif!important;letter-spacing:.08em;text-transform:uppercase}.corporate-rsvp-form>div>p{color:#c2b6b8!important}.corporate-rsvp-form fieldset{border:0;padding:0}.corporate-rsvp-form legend,.corporate-rsvp-form label{color:#f3dba8!important}.corporate-rsvp-form .grid.rounded-2xl{background:rgba(0,0,0,.36)!important;border:1px solid rgba(245,194,107,.2)}.corporate-rsvp-form button[role=radio]{color:#c9bec0!important}.corporate-rsvp-form button[role=radio][aria-checked=true]{color:#241108!important}.corporate-rsvp-form button[role=radio] span[style]{background:linear-gradient(135deg,#ffd881,#c88936 48%,#f7c562)!important}.corporate-rsvp-form input,.corporate-rsvp-form textarea,.corporate-rsvp-form select{background:rgba(5,4,6,.72)!important;border-color:rgba(245,194,107,.24)!important;color:#fff!important;box-shadow:none}.corporate-rsvp-form input:focus,.corporate-rsvp-form textarea:focus,.corporate-rsvp-form select:focus{border-color:#f5c26b!important;box-shadow:0 0 0 3px rgba(245,194,107,.1)!important}.corporate-rsvp-form>button[type=submit]{background:linear-gradient(135deg,#ffd881,#c88936 48%,#f7c562)!important;color:#241108!important}.corporate-rsvp-form [role=alert]{color:#ffb4b6!important;background:rgba(150,17,32,.18)!important}.corporate-rsvp-success{margin:18px 0 0!important;padding:22px!important;border:1px solid rgba(245,194,107,.38);border-radius:9px!important;background:linear-gradient(145deg,#261116,#0b080a)!important;color:#fff!important}.corporate-rsvp-success h2{color:#fff!important}.corporate-rsvp-success p{color:#d1c5c7!important}.corporate-rsvp-extra{display:grid;grid-template-columns:1fr 1fr;gap:12px}.corporate-rsvp-extra label{color:#f3dba8;font-size:.85rem}.corporate-rsvp-extra input,.corporate-rsvp-extra select{display:block;width:100%;min-height:42px;margin-top:7px;padding:9px 10px;border:1px solid rgba(245,194,107,.24);border-radius:7px;background:rgba(5,4,6,.72);color:white}.corporate-rsvp-extra input:focus,.corporate-rsvp-extra select:focus{outline:2px solid rgba(245,194,107,.4)}
@media(max-width:600px){.corporate-public-header{align-items:flex-start;flex-direction:column}.corporate-public-header>span{font-size:.43rem}.corporate-3d-preview[data-mode=public] .corporate-3d-content{padding:28px 17px}.corporate-public-rsvp{padding:14px}.corporate-rsvp-extra{grid-template-columns:1fr}}
`;
