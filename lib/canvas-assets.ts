'use client';

import {
  DISCIPLINARY_LABELS,
  VERIFICATION_LABELS,
  type DriverPublic,
} from './types';
import { buildVerificationUrl, formatShortDate } from './validation';

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function downloadDigitalIdCardPNG(driver: DriverPublic): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { default: QRCode } = await import('qrcode');
  const verifyUrl = buildVerificationUrl(driver.id);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 340,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  // Base background
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top amber header
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, 0, canvas.width, 118);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText('TOLITECNO', 48, 76);

  ctx.font = '600 22px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('CARNET DIGITAL DE CONDUCTOR', 1032, 70);
  ctx.textAlign = 'left';

  // Subtle accent line
  ctx.fillStyle = '#334155';
  ctx.fillRect(48, 150, 984, 1);

  // Driver info
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(driver.fullName.slice(0, 28), 48, 224);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 26px system-ui, sans-serif';
  ctx.fillText(`${driver.vehicleBrand} ${driver.vehicleModel} · ${driver.vehicleYear}`, 48, 272);
  ctx.fillText(`${driver.company}`, 48, 312);

  // Plate box
  ctx.fillStyle = '#F59E0B';
  drawRoundedRect(ctx, 48, 354, 290, 96, 14);
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 48px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(driver.plate, 193, 418);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(`Interno #${driver.internalNumber}`, 368, 394);
  ctx.fillStyle = driver.verificationStatus === 'verificado' ? '#4ADE80' : '#FBBF24';
  ctx.fillText(VERIFICATION_LABELS[driver.verificationStatus].toUpperCase(), 368, 434);

  // Footer info
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 22px system-ui, sans-serif';
  ctx.fillText(`Código: ${driver.driverCode}`, 48, 520);
  ctx.fillText(`Antecedentes: ${DISCIPLINARY_LABELS[driver.disciplinaryStatus]}`, 48, 558);
  ctx.fillText(
    `Licencia: ${formatShortDate(driver.licenseExpiry)}  ·  SOAT: ${formatShortDate(driver.soatExpiry)}`,
    48,
    598
  );
  ctx.fillText('Verificación oficial: info@tolitecno.com', 48, 636);

  // QR Frame
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 706, 188, 326, 326, 18);
  ctx.fill();

  const qrImg = new Image();
  qrImg.src = qrDataUrl;
  await new Promise((resolve) => {
    qrImg.onload = resolve;
  });
  ctx.drawImage(qrImg, 722, 204, 294, 294);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Escanea para verificar', 869, 552);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 18px system-ui, sans-serif';
  ctx.fillText('y registrar tu viaje', 869, 580);

  triggerDownload(canvas.toDataURL('image/png'), `TOLITECNO_Carnet_${driver.plate}.png`);
}

export async function downloadDoorStickerPNG(driver: DriverPublic): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { default: QRCode } = await import('qrcode');
  const verifyUrl = buildVerificationUrl(driver.id);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 560,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  // Yellow taxi base
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Heavy border
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 22;
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

  // Header band
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(28, 28, canvas.width - 56, 186);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillText('TOLITECNO', canvas.width / 2, 130);

  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('CONDUCTOR Y VEHÍCULO VERIFICADO', canvas.width / 2, 182);

  // QR Box
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 180, 266, 600, 600, 26);
  ctx.fill();

  const qrImg = new Image();
  qrImg.src = qrDataUrl;
  await new Promise((resolve) => {
    qrImg.onload = resolve;
  });
  ctx.drawImage(qrImg, 210, 296, 540, 540);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText('ESCANEA ANTES DE ABORDAR', canvas.width / 2, 936);

  ctx.font = '500 28px system-ui, sans-serif';
  ctx.fillText('Consulta documentos, antecedentes y hora de salida', canvas.width / 2, 982);

  // Plate bar
  ctx.fillStyle = '#0F172A';
  drawRoundedRect(ctx, 108, 1022, 744, 118, 18);
  ctx.fill();

  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 64px monospace';
  ctx.fillText(`${driver.plate} · #${driver.internalNumber}`, canvas.width / 2, 1104);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 32px system-ui, sans-serif';
  ctx.fillText(`${driver.fullName}`, canvas.width / 2, 1186);

  ctx.font = '500 24px system-ui, sans-serif';
  ctx.fillText(`${driver.driverCode} · info@tolitecno.com`, canvas.width / 2, 1222);

  triggerDownload(
    canvas.toDataURL('image/png'),
    `TOLITECNO_Calcomania_Puerta_${driver.plate}.png`
  );
}
