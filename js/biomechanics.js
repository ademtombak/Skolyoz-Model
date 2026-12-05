/**
 * biomechanics.js
 * Schroth (ISST) & Side-Shift (RNOH) ilkelerine dayalı 3D omurga, göğüs kafesi ve pelvis biyomekanik motoru.
 *
 * Koordinat Sistemi (PA - Arka Görünüm Referansı):
 *  +X : Hastanın Sağı (Ekran Sağı)
 *  -X : Hastanın Solu (Ekran Solu)
 *  +Y : Kraniyal (Yukarı)
 *  -Y : Kaudal (Aşağı / Pelvis)
 *  +Z : Posterior / Dorsal (Sırt - Kameraya doğru)
 *  -Z : Anterior / Ventral (Göğüs ön duvarı)
 */

(function (global) {
  'use strict';

  // C7 (0) -> T1..T12 (1..12) -> L1..L5 (13..17)
  const SEGMENTS = [
    { name: 'C7',  region: 'C', h: 17, w: 26, d: 18, spLen: 18, spDrop: 4,  tpSpan: 22, hasRib: false },
    { name: 'T1',  region: 'T', h: 19, w: 28, d: 19, spLen: 20, spDrop: 6,  tpSpan: 27, hasRib: true, ribIdx: 1,  ribW: 66,  ribD: 48 },
    { name: 'T2',  region: 'T', h: 20, w: 29, d: 20, spLen: 21, spDrop: 8,  tpSpan: 28, hasRib: true, ribIdx: 2,  ribW: 84,  ribD: 60 },
    { name: 'T3',  region: 'T', h: 20, w: 30, d: 21, spLen: 21, spDrop: 10, tpSpan: 28, hasRib: true, ribIdx: 3,  ribW: 100, ribD: 70 },
    { name: 'T4',  region: 'T', h: 21, w: 30, d: 22, spLen: 22, spDrop: 12, tpSpan: 28, hasRib: true, ribIdx: 4,  ribW: 112, ribD: 78 },
    { name: 'T5',  region: 'T', h: 22, w: 31, d: 23, spLen: 23, spDrop: 14, tpSpan: 28, hasRib: true, ribIdx: 5,  ribW: 122, ribD: 85 },
    { name: 'T6',  region: 'T', h: 22, w: 32, d: 24, spLen: 24, spDrop: 15, tpSpan: 29, hasRib: true, ribIdx: 6,  ribW: 130, ribD: 90 },
    { name: 'T7',  region: 'T', h: 23, w: 33, d: 25, spLen: 24, spDrop: 15, tpSpan: 29, hasRib: true, ribIdx: 7,  ribW: 134, ribD: 92 },
    { name: 'T8',  region: 'T', h: 24, w: 34, d: 26, spLen: 24, spDrop: 14, tpSpan: 29, hasRib: true, ribIdx: 8,  ribW: 133, ribD: 90 },
    { name: 'T9',  region: 'T', h: 24, w: 35, d: 27, spLen: 23, spDrop: 13, tpSpan: 29, hasRib: true, ribIdx: 9,  ribW: 129, ribD: 86 },
    { name: 'T10', region: 'T', h: 25, w: 37, d: 28, spLen: 22, spDrop: 10, tpSpan: 28, hasRib: true, ribIdx: 10, ribW: 122, ribD: 80 },
    { name: 'T11', region: 'T', h: 26, w: 39, d: 29, spLen: 21, spDrop: 8,  tpSpan: 27, hasRib: true, ribIdx: 11, ribW: 106, ribD: 64 },
    { name: 'T12', region: 'T', h: 28, w: 41, d: 30, spLen: 21, spDrop: 6,  tpSpan: 28, hasRib: true, ribIdx: 12, ribW: 86,  ribD: 48 },
    { name: 'L1',  region: 'L', h: 30, w: 43, d: 32, spLen: 21, spDrop: 4,  tpSpan: 34, hasRib: false },
    { name: 'L2',  region: 'L', h: 31, w: 45, d: 33, spLen: 21, spDrop: 3,  tpSpan: 37, hasRib: false },
    { name: 'L3',  region: 'L', h: 32, w: 47, d: 34, spLen: 21, spDrop: 3,  tpSpan: 39, hasRib: false },
    { name: 'L4',  region: 'L', h: 32, w: 49, d: 35, spLen: 20, spDrop: 2,  tpSpan: 38, hasRib: false },
    { name: 'L5',  region: 'L', h: 31, w: 51, d: 35, spLen: 18, spDrop: 2,  tpSpan: 39, hasRib: false }
  ];

  // Eğrilik şablonları (UEV, Apex, LEV indeksleri)
  const CURVE_PROFILES = {
    thoracic: {
      id: 'thoracic',
      label: 'Torakal Eğrilik',
      uev: 5,   // T5
      apex: 8,  // T8
      lev: 11,  // T11
      defaultCobb1: 36,
      defaultCobb2: 0,
      hasSecondary: false
    },
    thoracolumbar: {
      id: 'thoracolumbar',
      label: 'Torakolomber Eğrilik',
      uev: 9,   // T9
      apex: 12, // T12-L1 (T12 merkez)
      lev: 15,  // L3
      defaultCobb1: 34,
      defaultCobb2: 0,
      hasSecondary: false
    },
    lumbar: {
      id: 'lumbar',
      label: 'Lomber Eğrilik',
      uev: 12,  // T12
      apex: 15, // L3
      lev: 17,  // L5
      defaultCobb1: -34, // Klasik sol lomber
      defaultCobb2: 0,
      hasSecondary: false
    },
    double: {
      id: 'double',
      label: 'Çift Eğrilik (S-Tipi)',
      uev: 5,    // Torakal UEV: T5
      apex: 8,   // Torakal Apex: T8
      lev: 11,   // TP / Nötr vertebra: T11
      uev2: 11,  // Lomber UEV: T11
      apex2: 14, // Lomber Apex: L2
      lev2: 17,  // Lomber LEV: L5
      defaultCobb1: 38,  // Sağ torakal
      defaultCobb2: -34, // Sol lomber
      hasSecondary: true
    }
  };

  function deg2rad(d) {
    return (d * Math.PI) / 180;
  }

  function rad2deg(r) {
    return (r * 180) / Math.PI;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /**
   * Coupling formülü: Cobb açısı değiştiğinde fizyolojik olarak eşleşen tipik AVR (Apex Vertebra Rotasyonu).
   * Torakal ve torakolomber eğriliklerde rotasyon Cobb'un ~%55'i, lomberde ~%48'i civarındadır.
   */
  function getCoupledRotation(cobbDeg, regionType) {
    const ratio = regionType === 'lumbar' ? 0.48 : 0.56;
    return Math.round(clamp(cobbDeg * ratio, -45, 45));
  }

  /**
   * Nash-Moe pedikül rotasyon evresi (0..4) hesaplar.
   * Pedikülün gövde yarı genişliği içindeki pozisyonuna göre sınıflama.
   */
  function getNashMoeGrade(absAvrDeg) {
    if (absAvrDeg < 5) return { grade: '0', label: 'Evre 0 (Simetrik)' };
    if (absAvrDeg < 14) return { grade: 'I', label: 'Evre I (Hafif Kayma)' };
    if (absAvrDeg < 26) return { grade: 'II', label: 'Evre II (İç Yarıya Yakın)' };
    if (absAvrDeg < 36) return { grade: 'III', label: 'Evre III (Orta Hatta)' };
    return { grade: 'IV', label: 'Evre IV (Orta Hattı Aşmış)' };
  }

  /**
   * Tek bir eğrilik lobu için pürüzsüz koronal tilt ve rotasyon dağılımı.
   * uev..lev arasında toplam endplate açı farkı tam olarak cobbDeg'e eşit olacak şekilde
   * simetrik bir açı dağılımı (sinüzoidal eğim profili) üretir.
   */
  function evaluateCurveTilt(idx, uev, apex, lev, cobbDeg) {
    if (Math.abs(cobbDeg) < 0.05) return 0;
    const halfCobb = cobbDeg / 2;

    if (idx >= uev && idx <= apex) {
      const t = (apex - idx) / Math.max(1, apex - uev); // 0 at apex -> 1 at uev
      return halfCobb * Math.sin((t * Math.PI) / 2);
    }
    if (idx > apex && idx <= lev) {
      const t = (idx - apex) / Math.max(1, lev - apex); // 0 at apex -> 1 at lev
      return -halfCobb * Math.sin((t * Math.PI) / 2);
    }
    return 0;
  }

  /**
   * Apikal rotasyonun (AVR) UEV-LEV arasında çan eğrisi (cosine bell) şeklinde dağılımı.
   */
  function evaluateRotationBell(idx, uev, apex, lev, avrDeg) {
    if (Math.abs(avrDeg) < 0.05) return 0;
    if (idx < uev - 1 || idx > lev + 1) return 0;
    if (idx <= apex) {
      const span = Math.max(1, apex - (uev - 1));
      const t = clamp((idx - (uev - 1)) / span, 0, 1);
      return avrDeg * (0.5 - 0.5 * Math.cos(Math.PI * t));
    } else {
      const span = Math.max(1, (lev + 1) - apex);
      const t = clamp(((lev + 1) - idx) / span, 0, 1);
      return avrDeg * (0.5 - 0.5 * Math.cos(Math.PI * t));
    }
  }

  /**
   * Verilen kullanıcı parametreleriyle tam 3D omurga kinematiğini hesaplar.
   * @param {Object} params
   * @param {'thoracic'|'thoracolumbar'|'lumbar'|'double'} params.curveType
   * @param {number} params.cobb1 - Birincil eğrilik Cobb açısı (-70..+70)
   * @param {number} params.cobb2 - Çift eğrilikte lomber Cobb açısı (-70..+70)
   * @param {number} params.avr1  - Birincil apex rotasyonu (-45..+45)
   * @param {number} params.avr2  - Çift eğrilikte lomber apex rotasyonu (-45..+45)
   * @param {number} params.sideShift - Side-Shift gövde kayması (-100..+100 %)
   */
  function computeSpineState(params) {
    const profile = CURVE_PROFILES[params.curveType] || CURVE_PROFILES.thoracic;
    const cobb1 = clamp(params.cobb1 || 0, -70, 70);
    const cobb2 = profile.hasSecondary ? clamp(params.cobb2 || 0, -70, 70) : 0;
    const avr1 = clamp(params.avr1 || 0, -45, 45);
    const avr2 = profile.hasSecondary ? clamp(params.avr2 || 0, -45, 45) : 0;
    const shiftPct = clamp(params.sideShift || 0, -100, 100);

    // Side-shift aktif uygulandığında (hastanın gövdesini konkavite yönüne kaydırması)
    // den Boer 1999 & Side-Shift el kitabı s. 5, 9: esnek eğriliklerde dinamik Cobb redüksiyonu oluşur.
    // Biz kullanıcının seçtiği Cobb'u koruyup side-shift'in gövde kayması (translation) +
    // kompensatuar omurga açılanması üzerindeki etkisini net gösteriyoruz:
    // shiftPx: pelvise göre toraksın koronal kayması (mm cinsinden)
    const shiftMm = (shiftPct / 100) * 44;

    const tiltZDeg = new Array(SEGMENTS.length).fill(0);
    const rotYDeg = new Array(SEGMENTS.length).fill(0);
    const tiltXDeg = new Array(SEGMENTS.length).fill(0);

    // Pelvis yan kayması / Prominent Hip (Schroth s. 10)
    // T-Tipi eğriliklerde pelvis genellikle karşı tarafa (L-tarafına) kayar; L-tipinde T-tarafına kayar.
    let pelvisShiftX = 0;
    let pelvisTiltDeg = 0;
    if (profile.id === 'thoracic') {
      pelvisShiftX = -cobb1 * 0.22; // T sağda ise pelvis sola kayar (Prominent Hip L-side)
      pelvisTiltDeg = cobb1 * 0.04;
    } else if (profile.id === 'lumbar' || profile.id === 'thoracolumbar') {
      pelvisShiftX = -cobb1 * 0.26; // Lomber konveksite sola ise pelvis sağa kayar
      pelvisTiltDeg = -cobb1 * 0.09; // İliak krest farkı
    } else {
      pelvisShiftX = -cobb2 * 0.2;
      pelvisTiltDeg = -cobb2 * 0.06;
    }

    // 1. Koronal Tilt Hesaplama (UEV..LEV arası + kompensatuar sonlanmalar)
    for (let i = 0; i < SEGMENTS.length; i++) {
      let tz = 0;
      let ry = 0;

      if (profile.id === 'double') {
        // Çift Eğrilik (Torakal + Lomber)
        // İki eğri birleştiğinde ortak geçiş noktası (TP = T11) açıları pürüzsüz dengelenir
        const hasBoth = Math.abs(cobb1) > 1 && Math.abs(cobb2) > 1;
        if (hasBoth) {
          const blend = clamp(Math.min(Math.abs(cobb1), Math.abs(cobb2)) / 12, 0, 1);
          const tzTpDual = (-cobb1 + cobb2) * 0.25;
          const tzTpSingle = Math.abs(cobb1) >= Math.abs(cobb2) ? -cobb1 * 0.5 : cobb2 * 0.5;
          const tzTp = tzTpSingle * (1 - blend) + tzTpDual * blend;
          const tzUev1 = tzTp + cobb1;
          const tzLev2 = tzTp - cobb2;

          if (i < profile.uev) {
            const t = i / profile.uev;
            tz = tzUev1 * (2 * t - 1) * 0.45 + tzUev1 * 0.55 * t;
          } else if (i <= profile.lev) {
            const t = (i - profile.uev) / (profile.lev - profile.uev); // 0..1
            tz = tzUev1 + (tzTp - tzUev1) * (0.5 - 0.5 * Math.cos(Math.PI * t));
          } else {
            const t = (i - profile.uev2) / (profile.lev2 - profile.uev2); // 0..1
            tz = tzTp + (tzLev2 - tzTp) * (0.5 - 0.5 * Math.cos(Math.PI * t));
          }
        } else {
          // Tek eğrilik aktifse (biri 0° iken)
          tz += evaluateCurveTilt(i, profile.uev, profile.apex, profile.lev, cobb1);
          tz += evaluateCurveTilt(i, profile.uev2, profile.apex2, profile.lev2, cobb2);
          if (i < profile.uev && Math.abs(cobb1) > 1) {
            const uevTilt = cobb1 * 0.5;
            const t = i / profile.uev;
            tz = uevTilt * (2 * t - 1) * 0.5 + uevTilt * 0.5 * t;
          }
          if (i > profile.lev && Math.abs(cobb2) < 1) {
            const levTilt = -cobb1 * 0.5;
            const t = (17 - i) / (17 - profile.lev);
            tz = levTilt * Math.pow(t, 1.2);
          }
        }

        ry += evaluateRotationBell(i, profile.uev, profile.apex, profile.lev, avr1);
        ry += evaluateRotationBell(i, profile.uev2, profile.apex2, profile.lev2, avr2);
      } else {
        // Tek Majör Eğrilik (Torakal, Torakolomber veya Lomber)
        tz += evaluateCurveTilt(i, profile.uev, profile.apex, profile.lev, cobb1);

        // Üst kompansasyon (C7..UEV arası): Başın dik kalması için omuz bloğu (S) karşı yönde dengeler
        if (i < profile.uev) {
          const uevTilt = evaluateCurveTilt(profile.uev, profile.uev, profile.apex, profile.lev, cobb1);
          const t = i / Math.max(1, profile.uev); // 0 at C7 -> 1 at UEV
          tz = uevTilt * (2 * t - 1) * 0.55 + uevTilt * 0.45 * t;
        }

        // Alt kompansasyon (LEV..L5 arası)
        if (i > profile.lev) {
          const levTilt = evaluateCurveTilt(profile.lev, profile.uev, profile.apex, profile.lev, cobb1);
          const span = Math.max(1, 17 - profile.lev);
          const t = (17 - i) / span; // 1 near LEV -> 0 at L5
          tz = levTilt * Math.pow(t, 1.2);
        }

        ry += evaluateRotationBell(i, profile.uev, profile.apex, profile.lev, avr1);
      }

      // Side-shift gövde kayması lomber/alt torakal segmentlerde ekstra lateral kayma & kompansasyon yaratır
      const shiftFactor = Math.exp(-Math.pow((i - 12) / 5.2, 2));
      tz += (shiftPct / 100) * -9.5 * shiftFactor;

      // 2. Sagittal Profil (Fizyolojik Kifoz / Lordoz + Skolyotik Hipokifoz/Hipolordoz)
      let tx = 0;
      if (i <= 12) {
        const tMid = 6.2;
        tx = (tMid - i) * 2.7;
      } else {
        const lMid = 14.8;
        tx = -(lMid - i) * 4.8;
      }

      // Skolyoz patomekanizması (Schroth s. 6, 15, 16): Torakal eğrilikte torakal hipokifoz (flat back)
      const thoracicSeverity = Math.min(1, (Math.abs(cobb1) + Math.abs(avr1)) / 85);
      if (profile.id === 'thoracic' || profile.id === 'double') {
        if (i >= 3 && i <= 11) {
          tx *= (1 - 0.58 * thoracicSeverity);
        }
      }
      // Lomber eğrilikte lomber hipolordoz
      const lumbarSeverity = profile.id === 'double'
        ? Math.min(1, Math.abs(cobb2) / 65)
        : (profile.id === 'lumbar' || profile.id === 'thoracolumbar' ? Math.min(1, Math.abs(cobb1) / 65) : 0);
      if (i >= 12 && i <= 16) {
        tx *= (1 - 0.45 * lumbarSeverity);
      }

      tiltZDeg[i] = tz;
      rotYDeg[i] = ry;
      tiltXDeg[i] = tx;
    }

    // 3. İleri Kinematik (S1/L5'ten C7'ye doğru merkez koordinatları entegre et)
    const nodes = new Array(SEGMENTS.length);
    let curX = pelvisShiftX;
    let curY = 22; // S1 üst platosunun merkezinden başlangıç (pelvis merkez y=0)
    let curZ = 0;

    // L5 -> C7 sırayla yerleşim
    for (let i = SEGMENTS.length - 1; i >= 0; i--) {
      const seg = SEGMENTS[i];
      const tz = deg2rad(tiltZDeg[i]);
      const tx = deg2rad(tiltXDeg[i]);

      const dx = -Math.sin(tz) * seg.h;
      const dy = Math.cos(tz) * Math.cos(tx) * seg.h;
      const dz = Math.sin(tx) * seg.h;

      const midX = curX + dx * 0.5;
      const midY = curY + dy * 0.5;
      const midZ = curZ + dz * 0.5;

      // Side-shift global gövde translasyonu (L4'ten yukarı doğru yumuşakça gövdeyi kaydırır)
      const heightRatio = clamp((SEGMENTS.length - 1 - i) / 11, 0, 1);
      const smoothShift = shiftMm * (0.5 - 0.5 * Math.cos(Math.PI * heightRatio));

      // Kama deformitesi (Apikal vertebra ve disk kama oranı, konkav taraf daralır)
      const nextTz = i > 0 ? tiltZDeg[i - 1] : tiltZDeg[i];
      const prevTz = i < SEGMENTS.length - 1 ? tiltZDeg[i + 1] : tiltZDeg[i];
      const wedgeDeg = (nextTz - prevTz) * 0.45;

      nodes[i] = {
        index: i,
        ...seg,
        x: midX + smoothShift,
        y: midY,
        z: midZ,
        tiltZ: tiltZDeg[i],
        tiltX: tiltXDeg[i],
        rotY: rotYDeg[i],
        wedgeDeg,
        isApex1: i === profile.apex,
        isUev1: i === profile.uev,
        isLev1: i === profile.lev,
        isApex2: profile.hasSecondary && i === profile.apex2,
        isUev2: profile.hasSecondary && i === profile.uev2,
        isLev2: profile.hasSecondary && i === profile.lev2
      };

      curX += dx;
      curY += dy;
      curZ += dz;
    }

    // C7 çekül hattı (C7 plumb line) vs CSVL (Sacrum X = pelvisShiftX) koronal denge (cm)
    // Ölçek: modelde 10 birim ≈ 1 cm (yaklaşık anatomik oran: L5 genişliği 51 birim ≈ 5.1 cm)
    const c7Node = nodes[0];
    const csvlX = pelvisShiftX;
    const coronalBalanceMm = (c7Node.x - csvlX); // 1 birim ≈ 1 mm! (T8 w=34mm, L5 w=51mm, omurga boyu ~460mm)
    const coronalBalanceCm = coronalBalanceMm / 10;

    // Klinik Metrikler & Etiketler
    const absCobb1 = Math.abs(cobb1);
    const absCobb2 = Math.abs(cobb2);
    const maxCobb = Math.max(absCobb1, absCobb2);
    const activeApexNode = nodes[profile.apex];
    const activeAvr = Math.abs(avr1);
    const nashMoe = getNashMoeGrade(activeAvr);

    // Tahmini Scoliometer ATR (Bunnel: yaklaşık AVR * 0.55 - 0.65 arası)
    const estimatedAtr = (activeAvr * 0.58).toFixed(1);

    // Baskın konveksite tarafı & Schroth Kodlaması
    const schrothInfo = buildSchrothAndSideShiftClassification(profile, cobb1, cobb2, avr1, avr2, shiftPct, coronalBalanceCm);

    return {
      profile,
      nodes,
      cobb1,
      cobb2,
      avr1,
      avr2,
      shiftPct,
      shiftMm,
      pelvisShiftX,
      pelvisTiltDeg,
      csvlX,
      c7X: c7Node.x,
      coronalBalanceCm,
      maxCobb,
      nashMoe,
      estimatedAtr,
      activeApexNode,
      ...schrothInfo
    };
  }

  function buildSchrothAndSideShiftClassification(profile, cobb1, cobb2, avr1, avr2, shiftPct, balanceCm) {
    const abs1 = Math.abs(cobb1);
    const abs2 = Math.abs(cobb2);
    const maxCobb = Math.max(abs1, abs2);

    // SOSORT Şiddet Sınıflaması (Handout / El Kitabı s. 11)
    let severityLabel = 'Fizyolojik / Nötr (<10°)';
    let severityClass = 'risk-low';
    let sosortAdvice = 'Cobb < 10° skolyoz olarak tanı almaz (SRS kriteri). Postüral farkındalık ve simetrik gövde dengesi takibi yeterlidir.';

    if (maxCobb >= 10 && maxCobb < 25) {
      severityLabel = 'Hafif Skolyoz (10–24°)';
      severityClass = 'risk-low';
      sosortAdvice = 'Gözlem + Skolyoza Özel Fizyoterapi Egzersizleri (PSSE: Schroth / Side-Shift) ile büyüme atağında ilerlemenin önlenmesi önerilir.';
    } else if (maxCobb >= 25 && maxCobb < 45) {
      severityLabel = 'Orta Skolyoz (25–44°)';
      severityClass = '';
      sosortAdvice = 'Büyüme potansiyeli varsa yüksek standartlı korse + korse içi/dışı yoğun PSSE (Schroth 3D düzeltme ve Side-Shift) endikedir. >30° olgunlukta ilerleme riski artar.';
    } else if (maxCobb >= 45) {
      severityLabel = 'İleri Skolyoz (≥45–50°)';
      severityClass = 'risk-high';
      sosortAdvice = 'Erişkinlikte progresyon riski yüksektir (>50° kesin kabul edilir). Yoğun PSSE, korse ve/veya ortopedik cerrahi konsültasyonu multidisipliner olarak değerlendirilir.';
    }

    // Schroth Body Block Kodlaması (T ri HS le, T ri LS le, L le T ri S le, L le H ri KT...)
    let schrothCode = 'Nötr Simetrik';
    let tSide = 'Yok';
    let lSide = 'Yok';
    let correctionSteps = [];

    if (maxCobb < 5) {
      schrothCode = 'Simetrik Postür';
      tSide = 'Nötr';
      lSide = 'Nötr';
      correctionSteps = [
        'Pelvik 1. ve 2. düzeltme (Basic Tension) ile nötr lumbosakral stabilizasyon.',
        'Aksiyal oto-elongasyon ve simetrik omuz traksiyonu (ST).'
      ];
    } else if (profile.id === 'thoracic') {
      const dirT = cobb1 >= 0 ? 'ri' : 'le';
      const oppT = cobb1 >= 0 ? 'le' : 'ri';
      tSide = cobb1 >= 0 ? 'Sağ (T-tarafı)' : 'Sol (T-tarafı)';
      lSide = cobb1 >= 0 ? 'Sol (L-tarafı / Weak Side)' : 'Sağ (L-tarafı / Weak Side)';
      schrothCode = `T ${dirT} HS ${oppT}`;
      correctionSteps = [
        `Schroth: Pelvis nötr + T-tarafı (${cobb1 >= 0 ? 'Sağ' : 'Sol'}) kostal kambura ventro-kraniyal-medial derotasyon; L-tarafı (${cobb1 >= 0 ? 'Sol' : 'Sağ'}) Weak Side'a doğru yana-geriye-yukarı düzeltici solunum.`,
        `Side-Shift: Gövdeyi pelvis üzerinde konkaviteye (${cobb1 >= 0 ? 'Sola' : 'Sağa'}) doğru orta hattın ötesine (aşırı düzeltme / Type 1) kaydır.`
      ];
    } else if (profile.id === 'thoracolumbar') {
      const dirTL = cobb1 >= 0 ? 'ri' : 'le';
      const oppTL = cobb1 >= 0 ? 'le' : 'ri';
      tSide = cobb1 >= 0 ? 'Sağ (T/TL Konveks)' : 'Sol (T/TL Konveks)';
      lSide = cobb1 >= 0 ? 'Sol (Konkav)' : 'Sağ (Konkav)';
      schrothCode = `TL ${dirTL} H ${oppTL} S ${oppTL}`;
      correctionSteps = [
        `Schroth: T12–L1 bileşkesinde relordozasyon (Basic Tension); konveks tarafta (${cobb1 >= 0 ? 'Sağ' : 'Sol'}) aktif karşı-fleksiyon ve öne-yukarı derotasyon.`,
        `Side-Shift: Pelvik shift-tuck sonrası alt göğüs kafesini ${cobb1 >= 0 ? 'sola' : 'sağa'} kaydırarak T12–L1 disklerini yataylaştır (oblique stack).`
      ];
    } else if (profile.id === 'lumbar') {
      const dirL = cobb1 >= 0 ? 'ri' : 'le';
      const oppL = cobb1 >= 0 ? 'le' : 'ri';
      lSide = cobb1 >= 0 ? 'Sağ (L-tarafı / Lomber Kambur)' : 'Sol (L-tarafı / Lomber Kambur)';
      tSide = cobb1 >= 0 ? 'Sol (T-tarafı / Weak Point)' : 'Sağ (T-tarafı / Weak Point)';
      schrothCode = `L ${dirL} H ${oppL} KT`;
      correctionSteps = [
        `Schroth: 5. pelvik düzeltme (${cobb1 >= 0 ? 'Sol' : 'Sağ'} T-tarafı pelvisi düşür / ${cobb1 >= 0 ? 'Sağ' : 'Sol'} L-tarafı yükselt) + 4. pelvik düzeltme + Psoas sinerjisi ile lomber derotasyon.`,
        `Side-Shift: Pelvik hitch ile birlikte gövde dengesini koruyarak lomber konveksiteyi orta hatta hizala.`
      ];
    } else {
      // Double major
      const dirT = cobb1 >= 0 ? 'ri' : 'le';
      const dirL = cobb2 >= 0 ? 'ri' : 'le';
      const dirS = cobb1 >= 0 ? 'le' : 'ri';
      const majorIsT = abs1 >= abs2;
      tSide = cobb1 >= 0 ? 'Sağ (Torakal Konveks)' : 'Sol (Torakal Konveks)';
      lSide = cobb2 >= 0 ? 'Sağ (Lomber Konveks)' : 'Sol (Lomber Konveks)';
      schrothCode = majorIsT ? `T ${dirT} L ${dirL} S ${dirS}` : `L ${dirL} T ${dirT} S ${dirS}`;
      correctionSteps = [
        `Schroth Çift Eğrilik: Önce majör eğriyi hedefle (${majorIsT ? 'Torakal' : 'Lomber'}). Omuz Counter-Traction (SCT) ile torakal konveksiteyi ${cobb1 >= 0 ? 'sola' : 'sağa'} it, eş zamanlı 4./5. pelvik düzeltme ile lomber kamburu öne-merkeze derote et.`,
        `Side-Shift: Pelvis stabilizasyonu ("shift-tuck") ile gövdeyi C7–CSVL çekül hattına dengele ve ikincil eğriyi artırmadan majör apeksi düzelt.`
      ];
    }

    // Side-Shift Mobilite / Denge yorumu
    let shiftStatus = 'Habitüel Duruş (Nötr Kaydırma)';
    const absShift = Math.abs(shiftPct);
    if (absShift >= 5) {
      // Hareket konkaviteye doğru mu konveksiteye doğru mu?
      const primarySign = profile.id === 'double' && abs2 > abs1 ? cobb2 : cobb1;
      const towardConcavity = (primarySign > 0 && shiftPct < 0) || (primarySign < 0 && shiftPct > 0);
      if (towardConcavity) {
        shiftStatus = absShift > 55
          ? 'Tip 1: Aşırı Düzeltme (Overcorrection — Orta Hattı Geçen Kayma)'
          : 'Tip 2: Orta Hatta Düzeltme (Plumbline Doğrultma)';
      } else {
        shiftStatus = 'Uyarı: Konveksite Tarafına Kayma (Eğriliği Artırıcı Yön)';
      }
    }

    const balanceNote = Math.abs(balanceCm) >= 2.0
      ? `${Math.abs(balanceCm).toFixed(1)} cm (Koronal Dengesizlik ≥ 2 cm)`
      : `${Math.abs(balanceCm).toFixed(1)} cm (Dengeli < 2 cm)`;

    return {
      severityLabel,
      severityClass,
      sosortAdvice,
      schrothCode,
      tSide,
      lSide,
      correctionSteps,
      shiftStatus,
      balanceNote
    };
  }

  global.ScoliosisBiomech = {
    SEGMENTS,
    CURVE_PROFILES,
    computeSpineState,
    getCoupledRotation,
    getNashMoeGrade,
    deg2rad,
    rad2deg
  };
})(window);
