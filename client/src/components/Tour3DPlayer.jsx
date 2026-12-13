import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  X, Plus, Minus, Box, Compass, Ruler, Phone, Send,
  ChevronUp, ChevronDown, Sparkles, ArrowRight, RotateCcw
} from 'lucide-react';

export const Tour3DPlayer = ({ listingId, listingTitle = '', ownerPhone = '', ownerTelegram = '', onClose }) => {
  const mountRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const sceneRef = useRef(null);
  const panoGroupRef = useRef(null);
  const maketGroupRef = useRef(null);
  const sphereMeshRef = useRef(null);
  const rulerPointsRef = useRef([]);
  const rulerLineRef = useRef(null);
  const texLoaderRef = useRef(null);

  // Camera spherical state (in refs for 60fps smooth animation)
  const lonRef = useRef(0);
  const latRef = useRef(0);
  const fovRef = useRef(70);
  const targetFovRef = useRef(70);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, lon: 0, lat: 0 });
  const pinchStartDistRef = useRef(null);
  const viewModeRef = useRef('inside'); // 'inside' | 'maket'
  const maketYawRef = useRef(0.6);
  const maketPitchRef = useRef(0.65);
  const maketDistRef = useRef(18);
  const rulerModeRef = useRef(false);

  // React UI state
  const [tour, setTour] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeRoomIdx, setActiveRoomIdx] = useState(0);
  const [viewMode, setViewMode] = useState('inside'); // 'inside' | 'maket'
  const [quality, setQuality] = useState('4k'); // '4k' | '1080p'
  const [rulerMode, setRulerMode] = useState(false);
  const [measuredMeters, setMeasuredMeters] = useState(null);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [texLoading, setTexLoading] = useState(false);
  const [resolvedPhone, setResolvedPhone] = useState(ownerPhone);
  const [resolvedTg, setResolvedTg] = useState(ownerTelegram);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    rulerModeRef.current = rulerMode;
    if (!rulerMode && rulerLineRef.current) {
      rulerPointsRef.current = [];
      setMeasuredMeters(null);
      rulerLineRef.current.visible = false;
    }
  }, [rulerMode]);

  // 3D Tur ma'lumotlarini yuklash
  useEffect(() => {
    if (!listingId) return;
    setLoading(true);
    setError('');
    fetch(`/api/tours3d/${listingId}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || '3D maket topilmadi');
        return data;
      })
      .then((data) => {
        setTour(data);
        if (data.listing?.owner_phone && !resolvedPhone) setResolvedPhone(data.listing.owner_phone);
        if (data.listing?.owner_telegram && !resolvedTg) setResolvedTg(data.listing.owner_telegram);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [listingId]);

  const rooms = tour?.rooms || [];
  const activeRoom = rooms[activeRoomIdx] || null;

  // Xonaning 4K / 1080p teksturasini yuklash
  const loadRoomTexture = useCallback((room, q) => {
    if (!room || !sphereMeshRef.current || !rendererRef.current || !texLoaderRef.current) return;
    const url = q === '4k' ? room.panorama_4k_url : room.panorama_1080p_url;
    if (!url) return;
    setTexLoading(true);
    texLoaderRef.current.load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = rendererRef.current.capabilities.getMaxAnisotropy();
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        if (sphereMeshRef.current.material.map) {
          sphereMeshRef.current.material.map.dispose();
        }
        sphereMeshRef.current.material.map = texture;
        sphereMeshRef.current.material.needsUpdate = true;
        lonRef.current = room.initial_yaw || 0;
        latRef.current = room.initial_pitch || 0;
        setTexLoading(false);
      },
      undefined,
      () => setTexLoading(false)
    );
  }, []);

  // Three.js sahnasini ishga tushirish
  useEffect(() => {
    if (!mountRef.current || !tour || !rooms.length) return;
    const container = mountRef.current;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d16');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      70,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      1100
    );
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    texLoaderRef.current = loader;

    // 1. Inside 360° Panorama Sphere
    const panoGroup = new THREE.Group();
    const sphereGeo = new THREE.SphereGeometry(500, 64, 48);
    sphereGeo.scale(-1, 1, 1);
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    sphereMeshRef.current = sphereMesh;
    panoGroup.add(sphereMesh);

    // Virtual Ruler Line (O'lcham o'lchagich)
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 3 });
    const rulerLine = new THREE.Line(lineGeo, lineMat);
    rulerLine.visible = false;
    rulerLineRef.current = rulerLine;
    panoGroup.add(rulerLine);

    scene.add(panoGroup);
    panoGroupRef.current = panoGroup;

    // 2. Overhead 3D Maket / Dollhouse Group
    const maketGroup = new THREE.Group();
    maketGroup.visible = false;

    const grid = new THREE.GridHelper(32, 32, 0x334155, 0x1e293b);
    grid.position.y = -0.05;
    maketGroup.add(grid);

    const ambLight = new THREE.AmbientLight(0xffffff, 0.75);
    maketGroup.add(ambLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(12, 20, 10);
    maketGroup.add(dirLight);

    const roomBlocks = [];
    rooms.forEach((r, idx) => {
      const p = r.maket_position || { x: idx * 5 - 5, y: 0, z: 0, w: 4.5, h: 2.8, d: 4.5 };
      const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
      const mat = new THREE.MeshStandardMaterial({
        color: r.color || '#3b82f6',
        transparent: true,
        opacity: idx === activeRoomIdx ? 0.92 : 0.65,
        roughness: 0.35,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.x, p.h / 2, p.z);
      mesh.userData = { roomIdx: idx };
      maketGroup.add(mesh);
      roomBlocks.push(mesh);

      // Xona kontur chiziqlari
      const edges = new THREE.EdgesGeometry(geo);
      const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xffffff }));
      line.position.copy(mesh.position);
      maketGroup.add(line);
    });

    scene.add(maketGroup);
    maketGroupRef.current = maketGroup;

    // Dastlabki xonani yuklash
    loadRoomTexture(rooms[activeRoomIdx], quality);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e) => {
      isDraggingRef.current = true;
      const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
      const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
      dragStartRef.current = { x: clientX, y: clientY, lon: lonRef.current, lat: latRef.current, moved: false };

      if (e.touches && e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDistRef.current = Math.hypot(dx, dy);
      }
    };

    const onPointerMove = (e) => {
      if (e.touches && e.touches.length === 2 && pinchStartDistRef.current) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const delta = (pinchStartDistRef.current - dist) * 0.15;
        targetFovRef.current = Math.max(25, Math.min(85, targetFovRef.current + delta));
        pinchStartDistRef.current = dist;
        setZoomPercent(Math.round((70 / targetFovRef.current) * 100));
        return;
      }
      if (!isDraggingRef.current) return;
      const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
      const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
      const dx = clientX - dragStartRef.current.x;
      const dy = clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragStartRef.current.moved = true;

      if (viewModeRef.current === 'inside') {
        lonRef.current = dragStartRef.current.lon - dx * 0.14;
        latRef.current = Math.max(-85, Math.min(85, dragStartRef.current.lat + dy * 0.14));
      } else {
        maketYawRef.current -= dx * 0.006;
        maketPitchRef.current = Math.max(0.25, Math.min(1.4, maketPitchRef.current + dy * 0.005));
        dragStartRef.current.x = clientX;
        dragStartRef.current.y = clientY;
      }
    };

    const onPointerUp = (e) => {
      const moved = dragStartRef.current.moved;
      isDraggingRef.current = false;
      pinchStartDistRef.current = null;
      if (moved) return;

      const rect = renderer.domElement.getBoundingClientRect();
      const clientX = e.clientX ?? e.changedTouches?.[0]?.clientX ?? 0;
      const clientY = e.clientY ?? e.changedTouches?.[0]?.clientY ?? 0;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (viewModeRef.current === 'maket') {
        const hits = raycaster.intersectObjects(roomBlocks);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.roomIdx;
          setActiveRoomIdx(idx);
          setViewMode('inside');
        }
      } else if (rulerModeRef.current && sphereMeshRef.current) {
        const hits = raycaster.intersectObject(sphereMeshRef.current);
        if (hits.length > 0) {
          const pt = hits[0].point.clone().normalize().multiplyScalar(120);
          rulerPointsRef.current.push(pt);
          if (rulerPointsRef.current.length > 2) {
            rulerPointsRef.current = [pt];
          }
          if (rulerPointsRef.current.length === 2) {
            const [p1, p2] = rulerPointsRef.current;
            const posAttr = new THREE.Float32BufferAttribute([p1.x, p1.y, p1.z, p2.x, p2.y, p2.z], 3);
            rulerLineRef.current.geometry.setAttribute('position', posAttr);
            rulerLineRef.current.visible = true;
            // Taxminiy masofa (4m standart xona radiusi asosida)
            const angle = p1.clone().normalize().angleTo(p2.clone().normalize());
            const estMeters = (angle * 4.2).toFixed(2);
            setMeasuredMeters(estMeters);
          }
        }
      }
    };

    const onWheel = (e) => {
      e.preventDefault();
      if (viewModeRef.current === 'inside') {
        targetFovRef.current = Math.max(25, Math.min(85, targetFovRef.current + e.deltaY * 0.04));
        setZoomPercent(Math.round((70 / targetFovRef.current) * 100));
      } else {
        maketDistRef.current = Math.max(9, Math.min(35, maketDistRef.current + e.deltaY * 0.015));
      }
    };

    const onKeyDown = (e) => {
      if (viewModeRef.current !== 'inside') return;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        targetFovRef.current = Math.max(25, targetFovRef.current - 6);
        setZoomPercent(Math.round((70 / targetFovRef.current) * 100));
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        targetFovRef.current = Math.min(85, targetFovRef.current + 6);
        setZoomPercent(Math.round((70 / targetFovRef.current) * 100));
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        lonRef.current -= 8;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        lonRef.current += 8;
      }
    };

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('touchstart', onPointerDown, { passive: true });
    dom.addEventListener('touchmove', onPointerMove, { passive: true });
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    let animId;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (viewModeRef.current === 'inside') {
        panoGroup.visible = true;
        maketGroup.visible = false;
        fovRef.current += (targetFovRef.current - fovRef.current) * 0.14;
        camera.fov = fovRef.current;
        camera.updateProjectionMatrix();

        const phi = THREE.MathUtils.degToRad(90 - latRef.current);
        const theta = THREE.MathUtils.degToRad(lonRef.current);
        const target = new THREE.Vector3(
          500 * Math.sin(phi) * Math.cos(theta),
          500 * Math.cos(phi),
          500 * Math.sin(phi) * Math.sin(theta)
        );
        camera.position.set(0, 0, 0);
        camera.lookAt(target);
      } else {
        panoGroup.visible = false;
        maketGroup.visible = true;
        camera.fov = 52;
        camera.updateProjectionMatrix();
        const r = maketDistRef.current;
        camera.position.set(
          r * Math.cos(maketPitchRef.current) * Math.sin(maketYawRef.current),
          r * Math.sin(maketPitchRef.current),
          r * Math.cos(maketPitchRef.current) * Math.cos(maketYawRef.current)
        );
        camera.lookAt(0, 1, -1.5);
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('touchstart', onPointerDown);
      dom.removeEventListener('touchmove', onPointerMove);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (container.contains(dom)) container.removeChild(dom);
    };
  }, [tour]);

  // Xona yoki sifat o'zgarganda yangi teksturani yuklash
  useEffect(() => {
    if (activeRoom) {
      loadRoomTexture(activeRoom, quality);
    }
  }, [activeRoomIdx, quality, activeRoom, loadRoomTexture]);

  const handleZoom = (delta) => {
    targetFovRef.current = Math.max(25, Math.min(85, targetFovRef.current + delta));
    setZoomPercent(Math.round((70 / targetFovRef.current) * 100));
  };

  const jumpToRoomById = (roomId) => {
    const idx = rooms.findIndex((r) => r.id === roomId);
    if (idx !== -1) {
      setActiveRoomIdx(idx);
      setViewMode('inside');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950 text-white flex flex-col">
      {/* Top HUD */}
      <div className="h-16 px-4 sm:px-6 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="px-2.5 py-1 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0">
            <Sparkles className="w-3 h-3" /> 4K 3D
          </div>
          <div className="min-w-0">
            <p className="text-sm font-black truncate">{listingTitle || tour?.listing?.title || '3D Virtual Tur'}</p>
            <p className="text-[11px] text-slate-400 font-semibold truncate">
              {viewMode === 'maket' ? '3D Maket / Xonalar sxemasi' : activeRoom?.name || 'Xona'}
              {texLoading ? ' • 4K tekstura yuklanmoqda...' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Sifat nazorati */}
          <button
            onClick={() => setQuality((q) => (q === '4k' ? '1080p' : '4k'))}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-extrabold cursor-pointer"
          >
            {quality === '4k' ? '4K Ultra' : '1080p Auto'}
          </button>

          {/* O'lcham o'lchagich */}
          {viewMode === 'inside' && (
            <button
              onClick={() => setRulerMode((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border cursor-pointer ${
                rulerMode ? 'bg-sky-500 border-sky-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-200'
              }`}
              title="Masofani o‘lchash"
            >
              <Ruler className="w-4 h-4" />
              <span className="hidden sm:inline">O‘lchagich</span>
            </button>
          )}

          {/* 3D Maket / Xona ichida */}
          <button
            onClick={() => setViewMode((m) => (m === 'inside' ? 'maket' : 'inside'))}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border cursor-pointer ${
              viewMode === 'maket'
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : 'bg-blue-600 border-blue-500 text-white'
            }`}
          >
            {viewMode === 'inside' ? <Box className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
            <span>{viewMode === 'inside' ? '3D Maket' : 'Xona ichida'}</span>
          </button>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main WebGL Viewport */}
      <div className="flex-1 relative overflow-hidden">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm font-bold text-slate-300">
            4K 3D Virtual Tur yuklanmoqda...
          </div>
        ) : error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <p className="text-base font-extrabold text-rose-400">{error}</p>
            <button onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold cursor-pointer">
              Yopish
            </button>
          </div>
        ) : (
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        )}

        {/* Ruler result banner */}
        {rulerMode && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-2xl bg-sky-600/95 backdrop-blur-xs text-xs font-extrabold shadow-lg">
            {measuredMeters
              ? `Taxminiy masofa: ~${measuredMeters} metr`
              : '3D sahnada 2 ta nuqtani bosing — masofa o‘lchanadi'}
          </div>
        )}

        {/* Dollhouse xona tugmalari */}
        {viewMode === 'maket' && rooms.length > 0 && (
          <div className="absolute top-4 left-4 z-20 bg-slate-900/90 backdrop-blur-md border border-slate-700 rounded-2xl p-3 space-y-1.5 max-w-[200px]">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
              Xonaga sakrash
            </p>
            {rooms.map((r, i) => (
              <button
                key={r.id}
                onClick={() => { setActiveRoomIdx(i); setViewMode('inside'); }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                  i === activeRoomIdx ? 'bg-blue-600 text-white' : 'hover:bg-slate-800 text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: r.color || '#3b82f6' }} />
                  {r.name}
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
              </button>
            ))}
          </div>
        )}

        {/* Walk Navigation (Oldinga/Orqaga + Waypoints) */}
        {viewMode === 'inside' && activeRoom?.waypoints?.length > 0 && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 flex flex-wrap justify-center gap-2 px-3">
            {activeRoom.waypoints.map((wp, idx) => (
              <button
                key={idx}
                onClick={() => jumpToRoomById(wp.target_room_id)}
                className="px-4 py-2 rounded-full bg-white/95 hover:bg-blue-600 text-slate-900 hover:text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xl transition cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
                {wp.label} ga o‘tish
              </button>
            ))}
          </div>
        )}

        {/* Zoom Controls (+ / -) & Reset */}
        {viewMode === 'inside' && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2 bg-slate-900/85 backdrop-blur-md p-2 rounded-2xl border border-slate-700">
            <button
              onClick={() => handleZoom(-10)}
              className="p-2 rounded-xl hover:bg-slate-700 cursor-pointer"
              title="Yaqinlashtirish (4K Zoom In)"
            >
              <Plus className="w-4 h-4" />
            </button>
            <span className="text-[10px] font-black text-center text-cyan-400">{zoomPercent}%</span>
            <button
              onClick={() => handleZoom(10)}
              className="p-2 rounded-xl hover:bg-slate-700 cursor-pointer"
              title="Uzoqlashtirish (Zoom Out)"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              onClick={() => { targetFovRef.current = 70; setZoomPercent(100); lonRef.current = 0; latRef.current = 0; }}
              className="p-2 rounded-xl hover:bg-slate-700 cursor-pointer border-t border-slate-700 mt-1"
              title="Kamerani tiklash"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Bar: Rooms carousel + Quick Contact */}
      <div className="px-4 py-3 bg-slate-950/95 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 sm:pb-0">
          {rooms.map((r, idx) => (
            <button
              key={r.id}
              onClick={() => { setActiveRoomIdx(idx); setViewMode('inside'); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap border transition cursor-pointer ${
                idx === activeRoomIdx && viewMode === 'inside'
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {r.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {resolvedPhone && (
            <a
              href={`tel:${resolvedPhone}`}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5" /> Qo‘ng‘iroq
            </a>
          )}
          {resolvedTg && (
            <a
              href={`https://t.me/${resolvedTg}`}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-extrabold flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> Telegram
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
