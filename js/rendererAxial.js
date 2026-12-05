/**
 * rendererAxial.js
 * Apikal Vertebra Transvers (Aksiyal) Kesit Çizim Motoru.
 * Schroth El Kitabı s. 13c ve Side-Shift Gün 3 aksiyal MR/BT kesitlerine uygun olarak:
 * - Vertebra gövdesi rotasyonu
 * - Pedikül, transvers ve spinöz çıkıntı sapması
 * - Kostal kambur (Rib Hump), Weak Side, Ventral Prominence, Ventral Flat Zone
 * - Derotasyon & Rekyphozation / Relordozation vektörleri
 */

(function (global) {
  'use strict';

  const { deg2rad } = global.ScoliosisBiomech;

  class AxialRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.viewMode = 'anatomical';
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(100, Math.floor(rect.width * dpr));
      const h = Math.max(100, Math.floor(rect.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      return { width: rect.width, height: rect.height, dpr };
    }

    render(state) {
      const { width, height, dpr } = this.resize();
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const isXray = this.viewMode === 'xray';
      const apex = state.activeApexNode;
      const avr = state.avr1;
      const cobb = state.cobb1;
      const isThoracic = state.profile.id === 'thoracic' || state.profile.id === 'double';
      const isTL = state.profile.id === 'thoracolumbar';

      // Arka plan
      ctx.fillStyle = isXray ? '#04080e' : '#09101d';
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.52;
      const scale = Math.min(width / 320, height / 215);

      // Eksen Rehberleri (Anterior / Posterior / Sol / Sağ)
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, 18); ctx.lineTo(cx, height - 18);
      ctx.moveTo(20, cy); ctx.lineTo(width - 20, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '600 9.5px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.textAlign = 'center';
      ctx.fillText('ANTERİOR (Ön)', cx, 13);
      ctx.fillText('POSTERİOR (Sırt)', cx, height - 6);
      ctx.textAlign = 'left';
      ctx.fillText('SOL', 8, cy - 5);
      ctx.textAlign = 'right';
      ctx.fillText('SAĞ', width - 8, cy - 5);
      ctx.restore();

      // Gövde / Kaburga Kafesi Transvers Konturu
      const shiftPx = (apex.x - state.csvlX) * 0.55 * scale;
      const trunkRx = (isThoracic ? 105 : isTL ? 98 : 92) * scale;
      const trunkRy = (isThoracic ? 72 : 64) * scale;
      const rotRad = deg2rad(avr);

      // Gövde dış yumuşak doku & kaburga kafesi deformasyonu
      ctx.save();
      ctx.translate(cx + shiftPx, cy);

      const pts = [];
      const steps = 64;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        // ang=0 sağ, PI/2 posterior (ekranda +Y aşağı), PI sol, -PI/2 anterior (ekranda -Y yukarı)
        let rx = Math.cos(ang) * trunkRx;
        let ry = Math.sin(ang) * trunkRy;

        // Aksiyal rotasyonun göğüs kafesi / bel kütlesi üzerindeki diyagonal torsiyonel etkisi:
        // avr > 0 (Sağ rotasyon) -> Sağ-Posterior (+X, +Y) dışa şişer (Rib Hump / Lomber Kambur),
        // Sol-Posterior (-X, +Y) içeri çöker (Weak Side), Sol-Anterior (-X, -Y) öne çıkar (Ventral Prominence).
        const diagFactor = Math.sin(2 * ang); // +1 at (+X,+Y) & (-X,-Y); -1 at (-X,+Y) & (+X,-Y)
        const deform = 1 + (avr / 45) * 0.23 * diagFactor;
        rx *= deform;
        ry *= deform;

        // Posterior kostal kambur çıkıntısı (T8/T12 için belirgin)
        if (Math.sin(ang) > 0.15) {
          const postSide = Math.cos(ang); // + sağ, - sol
          const hump = (isThoracic || isTL ? 14 : 9) * scale * (avr / 35) * postSide * Math.sin(ang);
          ry += hump;
        }
        pts.push({ x: rx, y: ry });
      }

      // Gövde kesiti dolgu
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();

      if (isXray) {
        // CT / MRI Aksiyal Kesit görünümü
        ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(226, 238, 250, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Torakal veya Torakolomber ise iç kaburga yayı & akciğer boşlukları çiz
      if (isThoracic || isTL) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x * 0.88, pts[0].y * 0.86);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x * 0.88, pts[i].y * 0.86);
        }
        ctx.closePath();
        ctx.strokeStyle = isXray ? 'rgba(255, 255, 255, 0.45)' : 'rgba(227, 213, 184, 0.65)';
        ctx.lineWidth = 3.2 * scale;
        ctx.setLineDash([12 * scale, 4 * scale]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Sternum ön plakta küçük eliptik kesit
        const stX = -Math.sin(rotRad * 0.3) * 14 * scale;
        const stY = -trunkRy * 0.88;
        ctx.beginPath();
        ctx.ellipse(stX, stY, 12 * scale, 4.5 * scale, rotRad * 0.25, 0, Math.PI * 2);
        ctx.fillStyle = isXray ? 'rgba(255, 255, 255, 0.65)' : '#dfd0b3';
        ctx.fill();
      }

      // Apikal Vertebra Çizimi (Tam merkezde rotasyon açısıyla döner!)
      // avr > 0 (Sağ Konveks) -> vertebra gövdesi (anterior, -Y) sağa (+X),
      // spinöz çıkıntı (posterior, +Y) konkav tarafa yani SOLA (-X) döner.
      // Canvas +Y aşağı olduğu için pozitif rotate(+rotRad) saat yönünde döndürerek
      // üstteki gövdeyi sağa (+X), alttaki spinöz çıkıntıyı sola (-X) taşır!
      ctx.save();
      ctx.translate(0, 14 * scale);
      ctx.rotate(rotRad);

      const vW = (isThoracic ? 24 : 29) * scale;
      const vD = (isThoracic ? 20 : 23) * scale;

      // Vertebra gövdesi (böbrek/fasulye kesitli korpus)
      ctx.beginPath();
      ctx.ellipse(0, -vD * 0.65, vW * 0.82, vD * 0.68, 0, 0, Math.PI * 2);
      ctx.fillStyle = isXray ? 'rgba(235, 245, 255, 0.34)' : '#e7d8bc';
      ctx.fill();
      ctx.strokeStyle = isXray ? 'rgba(255, 255, 255, 0.88)' : '#7c6244';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Pediküller & Transvers Çıkıntılar & Lamina
      ctx.beginPath();
      // Sol pedikül + transvers
      ctx.moveTo(-vW * 0.58, -vD * 0.15);
      ctx.lineTo(-vW * 0.65, vD * 0.45);
      ctx.lineTo(-vW * 1.45, vD * 0.32);
      ctx.lineTo(-vW * 1.45, vD * 0.58);
      ctx.lineTo(-vW * 0.60, vD * 0.72);
      // Spinöz çıkıntı
      ctx.lineTo(-4 * scale, vD * 0.92);
      ctx.lineTo(-3 * scale, vD * 1.95);
      ctx.lineTo(3 * scale, vD * 1.95);
      ctx.lineTo(4 * scale, vD * 0.92);
      // Sağ lamina + transvers + pedikül
      ctx.lineTo(vW * 0.60, vD * 0.72);
      ctx.lineTo(vW * 1.45, vD * 0.58);
      ctx.lineTo(vW * 1.45, vD * 0.32);
      ctx.lineTo(vW * 0.65, vD * 0.45);
      ctx.lineTo(vW * 0.58, -vD * 0.15);
      ctx.closePath();

      ctx.fillStyle = isXray ? 'rgba(225, 238, 252, 0.28)' : '#dcc9a5';
      ctx.fill();
      ctx.strokeStyle = isXray ? 'rgba(255, 255, 255, 0.85)' : '#7c6244';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Spinal Kanal (Vertebral Foramen)
      ctx.beginPath();
      ctx.ellipse(0, vD * 0.38, vW * 0.34, vD * 0.30, 0, 0, Math.PI * 2);
      ctx.fillStyle = isXray ? '#04080e' : '#131e33';
      ctx.fill();
      ctx.strokeStyle = isXray ? 'rgba(255, 255, 255, 0.7)' : '#6e573b';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Vertebra merkez aksı çizgisi (Rotasyon açısı göstergesi)
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, -vD * 1.35);
      ctx.lineTo(0, vD * 2.1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Etiketler ve Düzeltici Derotasyon Okları (Schroth 13c)
      if (Math.abs(avr) >= 4) {
        const s = avr >= 0 ? 1 : -1;
        ctx.font = 'bold 9.5px system-ui, sans-serif';

        // Rib Hump / Lomber Prominence
        ctx.fillStyle = '#f472b6';
        ctx.textAlign = s > 0 ? 'left' : 'right';
        const humpText = (isThoracic || isTL) ? 'Rib Hump' : 'Lomber Kambur';
        ctx.fillText(humpText, s * 54 * scale, trunkRy + 8);

        // Weak Side / Weak Point
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = s > 0 ? 'right' : 'left';
        const weakText = (isThoracic || isTL) ? 'Weak Side' : 'Weak Point';
        ctx.fillText(weakText, -s * 54 * scale, trunkRy + 8);

        if (isThoracic || isTL) {
          ctx.fillStyle = '#fbbf24';
          ctx.textAlign = s > 0 ? 'right' : 'left';
          ctx.fillText('Ventral Prominence', -s * 48 * scale, -trunkRy - 4);
        }

        // Derotasyon yönü oku (Rib Hump öne itilir)
        ctx.strokeStyle = '#34d399';
        ctx.fillStyle = '#34d399';
        ctx.lineWidth = 2;
        const ax = s * trunkRx * 0.72;
        const ay1 = trunkRy * 0.95;
        const ay2 = trunkRy * 0.45;
        ctx.beginPath();
        ctx.moveTo(ax, ay1);
        ctx.lineTo(ax - s * 10 * scale, ay2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax - s * 10 * scale, ay2, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      ctx.restore();
    }
  }

  global.AxialRenderer = AxialRenderer;
})(window);
