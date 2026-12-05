/**
 * rendererThree.js
 * Three.js + BodyParts3D (organui/skeleton-3d, CC BY-SA 2.1 JP) Gerçek İnsan İskeleti Motoru.
 * 242 anatomik kemiği ve intervertebral diski bireysel olarak pivotlayıp
 * Schroth (ISST) ve Side-Shift (RNOH) biyomekaniğine göre gerçek zamanlı deforme eder.
 * Anatomik PBR Kemik Modu ve Röntgen (X-Ray Radyografi Shader) Modu sunar.
 */

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

const { deg2rad } = window.ScoliosisBiomech;

// S1'den C7'ye 18 hareketli segmentin BodyParts3D mesh adları (biomechanics.js indeks 0..17 ile 1:1 eşleşir)
const SPINE_MESH_NAMES = [
  'seventh-cervical-vertebra-c7',
  'first-thoracic-vertebra-t1',
  'second-thoracic-vertebra-t2',
  'third-thoracic-vertebra-t3',
  'fourth-thoracic-vertebra-t4',
  'fifth-thoracic-vertebra-t5',
  'sixth-thoracic-vertebra-t6',
  'seventh-thoracic-vertebra-t7',
  'eighth-thoracic-vertebra-t8',
  'ninth-thoracic-vertebra-t9',
  'tenth-thoracic-vertebra-t10',
  'eleventh-thoracic-vertebra-t11',
  'twelfth-thoracic-vertebra-t12',
  'first-lumbar-vertebra-l1',
  'second-lumbar-vertebra-l2',
  'third-lumbar-vertebra-l3',
  'fourth-lumbar-vertebra-l4',
  'fifth-lumbar-vertebra-l5'
];

const DISC_BELOW_NAMES = [
  'intervertebral-disc-c7-t1',
  'intervertebral-disc-t1-t2',
  'intervertebral-disc-t2-t3',
  'intervertebral-disc-t3-t4',
  'intervertebral-disc-t4-t5',
  'intervertebral-disc-t5-t6',
  'intervertebral-disc-t6-t7',
  'intervertebral-disc-t7-t8',
  'intervertebral-disc-t8-t9',
  'intervertebral-disc-t9-t10',
  'intervertebral-disc-t10-t11',
  'intervertebral-disc-t11-t12',
  'intervertebral-disc-t12-l1',
  'intervertebral-disc-l1-l2',
  'intervertebral-disc-l2-l3',
  'intervertebral-disc-l3-l4',
  'intervertebral-disc-l4-l5',
  'intervertebral-disc-l5-s1'
];

const UPPER_CERVICAL_NAMES = [
  'atlas-c1',
  'axis-c2',
  'third-cervical-vertebra-c3',
  'fourth-cervical-vertebra-c4',
  'fifth-cervical-vertebra-c5',
  'sixth-cervical-vertebra-c6'
];

const UPPER_CERVICAL_DISC_NAMES = [
  'intervertebral-disc-c2-c3',
  'intervertebral-disc-c3-c4',
  'intervertebral-disc-c4-c5',
  'intervertebral-disc-c5-c6',
  'intervertebral-disc-c6-c7'
];

const RIB_ORDINALS = [
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth',
  'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'
];

const CARTILAGE_ORDINALS = [
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'
];

const SKULL_NAMES = new Set([
  'frontal-bone', 'right-parietal-bone', 'left-parietal-bone', 'occipital-bone',
  'right-temporal-bone', 'left-temporal-bone', 'sphenoid-bone', 'ethmoid-bone',
  'right-nasal-bone', 'right-lacrimal-bone', 'right-zygomatic-bone', 'right-maxilla',
  'right-palatine-bone', 'right-inferior-nasal-concha', 'left-nasal-bone',
  'left-lacrimal-bone', 'left-zygomatic-bone', 'left-maxilla', 'left-palatine-bone',
  'left-inferior-nasal-concha', 'vomer', 'mandible', 'hyoid-bone'
]);

const STERNUM_NAMES = ['manubrium-of-sternum', 'body-of-sternum', 'xiphoid-process'];
const PELVIS_NAMES = ['sacrum', 'right-hip-bone', 'left-hip-bone'];

const ARM_KEYWORDS = [
  'humerus', 'radius', 'ulna', 'scaphoid', 'lunate', 'triquetral', 'pisiform',
  'trapezium', 'trapezoid', 'capitate', 'hamate', 'metacarpal', 'finger', 'thumb'
];
const LEG_KEYWORDS = ['femur', 'patella', 'tibia', 'fibula', 'talus', 'calcaneus', 'navicular', 'cuboid', 'cuneiform', 'metatarsal', 'toe', 'sesamoid'];

export class SpineRendererThree {
  constructor(webglCanvas, overlayCanvas, onReady, onProgress) {
    this.canvas = webglCanvas;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d');
    this.onReady = onReady;
    this.onProgress = onProgress;

    this.viewMode = 'anatomical'; // 'anatomical' | 'xray'
    this.fullBodyMode = false;
    this.showLimbs = false;
    this.overlays = {
      cobbLines: true,
      bodyBlocks: false,
      schrothLabels: true
    };

    this.loaded = false;
    this.currentState = null;
    this.neutralState = null;

    // Three.js Sahne & Kamera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.05, 30);
    // PA (Posterior-Anterior) başlangıç kamerası: -Z yönünden +Z'ye bakar
    this.camera.position.set(0, 0.80, -2.05);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0.82, -0.06);
    this.controls.minDistance = 0.75;
    this.controls.maxDistance = 5.5;
    this.controls.maxPolarAngle = Math.PI * 0.92;
    this.controls.minPolarAngle = Math.PI * 0.08;

    this._setupLights();
    this._createMaterials();

