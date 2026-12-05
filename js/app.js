/**
 * app.js
 * Skolyoz 3D Biyomekanik Modeli — BodyParts3D Gerçek İskelet Entegrasyonu,
 * Dokunmatik/Fare 3D Kamera, Eğrilik Şablonları, Anatomik/Röntgen Mod Geçişi ve Klinik Analiz.
 */

import { SpineRendererThree } from './rendererThree.js';

(function () {
  'use strict';

  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rad = Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
      return this;
    };
  }

  const {
    SEGMENTS,
    CURVE_PROFILES,
    computeSpineState,
    getCoupledRotation
  } = window.ScoliosisBiomech;

  const mainCanvas = document.getElementById('spineCanvas');
  const overlayCanvas = document.getElementById('overlayCanvas');
  const axialCanvas = document.getElementById('axialCanvas');
  const mainCanvasWrap = document.getElementById('mainCanvasWrap');
  const loaderOverlay = document.getElementById('loaderOverlay');
  const loaderProgress = document.getElementById('loaderProgress');

  const rendererAxial = new window.AxialRenderer(axialCanvas);

  const renderer3D = new SpineRendererThree(
    mainCanvas,
    overlayCanvas,
    () => {
      loaderOverlay.classList.add('fade-out');
      updateUIAndRender();
    },
    (pct) => {
      loaderProgress.textContent = `BodyParts3D İskeleti Yükleniyor: %${pct}`;
    }
  );

  // Uygulama Durumu
  const appState = {
    curveType: 'thoracic',
    viewMode: 'anatomical',
    cobb1: 36,
    cobb2: -32,
    avr1: 20,
    avr2: -16,
    sideShift: 0,
    coupling: true
  };

  // DOM Referansları
  const els = {
    modeBtns: document.querySelectorAll('.mode-btn'),
    curveTabs: document.querySelectorAll('.curve-tab'),
    camBtns: document.querySelectorAll('.cam-btn[data-cam]'),
    btnResetView: document.getElementById('btnResetView'),
    subtabBtns: document.querySelectorAll('.subtab-btn'),
    subtabPanels: document.querySelectorAll('.subtab-content'),

    sliderCobb1: document.getElementById('sliderCobb1'),
    sliderCobb2: document.getElementById('sliderCobb2'),
    sliderAvr1: document.getElementById('sliderAvr1'),
    sliderAvr2: document.getElementById('sliderAvr2'),
    sliderShift: document.getElementById('sliderShift'),
    chkCoupling: document.getElementById('chkCoupling'),

    cardCobb2: document.getElementById('cardCobb2'),
    cardAvr2: document.getElementById('cardAvr2'),
    cobb1Title: document.getElementById('cobb1Title'),
    cobb1Desc: document.getElementById('cobb1Desc'),
    avr1Title: document.getElementById('avr1Title'),

    pillCobb1: document.getElementById('pillCobb1'),
    pillCobb2: document.getElementById('pillCobb2'),
    pillAvr1: document.getElementById('pillAvr1'),
    pillAvr2: document.getElementById('pillAvr2'),
    pillShift: document.getElementById('pillShift'),

    hudClassification: document.getElementById('hudClassification'),
    hudRiskBadge: document.getElementById('hudRiskBadge'),
    lblHudCobb1: document.getElementById('lblHudCobb1'),
    valHudCobb1: document.getElementById('valHudCobb1'),
    metricHudCobb2: document.getElementById('metricHudCobb2'),
    valHudCobb2: document.getElementById('valHudCobb2'),
    valHudAvr: document.getElementById('valHudAvr'),
    valHudBalance: document.getElementById('valHudBalance'),
    xrayMarker: document.getElementById('xrayMarker'),

    axialTitle: document.getElementById('axialTitle'),
    axialNashBadge: document.getElementById('axialNashBadge'),
    statApexLevel: document.getElementById('statApexLevel'),
    statEndVertebrae: document.getElementById('statEndVertebrae'),
    statAtr: document.getElementById('statAtr'),
    statDominantSide: document.getElementById('statDominantSide'),
    clinicalAnalysisBody: document.getElementById('clinicalAnalysisBody'),

    chkCobbLines: document.getElementById('chkCobbLines'),
    chkBodyBlocks: document.getElementById('chkBodyBlocks'),
    chkSchrothLabels: document.getElementById('chkSchrothLabels'),
    chkShowLimbs: document.getElementById('chkShowLimbs'),
    presetBtns: document.querySelectorAll('.preset-btn')
  };

  function formatSignedAngle(val) {
    const abs = Math.abs(Math.round(val));
    if (abs === 0) return '0° Nötr';
    return val > 0 ? `+${abs}° Sağ` : `-${abs}° Sol`;
  }

  function updateUIAndRender() {
    const computed = computeSpineState(appState);

    // Görünüm modu senkronizasyonu
    renderer3D.setViewMode(appState.viewMode);
    rendererAxial.viewMode = appState.viewMode;
    mainCanvasWrap.classList.toggle('xray-surface', appState.viewMode === 'xray');

    // Çift eğrilik kontrol kartları
    const isDouble = appState.curveType === 'double';
    els.cardCobb2.classList.toggle('hidden', !isDouble);
    els.cardAvr2.classList.toggle('hidden', !isDouble);
    els.metricHudCobb2.classList.toggle('hidden', !isDouble);

    // Başlıkları eğriliğe göre uyarla
    if (appState.curveType === 'thoracic') {
      els.cobb1Title.textContent = 'Cobb Açısı (Torakal)';
      els.cobb1Desc.textContent = 'T5 (UEV) – T11 (LEV) arası torakal frontal eğrilik';
      els.avr1Title.textContent = 'Torakal Apex Rotasyonu (T8)';
    } else if (appState.curveType === 'thoracolumbar') {
      els.cobb1Title.textContent = 'Cobb Açısı (Torakolomber)';
      els.cobb1Desc.textContent = 'T9 (UEV) – L3 (LEV) arası T12–L1 bileşke eğriliği';
      els.avr1Title.textContent = 'Torakolomber Apex Rotasyonu (T12–L1)';
    } else if (appState.curveType === 'lumbar') {
      els.cobb1Title.textContent = 'Cobb Açısı (Lomber)';
      els.cobb1Desc.textContent = 'T12 (UEV) – L5 (LEV) arası lomber frontal eğrilik';
      els.avr1Title.textContent = 'Lomber Apex Rotasyonu (L3)';
    } else {
      els.cobb1Title.textContent = 'Torakal Eğrilik Cobb Açısı';
      els.cobb1Desc.textContent = 'T5 – T11 arası üst majör eğrilik (S-şekilli çift eğri)';
      els.avr1Title.textContent = 'Torakal Apex Rotasyonu (T8)';
    }

    // Slider & Pill Değerleri
    els.sliderCobb1.value = appState.cobb1;
    els.sliderCobb2.value = appState.cobb2;
    els.sliderAvr1.value = appState.avr1;
    els.sliderAvr2.value = appState.avr2;
    els.sliderShift.value = appState.sideShift;

    els.pillCobb1.textContent = formatSignedAngle(appState.cobb1);
    els.pillCobb2.textContent = formatSignedAngle(appState.cobb2);
    els.pillAvr1.textContent = formatSignedAngle(appState.avr1);
    els.pillAvr2.textContent = formatSignedAngle(appState.avr2);

    if (Math.abs(appState.sideShift) < 3) {
      els.pillShift.textContent = '0% Habitüel';
    } else {
      els.pillShift.textContent = appState.sideShift > 0
        ? `+${appState.sideShift}% Sağa`
        : `${appState.sideShift}% Sola`;
    }

    // HUD Göstergeleri
    els.hudClassification.textContent = computed.schrothCode;
    els.hudRiskBadge.textContent = computed.severityLabel;
    els.hudRiskBadge.className = `hud-badge hud-risk ${computed.severityClass}`;

    els.lblHudCobb1.textContent = isDouble ? 'Torakal Cobb' : 'Cobb Açısı';
    els.valHudCobb1.textContent = formatSignedAngle(appState.cobb1).replace(/^[+-]/, '');
    els.valHudCobb2.textContent = formatSignedAngle(appState.cobb2).replace(/^[+-]/, '');
    els.valHudAvr.textContent = `${Math.abs(appState.avr1)}° · NM ${computed.nashMoe.grade}`;
    els.valHudBalance.textContent = `${Math.abs(computed.coronalBalanceCm).toFixed(1)} cm`;
    els.xrayMarker.textContent = renderer3D.getCameraOrientationTag();

    // Aksiyal Panel & İstatistikler
    const apexSeg = SEGMENTS[computed.profile.apex];
    const uevSeg = SEGMENTS[computed.profile.uev];
    const levSeg = SEGMENTS[computed.profile.lev];
    els.axialTitle.textContent = `Apikal Transvers Kesit (${apexSeg.name})`;
    els.axialNashBadge.textContent = `Nash-Moe ${computed.nashMoe.grade}`;
    els.statApexLevel.textContent = isDouble
      ? `${apexSeg.name} / ${SEGMENTS[computed.profile.apex2].name}`
      : apexSeg.name;
    els.statEndVertebrae.textContent = `${uevSeg.name} – ${levSeg.name}`;
    els.statAtr.textContent = `${computed.estimatedAtr}° ATR`;
    els.statDominantSide.textContent = appState.curveType === 'lumbar'
      ? computed.lSide.split(' ')[0]
      : computed.tSide.split(' ')[0];

    // Klinik Analiz Kartı Güncelleme
    els.clinicalAnalysisBody.innerHTML = `
      <div class="clin-item">
        <span class="clin-tag">Schroth Vücut Sınıflaması</span>
        <p class="clin-text"><strong>${computed.schrothCode}</strong><br/>T: ${computed.tSide} · L: ${computed.lSide}</p>
      </div>
      <div class="clin-item">
        <span class="clin-tag tag-pink">Rotasyon &amp; Nash-Moe</span>
        <p class="clin-text"><strong>${computed.nashMoe.label}</strong><br/>Tahmini Scoliometer: ~${computed.estimatedAtr}° ATR</p>
      </div>
      <div class="clin-item">
        <span class="clin-tag tag-green">Side-Shift &amp; Koronal Denge</span>
        <p class="clin-text"><strong>${computed.shiftStatus}</strong><br/>C7–CSVL Farkı: ${computed.balanceNote}</p>
      </div>
      <div class="clin-item">
        <span class="clin-tag">SOSORT Klinik Kılavuz</span>
        <p class="clin-text">${computed.sosortAdvice}</p>
      </div>
      <div class="clin-item full-span">
        <span class="clin-tag tag-green">3D Düzeltme Protokolü (Schroth &amp; Side-Shift)</span>
        <p class="clin-text">${computed.correctionSteps.map((s) => `• ${s}`).join('<br/>')}</p>
      </div>
    `;

    // 3D Gerçek İskelet & Aksiyal Kesit Güncelleme
    renderer3D.updateState(computed);
    rendererAxial.render(computed);
  }

  /* =====================================================================
   *  OLAY DİNLEYİCİLERİ (SLIDER, TAB, OVERLAY, KAMERA)
   * ===================================================================== */
  els.modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.viewMode = btn.dataset.viewMode;
      els.modeBtns.forEach((b) => b.classList.toggle('active', b === btn));
      updateUIAndRender();
    });
  });

  els.curveTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const type = tab.dataset.curve;
      appState.curveType = type;
      const prof = CURVE_PROFILES[type];
      appState.cobb1 = prof.defaultCobb1;
      appState.cobb2 = prof.defaultCobb2;
      appState.avr1 = getCoupledRotation(appState.cobb1, type === 'lumbar' ? 'lumbar' : 'thoracic');
      appState.avr2 = getCoupledRotation(appState.cobb2, 'lumbar');
      appState.sideShift = 0;

      els.curveTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      updateUIAndRender();
    });
  });

  els.subtabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.subtab;
      els.subtabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      els.subtabPanels.forEach((p) => {
        p.classList.toggle('active', p.dataset.subtabPanel === target);
      });
      if (target === 'axial') {
        requestAnimationFrame(updateUIAndRender);
      }
    });
  });

  els.sliderCobb1.addEventListener('input', (e) => {
    appState.cobb1 = Number(e.target.value);
    if (appState.coupling) {
      appState.avr1 = getCoupledRotation(appState.cobb1, appState.curveType === 'lumbar' ? 'lumbar' : 'thoracic');
    }
    updateUIAndRender();
  });

  els.sliderCobb2.addEventListener('input', (e) => {
    appState.cobb2 = Number(e.target.value);
    if (appState.coupling) {
      appState.avr2 = getCoupledRotation(appState.cobb2, 'lumbar');
    }
    updateUIAndRender();
  });

  els.sliderAvr1.addEventListener('input', (e) => {
    appState.avr1 = Number(e.target.value);
    updateUIAndRender();
  });

  els.sliderAvr2.addEventListener('input', (e) => {
    appState.avr2 = Number(e.target.value);
    updateUIAndRender();
  });

  els.sliderShift.addEventListener('input', (e) => {
    appState.sideShift = Number(e.target.value);
    updateUIAndRender();
  });

  els.chkCoupling.addEventListener('change', (e) => {
    appState.coupling = e.target.checked;
    if (appState.coupling) {
      appState.avr1 = getCoupledRotation(appState.cobb1, appState.curveType === 'lumbar' ? 'lumbar' : 'thoracic');
      appState.avr2 = getCoupledRotation(appState.cobb2, 'lumbar');
      updateUIAndRender();
    }
  });

  const syncOverlays = () => {
    renderer3D.overlays.cobbLines = els.chkCobbLines.checked;
    renderer3D.overlays.bodyBlocks = els.chkBodyBlocks.checked;
    renderer3D.overlays.schrothLabels = els.chkSchrothLabels.checked;
    renderer3D.setLimbsVisible(els.chkShowLimbs.checked);
    updateUIAndRender();
  };
  [els.chkCobbLines, els.chkBodyBlocks, els.chkSchrothLabels, els.chkShowLimbs].forEach((chk) => {
    chk.addEventListener('change', syncOverlays);
  });

  els.presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      const sign1 = appState.cobb1 >= 0 ? 1 : -1;
      const sign2 = appState.cobb2 >= 0 ? 1 : -1;
      if (p === 'neutral') {
        appState.cobb1 = 0;
        appState.cobb2 = 0;
        appState.avr1 = 0;
        appState.avr2 = 0;
        appState.sideShift = 0;
      } else if (p === 'mild') {
        appState.cobb1 = sign1 * 18;
        appState.cobb2 = appState.curveType === 'double' ? sign2 * 16 : 0;
        appState.sideShift = 0;
      } else if (p === 'moderate') {
        appState.cobb1 = sign1 * 36;
        appState.cobb2 = appState.curveType === 'double' ? sign2 * 32 : 0;
        appState.sideShift = 0;
      } else if (p === 'severe') {
        appState.cobb1 = sign1 * 55;
        appState.cobb2 = appState.curveType === 'double' ? sign2 * 48 : 0;
        appState.sideShift = 0;
      } else if (p === 'sideshift') {
        if (Math.abs(appState.cobb1) < 12) appState.cobb1 = sign1 * 34;
        const primarySign = appState.cobb1 >= 0 ? 1 : -1;
        appState.sideShift = -primarySign * 75;
      }
      if (appState.coupling && p !== 'neutral') {
        appState.avr1 = getCoupledRotation(appState.cobb1, appState.curveType === 'lumbar' ? 'lumbar' : 'thoracic');
        appState.avr2 = getCoupledRotation(appState.cobb2, 'lumbar');
      }
      updateUIAndRender();
    });
  });

  // Kamera Presetleri
  els.camBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cam = btn.dataset.cam;
      els.camBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (cam === 'full') {
        els.chkShowLimbs.checked = true;
      }
      renderer3D.setCameraPreset(cam, true);
    });
  });

  els.btnResetView.addEventListener('click', () => {
    els.camBtns.forEach((b) => b.classList.toggle('active', b.dataset.cam === 'pa'));
    els.chkShowLimbs.checked = false;
    renderer3D.showLimbs = false;
    renderer3D.setCameraPreset('pa', true);
  });

  // OrbitControls hareket ettikçe kamera yön etiketini güncelle
  renderer3D.controls.addEventListener('change', () => {
    els.xrayMarker.textContent = renderer3D.getCameraOrientationTag();
  });

  window.addEventListener('resize', () => {
    updateUIAndRender();
  });

  // İlk UI çizimi (GLB yüklenince tekrar senkronize olur)
  updateUIAndRender();
})();