    // Rig grupları
    this.rigRoot = new THREE.Group();
    this.scene.add(this.rigRoot);

    this.vertebraPivots = [];
    this.discPivots = [];
    this.upperCervicalPivots = [];
    this.upperDiscPivots = [];
    this.skullPivot = null;
    this.ribPivots = []; // { side: -1|1, thoracicIdx: 1..12, group, restCenter }
    this.cartilagePivots = [];
    this.sternumPivot = null;
    this.pelvisPivot = null;
    this.shoulderPivots = { left: null, right: null };
    this.limbMeshes = [];
    this.headMeshes = [];

    // Kamera yumuşak geçiş hedefi
    this.camAnim = null;

    this._loadModel();
    this._startLoop();
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xf4f7fb, 0x1e293b, 0.95);
    this.scene.add(hemi);

    // Ön ve arka klinik stüdyo ışıkları (PA & AP her açıdan kemik detayını ortaya çıkarır)
    const keyBack = new THREE.DirectionalLight(0xfff7eb, 1.65);
    keyBack.position.set(-1.5, 2.2, -2.5);
    this.scene.add(keyBack);

    const keyFront = new THREE.DirectionalLight(0xfff3e0, 1.35);
    keyFront.position.set(1.6, 1.8, 2.5);
    this.scene.add(keyFront);

    const rimLeft = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLeft.position.set(2.8, 0.8, -0.4);
    this.scene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight(0xfda4af, 0.42);
    rimRight.position.set(-2.6, 0.6, 0.2);
    this.scene.add(rimRight);
  }

  _createMaterials() {
    // Gerçekçi kemik PBR materyali
    this.matBone = new THREE.MeshStandardMaterial({
      color: 0xe6dac3,
      roughness: 0.56,
      metalness: 0.04
    });

    // Apikal vertebra vurgu kemik materyali (hafif sıcak fildişi tonu)
    this.matBoneApex = new THREE.MeshStandardMaterial({
      color: 0xf2cfb0,
      roughness: 0.5,
      metalness: 0.05,
      emissive: 0x3b1824,
      emissiveIntensity: 0.35
    });

    // Son vertebra (UEV/LEV) materyali
    this.matBoneEnd = new THREE.MeshStandardMaterial({
      color: 0xe6dec2,
      roughness: 0.52,
      metalness: 0.04,
      emissive: 0x1e293b,
      emissiveIntensity: 0.18
    });

    // İntervertebral disk ve kostal kıkırdak materyali
    this.matCartilage = new THREE.MeshStandardMaterial({
      color: 0x8fb5ce,
      roughness: 0.42,
      metalness: 0.06,
      transparent: true,
      opacity: 0.92
    });

    // Röntgen (X-Ray Radyografi) Shader Materyali:
    // Korteks kenarlarında parlak beyaz radyoopak hat, iç hacimde yarı saydam atenüasyon
    this.matXrayBone = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xdbeafe) },
        uOpacity: { value: 0.52 },
        uEdgePower: { value: 1.55 }
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uEdgePower;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
          float cortical = pow(1.0 - ndotv, uEdgePower);
          float alpha = (0.09 + cortical * 0.62) * uOpacity;
          vec3 col = mix(uColor * 0.72, vec3(1.0), cortical * 0.75);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    this.matXrayApex = this.matXrayBone.clone();
    this.matXrayApex.uniforms = {
      uColor: { value: new THREE.Color(0xfef08a) },
      uOpacity: { value: 0.66 },
      uEdgePower: { value: 1.4 }
    };

    this.matXrayCartilage = this.matXrayBone.clone();
    this.matXrayCartilage.uniforms = {
      uColor: { value: new THREE.Color(0x94a3b8) },
      uOpacity: { value: 0.14 },
      uEdgePower: { value: 2.0 }
    };
  }

  _loadModel() {
    const loader = new GLTFLoader();
    loader.load(
      './assets/models/skeleton.glb',
      (gltf) => {
        this._buildAnatomicalRig(gltf.scene);
        this.loaded = true;
        if (this.onReady) this.onReady();
        if (this.currentState) this.updateState(this.currentState);
      },
      (xhr) => {
        if (xhr.total && this.onProgress) {
          const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
          this.onProgress(pct);
        }
      },
      (err) => {
        console.error('skeleton.glb yüklenemedi:', err);
      }
    );
  }

  _getMeshCenter(mesh) {
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    const c = new THREE.Vector3();
    box.getCenter(c);
    return c;
  }

  _createPivotForMeshes(meshes, pivotPoint, materialType = 'bone') {
    const group = new THREE.Group();
    group.position.copy(pivotPoint);
    group.userData.restPivot = pivotPoint.clone();

    for (const m of meshes) {
      if (!m) continue;
      m.userData.materialType = materialType;
      m.position.set(-pivotPoint.x, -pivotPoint.y, -pivotPoint.z);
      group.add(m);
    }
    this.rigRoot.add(group);
    return group;
  }

  _buildAnatomicalRig(gltfScene) {
    const meshByName = new Map();
    gltfScene.traverse((obj) => {
      if (obj.isMesh && obj.name) {
        meshByName.set(obj.name, obj);
      }
    });

    // 1. Önce C7..L5 ve S1 disk merkezlerini al (omurga gövde pivotları için altın referans)
    const discCenters = DISC_BELOW_NAMES.map((name) => {
      const m = meshByName.get(name);
      return m ? this._getMeshCenter(m) : null;
    });

    const upperDiscCenters = UPPER_CERVICAL_DISC_NAMES.map((name) => {
      const m = meshByName.get(name);
      return m ? this._getMeshCenter(m) : null;
    });

    // 2. C7..L5 (indeks 0..17) vertebra pivotlarını oluştur
    for (let i = 0; i < SPINE_MESH_NAMES.length; i++) {
      const vMesh = meshByName.get(SPINE_MESH_NAMES[i]);
      const dBelow = discCenters[i];
      const dAbove = i === 0 ? upperDiscCenters[4] : discCenters[i - 1];

      let pivot;
      if (dAbove && dBelow) {
        pivot = dAbove.clone().add(dBelow).multiplyScalar(0.5);
      } else if (vMesh) {
        pivot = this._getMeshCenter(vMesh);
      } else {
        pivot = new THREE.Vector3(0, 1, -0.1);
      }

      const grp = this._createPivotForMeshes([vMesh], pivot, 'bone');
      grp.userData.segIndex = i;
      this.vertebraPivots.push(grp);

      // Altındaki intervertebral disk
      const discMesh = meshByName.get(DISC_BELOW_NAMES[i]);
      const discPivot = dBelow ? dBelow.clone() : pivot.clone();
      const dGrp = this._createPivotForMeshes([discMesh], discPivot, 'cartilage');
      this.discPivots.push(dGrp);
    }

    // 3. Üst Servikal (C1..C6) ve Kafatası
    for (let i = 0; i < UPPER_CERVICAL_NAMES.length; i++) {
      const m = meshByName.get(UPPER_CERVICAL_NAMES[i]);
      let pivot;
      if (i >= 2 && upperDiscCenters[i - 2] && upperDiscCenters[i - 1]) {
        pivot = upperDiscCenters[i - 2].clone().add(upperDiscCenters[i - 1]).multiplyScalar(0.5);
      } else {
        pivot = m ? this._getMeshCenter(m) : new THREE.Vector3(0, 1.6, -0.05);
      }
      const grp = this._createPivotForMeshes([m], pivot, 'bone');
      this.upperCervicalPivots.push(grp);
    }

    for (let i = 0; i < UPPER_CERVICAL_DISC_NAMES.length; i++) {
      const dm = meshByName.get(UPPER_CERVICAL_DISC_NAMES[i]);
      const dp = upperDiscCenters[i] || new THREE.Vector3(0, 1.55, -0.05);
      this.upperDiscPivots.push(this._createPivotForMeshes([dm], dp, 'cartilage'));
    }

    const skullMeshes = [];
    for (const name of SKULL_NAMES) {
      const m = meshByName.get(name);
      if (m) {
        skullMeshes.push(m);
        this.headMeshes.push(m);
      }
    }
    const c1Pivot = this.upperCervicalPivots[0].userData.restPivot.clone();
    this.skullPivot = this._createPivotForMeshes(skullMeshes, c1Pivot, 'bone');

    // 4. Pelvis (Sakrum + Sağ/Sol Kalça Kemiği) — S1 disk merkezi etrafında döner
    const s1Center = discCenters[17] ? discCenters[17].clone() : new THREE.Vector3(0, 0.25, -0.07);
    const pelvisMeshes = PELVIS_NAMES.map((n) => meshByName.get(n)).filter(Boolean);
    this.pelvisPivot = this._createPivotForMeshes(pelvisMeshes, s1Center, 'bone');

    // 5. Kaburgalar (T1..T12 -> segIndex 1..12)
    for (let r = 0; r < 12; r++) {
      const tIdx = r + 1; // T1..T12
      const vertPivot = this.vertebraPivots[tIdx].userData.restPivot.clone();
      const ord = RIB_ORDINALS[r];

      for (const sideName of ['right', 'left']) {
        const ribMesh = meshByName.get(`${sideName}-${ord}-rib`);
        if (!ribMesh) continue;
        const rGrp = this._createPivotForMeshes([ribMesh], vertPivot, 'bone');
        this.ribPivots.push({
          side: sideName === 'right' ? -1 : 1,
          thoracicIdx: tIdx,
          ribNum: r + 1,
          group: rGrp
        });
      }
    }

    // 6. Sternum
    const sternMeshes = STERNUM_NAMES.map((n) => meshByName.get(n)).filter(Boolean);
    const sternBody = meshByName.get('body-of-sternum');
    const sternCenter = sternBody ? this._getMeshCenter(sternBody) : new THREE.Vector3(0, 1.08, 0.15);
    this.sternumPivot = this._createPivotForMeshes(sternMeshes, sternCenter, 'bone');

    // 7. Kostal Kıkırdaklar (1..7 + alt kıkırdak kemeri)
    for (let c = 0; c < CARTILAGE_ORDINALS.length; c++) {
      const ord = CARTILAGE_ORDINALS[c];
      for (const sideName of ['right', 'left']) {
        const cm = meshByName.get(`${sideName}-${ord}-costal-cartilage`);
        if (!cm) continue;
        const cc = this._getMeshCenter(cm);
        const cGrp = this._createPivotForMeshes([cm], cc, 'cartilage');
        this.cartilagePivots.push({
          thoracicIdx: c + 1,
          group: cGrp
        });
      }
    }
    for (const sideName of ['right', 'left']) {
      const lm = meshByName.get(`${sideName}-lower-costal-cartilages`);
      if (!lm) continue;
      const lc = this._getMeshCenter(lm);
      const lGrp = this._createPivotForMeshes([lm], lc, 'cartilage');
      this.cartilagePivots.push({ thoracicIdx: 8, group: lGrp });
    }

    // 8. Omuz Kemeri (Klavikula + Skapula)
    for (const sideName of ['right', 'left']) {
      const clav = meshByName.get(`${sideName}-clavicle`);
      const scap = meshByName.get(`${sideName}-scapula`);
      const t2Pivot = this.vertebraPivots[2].userData.restPivot.clone();
      const sGrp = this._createPivotForMeshes([clav, scap], t2Pivot, 'bone');
      this.shoulderPivots[sideName] = sGrp;
    }

    // 9. Ekstremiteler (Kollar ve Bacaklar — Opsiyonel görünüm)
    meshByName.forEach((mesh, name) => {
      const isArm = ARM_KEYWORDS.some((kw) => name.includes(kw));
      const isRightArm = isArm && name.startsWith('right-');
      const isLeftArm = isArm && name.startsWith('left-');
      const isLeg = LEG_KEYWORDS.some((kw) => name.includes(kw));

      if (isRightArm || isLeftArm) {
        mesh.userData.materialType = 'bone';
        mesh.userData.limbGroup = isRightArm ? 'rightArm' : 'leftArm';
        const anchor = isRightArm
          ? this.shoulderPivots.right.userData.restPivot
          : this.shoulderPivots.left.userData.restPivot;
        mesh.userData.restAnchor = anchor.clone();
        this.rigRoot.add(mesh);
        this.limbMeshes.push(mesh);
      } else if (isLeg) {
        mesh.userData.materialType = 'bone';
        mesh.userData.limbGroup = 'leg';
        this.rigRoot.add(mesh);
        this.limbMeshes.push(mesh);
      }
    });

    // Ölçek faktörünü BodyParts3D'nin gerçek C7..L5 yüksekliğine göre kalibre et
    const restC7Y = this.vertebraPivots[0].userData.restPivot.y;
    const restL5Y = this.vertebraPivots[17].userData.restPivot.y;
    this.neutralState = window.ScoliosisBiomech.computeSpineState({
      curveType: 'thoracic',
      cobb1: 0,
      cobb2: 0,
      avr1: 0,
      avr2: 0,
      sideShift: 0
    });
    const bioSpan = this.neutralState.nodes[0].y - this.neutralState.nodes[17].y;
    this.scaleToGlb = (restC7Y - restL5Y) / bioSpan;

    this.setLimbsVisible(this.showLimbs);
    this._applyMaterials();
    this.setCameraPreset(this.fullBodyMode ? 'full' : 'pa', false);
  }

  setViewMode(mode) {
    this.viewMode = mode;
    this._applyMaterials();
    this._drawOverlay();
  }

  setLimbsVisible(visible) {
    this.showLimbs = visible;
    for (const m of this.limbMeshes) {
      m.visible = visible;
    }
    for (const m of this.headMeshes) {
      m.visible = visible || this.fullBodyMode;
    }
    this.upperCervicalPivots.forEach((g) => {
      g.visible = visible || this.fullBodyMode;
    });
    this.upperDiscPivots.forEach((g) => {
      g.visible = visible || this.fullBodyMode;
    });
  }

  _applyMaterials() {
    if (!this.loaded) return;
    const isXray = this.viewMode === 'xray';

    this.rigRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      const type = obj.userData.materialType || 'bone';
      const parentSeg = obj.parent?.userData?.segIndex;
      const node = parentSeg !== undefined && this.currentState
        ? this.currentState.nodes[parentSeg]
        : null;

      if (isXray) {
        if (type === 'cartilage') {
          obj.material = this.matXrayCartilage;
        } else if (node && (node.isApex1 || node.isApex2) && this.currentState.maxCobb >= 5) {
          obj.material = this.matXrayApex;
        } else {
          obj.material = this.matXrayBone;
        }
      } else {
        if (type === 'cartilage') {
          obj.material = this.matCartilage;
        } else if (node && (node.isApex1 || node.isApex2) && this.currentState.maxCobb >= 5) {
          obj.material = this.matBoneApex;
        } else if (node && (node.isUev1 || node.isLev1 || node.isUev2 || node.isLev2) && this.currentState.maxCobb >= 5) {
          obj.material = this.matBoneEnd;
        } else {
          obj.material = this.matBone;
        }
      }
    });
  }

  /**
   * Biyomekanik motor çıktısını gerçek zamanlı 3D BodyParts3D kemiklerine uygular.
   */
  updateState(state) {
    this.currentState = state;
    if (!this.loaded) return;

    const s = this.scaleToGlb;
    const nodes = state.nodes;
    const neutralNodes = this.neutralState.nodes;

    // 1. Pelvis (H-Bloğu)
    const pelvX = -state.pelvisShiftX * s;
    const pelvRotZ = -deg2rad(state.pelvisTiltDeg);
    const pelvRotY = state.profile.id === 'lumbar' ? -deg2rad(state.avr1 * 0.22) : 0;
    const pelvRest = this.pelvisPivot.userData.restPivot;
    this.pelvisPivot.position.set(pelvRest.x + pelvX, pelvRest.y, pelvRest.z);
    this.pelvisPivot.rotation.set(0, pelvRotY, pelvRotZ, 'YXZ');

    // 2. Omurlar (C7..L5)
    const segDeltas = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const nn = neutralNodes[i];
      const grp = this.vertebraPivots[i];
      const rest = grp.userData.restPivot;

      const dx = -n.x * s;
      const dy = (n.y - nn.y) * s;
      const dz = -(n.z - nn.z) * s;

      grp.position.set(rest.x + dx, rest.y + dy, rest.z + dz);
      grp.rotation.set(
        -deg2rad(n.tiltX - nn.tiltX),
        -deg2rad(n.rotY),
        -deg2rad(n.tiltZ),
        'YXZ'
      );

      segDeltas.push({ dx, dy, dz, node: n, neutral: nn });
    }

    // 3. İntervertebral Diskler (üst ve alt komşu vertebra ortalaması + kama kompresyonu)
    for (let i = 0; i < this.discPivots.length; i++) {
      const dGrp = this.discPivots[i];
      const rest = dGrp.userData.restPivot;
      const upper = segDeltas[i];
      const lower = i < segDeltas.length - 1 ? segDeltas[i + 1] : null;

      const dx = lower ? (upper.dx + lower.dx) * 0.5 : (upper.dx + pelvX) * 0.5;
      const dy = lower ? (upper.dy + lower.dy) * 0.5 : upper.dy * 0.5;
      const dz = lower ? (upper.dz + lower.dz) * 0.5 : upper.dz * 0.5;

      const avgTiltZ = lower ? (upper.node.tiltZ + lower.node.tiltZ) * 0.5 : (upper.node.tiltZ + state.pelvisTiltDeg) * 0.5;
      const avgRotY = lower ? (upper.node.rotY + lower.node.rotY) * 0.5 : upper.node.rotY * 0.5;
      const avgTiltX = lower
        ? ((upper.node.tiltX - upper.neutral.tiltX) + (lower.node.tiltX - lower.neutral.tiltX)) * 0.5
        : (upper.node.tiltX - upper.neutral.tiltX) * 0.5;

      dGrp.position.set(rest.x + dx, rest.y + dy, rest.z + dz);
      dGrp.rotation.set(-deg2rad(avgTiltX), -deg2rad(avgRotY), -deg2rad(avgTiltZ), 'YXZ');
    }

    // 4. Üst Servikal (C1..C6) & Kafatası (C7'nin üstünden yumuşakça başı dik tutarak uzanır)
    const c7Delta = segDeltas[0];
    for (let i = 0; i < this.upperCervicalPivots.length; i++) {
      const uGrp = this.upperCervicalPivots[i];
      const rest = uGrp.userData.restPivot;
      const t = i / 5; // 0 (C1) -> 1 (C6)
      uGrp.position.set(rest.x + c7Delta.dx, rest.y + c7Delta.dy, rest.z + c7Delta.dz);
      uGrp.rotation.set(
        -deg2rad((c7Delta.node.tiltX - c7Delta.neutral.tiltX) * t),
        -deg2rad(c7Delta.node.rotY * t * 0.5),
        -deg2rad(c7Delta.node.tiltZ * t * 0.55),
        'YXZ'
      );
    }
    for (let i = 0; i < this.upperDiscPivots.length; i++) {
      const ud = this.upperDiscPivots[i];
      const rest = ud.userData.restPivot;
      const t = (i + 0.5) / 5;
      ud.position.set(rest.x + c7Delta.dx, rest.y + c7Delta.dy, rest.z + c7Delta.dz);
      ud.rotation.set(0, 0, -deg2rad(c7Delta.node.tiltZ * t * 0.55), 'YXZ');
    }
    const skRest = this.skullPivot.userData.restPivot;
    this.skullPivot.position.set(skRest.x + c7Delta.dx, skRest.y + c7Delta.dy, skRest.z + c7Delta.dz);
    this.skullPivot.rotation.set(0, 0, -deg2rad(c7Delta.node.tiltZ * 0.12), 'YXZ');

    // 5. Kaburgalar (T1..T12'ye bağlı + elastik kostovertebral esneme -> Rib Hump & Weak Side)
    for (const rib of this.ribPivots) {
      const d = segDeltas[rib.thoracicIdx];
      const rest = rib.group.userData.restPivot;
      rib.group.position.set(rest.x + d.dx, rest.y + d.dy, rest.z + d.dz);
      rib.group.rotation.set(
        -deg2rad((d.node.tiltX - d.neutral.tiltX) * 0.65),
        -deg2rad(d.node.rotY * 0.88),
        -deg2rad(d.node.tiltZ * 0.54),
        'YXZ'
      );
    }

    // 6. Sternum (T2..T8 ön duvarını dengeli takip eder)
    const t2d = segDeltas[2];
    const t6d = segDeltas[6];
    const t8d = segDeltas[8];
    const stRest = this.sternumPivot.userData.restPivot;
    const stDx = (t2d.dx + t6d.dx + t8d.dx) / 3 * 0.62;
    const stDy = (t2d.dy + t6d.dy) * 0.5;
    const stDz = (t2d.dz + t6d.dz) * 0.5;
    this.sternumPivot.position.set(stRest.x + stDx, stRest.y + stDy, stRest.z + stDz);
    this.sternumPivot.rotation.set(
      0,
      -deg2rad(t6d.node.rotY * 0.22),
      -deg2rad(t6d.node.tiltZ * 0.3),
      'YXZ'
    );

    // 7. Kostal Kıkırdaklar (Kaburga ucu <-> Sternum arası köprü)
    for (const cart of this.cartilagePivots) {
      const d = segDeltas[cart.thoracicIdx];
      const rest = cart.group.userData.restPivot;
      const mixDx = d.dx * 0.45 + stDx * 0.55;
      const mixDy = d.dy * 0.5 + stDy * 0.5;
      const mixDz = d.dz * 0.5 + stDz * 0.5;
      cart.group.position.set(rest.x + mixDx, rest.y + mixDy, rest.z + mixDz);
      cart.group.rotation.set(
        0,
        -deg2rad(d.node.rotY * 0.48),
        -deg2rad(d.node.tiltZ * 0.4),
        'YXZ'
      );
    }

    // 8. Omuz Kemeri (Klavikula & Skapula — Konveks T-tarafında elevasyon ve kostal kambur üstünde kanatlanma)
    const isRightT = state.cobb1 > 6;
    const isLeftT = state.cobb1 < -6;
    for (const sideName of ['right', 'left']) {
      const sGrp = this.shoulderPivots[sideName];
      if (!sGrp) continue;
      const rest = sGrp.userData.restPivot;
      const isTSide = (sideName === 'right' && isRightT) || (sideName === 'left' && isLeftT);
      const wingShiftZ = isTSide ? -Math.min(0.032, Math.abs(state.avr1) * 0.00085) : 0.006;
      const elevY = isTSide ? Math.min(0.018, Math.abs(state.cobb1) * 0.0003) : -Math.min(0.01, Math.abs(state.cobb1) * 0.00018);

      sGrp.position.set(rest.x + t2d.dx, rest.y + t2d.dy + elevY, rest.z + t2d.dz + wingShiftZ);
      sGrp.rotation.set(0, -deg2rad(t6d.node.rotY * 0.35), -deg2rad(t2d.node.tiltZ * 0.45), 'YXZ');
    }

    // 9. Kol ve Bacak kemikleri (görünürse omuz/pelvis ile hareket)
    for (const m of this.limbMeshes) {
      if (m.userData.limbGroup === 'rightArm') {
        m.position.set(t2d.dx, t2d.dy, t2d.dz);
      } else if (m.userData.limbGroup === 'leftArm') {
        m.position.set(t2d.dx, t2d.dy, t2d.dz);
      } else if (m.userData.limbGroup === 'leg') {
        m.position.set(pelvX * 0.35, 0, 0);
      }
    }

    this._applyMaterials();
    this._drawOverlay();
  }

  /**
   * Kamera Presetleri: PA, AP, Lateral (Yan), Tüm İskelet
   */
  setCameraPreset(preset, animate = true) {
    let targetPos, targetLook;
    if (preset === 'full') {
      this.fullBodyMode = true;
      targetLook = new THREE.Vector3(0, 0.96, -0.04);
      targetPos = new THREE.Vector3(0, 1.0, -3.55);
      this.setLimbsVisible(true);
    } else {
      if (preset === 'pa') {
        this.fullBodyMode = false;
        targetLook = new THREE.Vector3(0, 0.78, -0.06);
        targetPos = new THREE.Vector3(0, 0.80, -2.05);
      } else if (preset === 'ap') {
        this.fullBodyMode = false;
        targetLook = new THREE.Vector3(0, 0.78, -0.06);
        targetPos = new THREE.Vector3(0, 0.80, 2.02);
      } else if (preset === 'lat') {
        this.fullBodyMode = false;
        targetLook = new THREE.Vector3(0, 0.78, -0.06);
        targetPos = new THREE.Vector3(-2.10, 0.80, -0.06);
      }
      this.setLimbsVisible(this.showLimbs);
    }

    if (!animate) {
      this.camera.position.copy(targetPos);
      this.controls.target.copy(targetLook);
      this.controls.update();
      return;
    }

    this.camAnim = {
      startPos: this.camera.position.clone(),
      endPos: targetPos,
      startTarget: this.controls.target.clone(),
      endTarget: targetLook,
      t: 0
    };
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(100, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    if (this.overlayCanvas.width !== Math.floor(w * dpr) || this.overlayCanvas.height !== Math.floor(h * dpr)) {
      this.overlayCanvas.width = Math.floor(w * dpr);
      this.overlayCanvas.height = Math.floor(h * dpr);
    }

    return { width: w, height: h, dpr };
  }

  _projectToScreen(worldVec, width, height) {
    const v = worldVec.clone().project(this.camera);
    return {
      sx: (v.x * 0.5 + 0.5) * width,
      sy: (-v.y * 0.5 + 0.5) * height,
      z: v.z
    };
  }

  /**
   * 3D sahnenin üzerine Cobb Açısı, CSVL, C7 Plumb Line, Schroth Blokları ve Etiketleri projekte eder.
   */
  _drawOverlay() {
    if (!this.loaded || !this.currentState) return;
    const { width, height, dpr } = this._resize();
    const ctx = this.overlayCtx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const state = this.currentState;
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const isLateralView = Math.abs(camDir.x) > 0.72;
    const isApView = camDir.z < 0; // Kameradan +Z -> -Z'ye bakıyorsa (AP)

    if (this.viewMode === 'xray') {
      this._drawXrayRuler(ctx, width, height);
    }

    if (this.overlays.bodyBlocks && !isLateralView) {
      this._drawSchrothBlocksOverlay(ctx, state, width, height);
    }

    if (this.overlays.cobbLines && !isLateralView) {
      this._drawCobbAndPlumbLines(ctx, state, width, height, isApView);
    }

    if (this.overlays.schrothLabels && !isLateralView) {
      this._drawLabelsOverlay(ctx, state, width, height, isApView);
    }

    ctx.restore();
  }

  _drawXrayRuler(ctx, width, height) {
    ctx.save();
    const x = width - 16;
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.42)';
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.beginPath();
    ctx.moveTo(x, 48);
    ctx.lineTo(x, height - 48);
    ctx.stroke();

    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const y = 48 + (i / steps) * (height - 96);
      const major = i % 4 === 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - (major ? 8 : 4), y);
      ctx.stroke();
      if (major) ctx.fillText(`${150 - i * 5}`, x - 11, y + 3);
    }
    ctx.restore();
  }

  _drawCobbAndPlumbLines(ctx, state, width, height, isApView) {
    // S1 ve C7 dünya konumları
    const s1World = this.pelvisPivot.position.clone();
    const c7World = this.vertebraPivots[0].position.clone();

    const csvlBot = this._projectToScreen(new THREE.Vector3(s1World.x, s1World.y - 0.14, s1World.z), width, height);
    const csvlTop = this._projectToScreen(new THREE.Vector3(s1World.x, c7World.y + 0.12, s1World.z), width, height);
    const c7Pt = this._projectToScreen(c7World, width, height);
    const c7Bot = this._projectToScreen(new THREE.Vector3(c7World.x, s1World.y - 0.14, c7World.z), width, height);

    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(csvlBot.sx, csvlBot.sy);
    ctx.lineTo(csvlTop.sx, csvlTop.sy);
    ctx.stroke();

    ctx.strokeStyle = Math.abs(state.coronalBalanceCm) >= 2.0
      ? 'rgba(251, 113, 133, 0.88)'
      : 'rgba(251, 191, 36, 0.8)';
    ctx.beginPath();
    ctx.moveTo(c7Pt.sx, c7Pt.sy);
    ctx.lineTo(c7Bot.sx, c7Bot.sy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('CSVL', csvlTop.sx + 5, csvlTop.sy + 10);

    // Birincil Cobb Açısı
    this._drawCobbPair(
      ctx,
      state.profile.uev,
      state.profile.lev,
      state.profile.apex,
      state.cobb1,
      '#fbbf24',
      'Cobb',
      width,
      height,
      isApView
    );

    // Çift Eğrilik Lomber Cobb
    if (state.profile.hasSecondary && Math.abs(state.cobb2) >= 4) {
      this._drawCobbPair(
        ctx,
        state.profile.uev2,
        state.profile.lev2,
        state.profile.apex2,
        state.cobb2,
        '#c084fc',
        'L-Cobb',
        width,
        height,
        isApView
      );
    }

    ctx.restore();
  }

  _drawCobbPair(ctx, uevIdx, levIdx, apexIdx, cobbDeg, color, prefix, width, height, isApView) {
    if (Math.abs(cobbDeg) < 3) return;
    const uPivot = this.vertebraPivots[uevIdx];
    const lPivot = this.vertebraPivots[levIdx];
    const aPivot = this.vertebraPivots[apexIdx];
    uPivot.updateWorldMatrix(true, false);
    lPivot.updateWorldMatrix(true, false);

    // Konkav tarafa doğru uzatma yönü (GLB uzayında Sağ = -X, Sol = +X)
    const dirGlbX = cobbDeg >= 0 ? 1 : -1;

    const uIn = new THREE.Vector3(-dirGlbX * 0.05, 0.025, 0).applyMatrix4(uPivot.matrixWorld);
    const uOut = new THREE.Vector3(dirGlbX * 0.34, 0.025, 0).applyMatrix4(uPivot.matrixWorld);
    const lIn = new THREE.Vector3(-dirGlbX * 0.05, -0.025, 0).applyMatrix4(lPivot.matrixWorld);
    const lOut = new THREE.Vector3(dirGlbX * 0.34, -0.025, 0).applyMatrix4(lPivot.matrixWorld);

    const pUIn = this._projectToScreen(uIn, width, height);
    const pUOut = this._projectToScreen(uOut, width, height);
    const pLIn = this._projectToScreen(lIn, width, height);
    const pLOut = this._projectToScreen(lOut, width, height);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(pUIn.sx, pUIn.sy); ctx.lineTo(pUOut.sx, pUOut.sy);
    ctx.moveTo(pLIn.sx, pLIn.sy); ctx.lineTo(pLOut.sx, pLOut.sy);
    ctx.stroke();

    const midX = (pUOut.sx + pLOut.sx) * 0.5 + (isApView ? -dirGlbX : dirGlbX) * -12;
    const midY = (pUOut.sy + pLOut.sy) * 0.5;
    const text = `${prefix}: ${Math.abs(Math.round(cobbDeg))}°`;
    ctx.font = 'bold 11px ui-monospace, monospace';
    const tw = ctx.measureText(text).width + 12;

    ctx.fillStyle = 'rgba(7, 12, 22, 0.86)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(midX - tw * 0.5, midY - 10, tw, 20, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, midX, midY);

    // Apex nokta işareti
    const pApex = this._projectToScreen(aPivot.position, width, height);
    ctx.beginPath();
    ctx.arc(pApex.sx, pApex.sy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ec4899';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  _drawSchrothBlocksOverlay(ctx, state, width, height) {
    const blocks = [
      { name: 'S', top: this.vertebraPivots[0], bot: this.vertebraPivots[4], hw: 0.21, fill: 'rgba(148,163,184,0.14)', stroke: 'rgba(203,213,225,0.72)' },
      { name: 'T', top: this.vertebraPivots[4], bot: this.vertebraPivots[11], hw: 0.24, fill: 'rgba(56,189,248,0.14)', stroke: 'rgba(56,189,248,0.8)' },
      { name: 'L', top: this.vertebraPivots[12], bot: this.vertebraPivots[17], hw: 0.20, fill: 'rgba(167,139,250,0.14)', stroke: 'rgba(167,139,250,0.8)' }
    ];

    ctx.save();
    for (const b of blocks) {
      b.top.updateWorldMatrix(true, false);
      b.bot.updateWorldMatrix(true, false);
      const p1 = this._projectToScreen(new THREE.Vector3(-b.hw, 0.02, 0).applyMatrix4(b.top.matrixWorld), width, height);
      const p2 = this._projectToScreen(new THREE.Vector3(b.hw, 0.02, 0).applyMatrix4(b.top.matrixWorld), width, height);
      const p3 = this._projectToScreen(new THREE.Vector3(b.hw, -0.02, 0).applyMatrix4(b.bot.matrixWorld), width, height);
      const p4 = this._projectToScreen(new THREE.Vector3(-b.hw, -0.02, 0).applyMatrix4(b.bot.matrixWorld), width, height);

      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy); ctx.lineTo(p4.sx, p4.sy);
      ctx.closePath();
      ctx.fillStyle = b.fill;
      ctx.fill();
      ctx.strokeStyle = b.stroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = b.stroke;
      ctx.textAlign = 'center';
      ctx.fillText(b.name, (p1.sx + p2.sx + p3.sx + p4.sx) * 0.25, (p1.sy + p3.sy) * 0.5 + 5);
    }

    // H Bloğu (Pelvis)
    this.pelvisPivot.updateWorldMatrix(true, false);
    const h1 = this._projectToScreen(new THREE.Vector3(-0.24, 0.04, 0).applyMatrix4(this.pelvisPivot.matrixWorld), width, height);
    const h2 = this._projectToScreen(new THREE.Vector3(0.24, 0.04, 0).applyMatrix4(this.pelvisPivot.matrixWorld), width, height);
    const h3 = this._projectToScreen(new THREE.Vector3(0.24, -0.15, 0).applyMatrix4(this.pelvisPivot.matrixWorld), width, height);
    const h4 = this._projectToScreen(new THREE.Vector3(-0.24, -0.15, 0).applyMatrix4(this.pelvisPivot.matrixWorld), width, height);

    ctx.beginPath();
    ctx.moveTo(h1.sx, h1.sy); ctx.lineTo(h2.sx, h2.sy);
    ctx.lineTo(h3.sx, h3.sy); ctx.lineTo(h4.sx, h4.sy);
    ctx.closePath();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
    ctx.stroke();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(52, 211, 153, 0.92)';
    ctx.textAlign = 'center';
    ctx.fillText('H', (h1.sx + h2.sx) * 0.5, (h1.sy + h3.sy) * 0.5 + 5);
    ctx.restore();
  }

  _drawLabelsOverlay(ctx, state, width, height, isApView) {
    if (state.maxCobb < 8) return;
    const apex1Pivot = this.vertebraPivots[state.profile.apex];
    const sign1 = state.cobb1 >= 0 ? 1 : -1; // +1 Sağ konveks (-X GLB)

    if (state.profile.id !== 'lumbar') {
      const convPos = apex1Pivot.position.clone().add(new THREE.Vector3(-sign1 * 0.34, 0, 0));
      const concPos = apex1Pivot.position.clone().add(new THREE.Vector3(sign1 * 0.34, 0, 0));
      const pConv = this._projectToScreen(convPos, width, height);
      const pConc = this._projectToScreen(concPos, width, height);

      this._drawTag(ctx, pConv.sx, pConv.sy, isApView ? 'Ventral Flat Zone' : 'Rib Hump (T-Tarafı)', '#f472b6', width);
      this._drawTag(ctx, pConc.sx, pConc.sy, isApView ? 'Ventral Prominence' : 'Weak Side (Çökük)', '#38bdf8', width);
    }

    if (state.profile.id === 'lumbar' || state.profile.id === 'double') {
      const lIdx = state.profile.id === 'double' ? state.profile.apex2 : state.profile.apex;
      const lCobb = state.profile.id === 'double' ? state.cobb2 : state.cobb1;
      if (Math.abs(lCobb) >= 8) {
        const sL = lCobb >= 0 ? 1 : -1;
        const lPivot = this.vertebraPivots[lIdx];
        const pLConv = this._projectToScreen(lPivot.position.clone().add(new THREE.Vector3(-sL * 0.25, 0, 0)), width, height);
        const pLConc = this._projectToScreen(lPivot.position.clone().add(new THREE.Vector3(sL * 0.25, 0, 0)), width, height);
        this._drawTag(ctx, pLConv.sx, pLConv.sy, 'Lomber Kambur (L)', '#c084fc', width);
        this._drawTag(ctx, pLConc.sx, pLConc.sy, 'Weak Point', '#38bdf8', width);
      }
    }

    // Side-Shift oku
    if (Math.abs(state.shiftPct) >= 10) {
      const shiftDirGlb = state.shiftPct > 0 ? -1 : 1;
      const t9Pos = this.vertebraPivots[9].position.clone();
      const pA = this._projectToScreen(t9Pos.clone().add(new THREE.Vector3(-shiftDirGlb * 0.14, 0, 0)), width, height);
      const pB = this._projectToScreen(t9Pos.clone().add(new THREE.Vector3(shiftDirGlb * 0.14, 0, 0)), width, height);

      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.fillStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pA.sx, pA.sy);
      ctx.lineTo(pB.sx, pB.sy);
      ctx.stroke();
      const ang = Math.atan2(pB.sy - pA.sy, pB.sx - pA.sx);
      ctx.beginPath();
      ctx.moveTo(pB.sx, pB.sy);
      ctx.lineTo(pB.sx - 11 * Math.cos(ang - 0.5), pB.sy - 11 * Math.sin(ang - 0.5));
      ctx.lineTo(pB.sx - 11 * Math.cos(ang + 0.5), pB.sy - 11 * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawTag(ctx, x, y, label, color, width) {
    ctx.save();
    ctx.font = '600 10px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 12;
    const cx = Math.max(w * 0.5 + 8, Math.min(width - w * 0.5 - 8, x));
    ctx.fillStyle = 'rgba(7, 12, 22, 0.85)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx - w * 0.5, y - 10, w, 19, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, y);
    ctx.restore();
  }

  getCameraOrientationTag() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (Math.abs(dir.x) > 0.72) {
      return dir.x > 0 ? 'SAGİTTAL (SAĞ)' : 'SAGİTTAL (SOL)';
    }
    return dir.z >= 0 ? 'PA ERECT · R→' : 'AP ERECT · ←R';
  }

  _startLoop() {
    const tick = () => {
      requestAnimationFrame(tick);

      if (this.camAnim) {
        this.camAnim.t += 0.14;
        if (this.camAnim.t >= 1) {
          this.camera.position.copy(this.camAnim.endPos);
          this.controls.target.copy(this.camAnim.endTarget);
          this.camAnim = null;
        } else {
          this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, this.camAnim.t);
          this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, this.camAnim.t);
        }
      }

      this.controls.update();
      this._resize();
      this.renderer.render(this.scene, this.camera);
      this._drawOverlay();
    };
    requestAnimationFrame(tick);
  }
}
