'use client';

import type { jsPDF as JsPDFType } from 'jspdf';
import {
  DISCIPLINARY_LABELS,
  RIDE_STATUS_LABELS,
  VERIFICATION_LABELS,
  type DriverPrivate,
  type DriverPublic,
  type RideRecord,
} from './types';
import { buildVerificationUrl, formatCOP, formatShortDate } from './validation';

const AMBER = [217, 119, 6] as const;
const SLATE_900 = [15, 23, 42] as const;
const SLATE_600 = [71, 85, 105] as const;
const EMERALD = [22, 163, 74] as const;

async function loadPdfDeps() {
  const [{ default: jsPDF }, { default: autoTable }, { default: QRCode }] =
    await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
      import('qrcode'),
    ]);
  return { jsPDF, autoTable, QRCode };
}

function drawBrandHeader(doc: JsPDFType, subtitle: string) {
  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 30, 'F');
  doc.setFillColor(...AMBER);
  doc.rect(0, 30, doc.internal.pageSize.getWidth(), 2.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('TOLITECNO', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  doc.text(subtitle, 14, 23);

  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  const dateStr = new Date().toLocaleString('es-CO');
  doc.text(`Generado: ${dateStr}`, doc.internal.pageSize.getWidth() - 14, 15, {
    align: 'right',
  });
  doc.text('info@tolitecno.com', doc.internal.pageSize.getWidth() - 14, 22, {
    align: 'right',
  });
}

export async function downloadDriverRegistrationPDF(
  driver: DriverPublic,
  privateData?: Partial<DriverPrivate>
): Promise<void> {
  const { jsPDF, autoTable, QRCode } = await loadPdfDeps();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawBrandHeader(doc, 'Reporte Oficial de Registro de Conductor y Vehículo');

  const verifyUrl = buildVerificationUrl(driver.id);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(driver.fullName, 14, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_600);
  doc.text(
    `Código: ${driver.driverCode}  ·  Placa: ${driver.plate}  ·  Interno: #${driver.internalNumber}`,
    14,
    51
  );

  if (driver.verificationStatus === 'verificado') {
    doc.setTextColor(EMERALD[0], EMERALD[1], EMERALD[2]);
  } else {
    doc.setTextColor(AMBER[0], AMBER[1], AMBER[2]);
  }
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Estado: ${VERIFICATION_LABELS[driver.verificationStatus]}  ·  Antecedentes: ${DISCIPLINARY_LABELS[driver.disciplinaryStatus]}`,
    14,
    58
  );

  doc.addImage(qrDataUrl, 'PNG', 162, 37, 34, 34);
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_600);
  doc.setFont('helvetica', 'normal');
  doc.text('Verificación QR', 179, 74.5, { align: 'center' });

  autoTable(doc, {
    startY: 79,
    head: [['Datos del Conductor', 'Información']],
    body: [
      ['Nombre completo', driver.fullName],
      ['Documento / Cédula', privateData?.documentId || 'Reservado (solo admin)'],
      ['Teléfono / WhatsApp', privateData?.phone || 'Reservado (solo admin)'],
      ['Correo electrónico', privateData?.email || 'Reservado (solo admin)'],
      ['Dirección', privateData?.address || 'Reservado (solo admin)'],
      ['Contacto de emergencia', privateData?.emergencyContact || '—'],
    ],
    headStyles: { fillColor: [...SLATE_900] },
    styles: { fontSize: 9.5, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62 } },
  });

  const yAfterDriver =
    (doc as JsPDFType & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 130;

  autoTable(doc, {
    startY: yAfterDriver + 6,
    head: [['Datos del Vehículo', 'Información']],
    body: [
      ['Placa', driver.plate],
      ['Número interno', `#${driver.internalNumber}`],
      ['Marca y línea', `${driver.vehicleBrand} ${driver.vehicleModel}`],
      ['Modelo (año)', String(driver.vehicleYear)],
      ['Color', driver.vehicleColor],
      ['Empresa afiliada', driver.company],
    ],
    headStyles: { fillColor: [...SLATE_900] },
    styles: { fontSize: 9.5, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62 } },
  });

  const yAfterVehicle =
    (doc as JsPDFType & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 185;

  autoTable(doc, {
    startY: yAfterVehicle + 6,
    head: [['Documento', 'Número / Póliza', 'Vencimiento']],
    body: [
      [
        `Licencia (${privateData?.licenseCategory || 'C1/C2'})`,
        privateData?.licenseNumber || 'Registrado',
        formatShortDate(driver.licenseExpiry),
      ],
      ['SOAT', privateData?.soatPolicy || 'Registrado', formatShortDate(driver.soatExpiry)],
      [
        'Revisión Técnico-Mecánica',
        privateData?.rtmCertificate || 'Registrado',
        formatShortDate(driver.rtmExpiry),
      ],
      [
        'Tarjeta de Operación',
        privateData?.operationCardNumber || 'Registrado',
        formatShortDate(driver.operationCardExpiry),
      ],
      ['Seguro RCC / RCE', 'Póliza vigente', formatShortDate(driver.insuranceExpiry)],
    ],
    headStyles: { fillColor: [...AMBER] },
    styles: { fontSize: 9.5, cellPadding: 3 },
  });

  const yAfterDocs =
    (doc as JsPDFType & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 240;

  autoTable(doc, {
    startY: yAfterDocs + 6,
    head: [['Antecedentes Disciplinarios', 'Detalle']],
    body: [
      ['Estado disciplinario', DISCIPLINARY_LABELS[driver.disciplinaryStatus]],
      ['N.° certificado / verificación', privateData?.disciplinaryCertNumber || '—'],
      ['Observaciones', privateData?.disciplinaryNotes || 'Sin novedades registradas.'],
    ],
    headStyles: { fillColor: [...SLATE_900] },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62 } },
  });

  doc.setFontSize(8);
  doc.setTextColor(...SLATE_600);
  doc.text(
    'Este documento fue generado por la plataforma TOLITECNO. Copia destinada a archivo y envío a info@tolitecno.com.',
    14,
    286
  );

  doc.save(`TOLITECNO_Registro_${driver.plate}_${driver.driverCode}.pdf`);
}

export async function downloadDigitalIdCardPDF(driver: DriverPublic): Promise<void> {
  const { jsPDF, QRCode } = await loadPdfDeps();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [85.6, 128] });
  const verifyUrl = buildVerificationUrl(driver.id);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 320,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, 128, 85.6, 'F');
  doc.setFillColor(...AMBER);
  doc.rect(0, 0, 128, 16, 'F');

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('TOLITECNO', 6, 10.5);
  doc.setFontSize(7.5);
  doc.text('CARNET DIGITAL DE CONDUCTOR', 122, 10.5, { align: 'right' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(driver.fullName.slice(0, 30), 6, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${driver.vehicleBrand} ${driver.vehicleModel} · ${driver.vehicleYear}`, 6, 35);
  doc.text(`Empresa: ${driver.company}`, 6, 41);

  doc.setFillColor(245, 158, 11);
  doc.roundedRect(6, 47, 40, 14, 2, 2, 'F');
  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(driver.plate, 26, 56, { align: 'center' });

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8);
  doc.text(`Interno #${driver.internalNumber}`, 50, 52.5);
  doc.text(`Estado: ${VERIFICATION_LABELS[driver.verificationStatus]}`, 50, 58.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(148, 163, 184);
  doc.text(`Código: ${driver.driverCode}`, 6, 70);
  doc.text(`SOAT vence: ${formatShortDate(driver.soatExpiry)}`, 6, 75);
  doc.text(`Licencia vence: ${formatShortDate(driver.licenseExpiry)}`, 6, 80);

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(84, 23, 38, 38, 2, 2, 'F');
  doc.addImage(qrDataUrl, 'PNG', 86, 25, 34, 34);
  doc.setFontSize(6.5);
  doc.setTextColor(226, 232, 240);
  doc.text('Escanea para verificar', 103, 66, { align: 'center' });
  doc.text('info@tolitecno.com', 103, 79, { align: 'center' });

  doc.save(`TOLITECNO_Carnet_${driver.plate}.pdf`);
}

export async function downloadDoorStickerPDF(driver: DriverPublic): Promise<void> {
  const { jsPDF, QRCode } = await loadPdfDeps();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [180, 240] });
  const verifyUrl = buildVerificationUrl(driver.id);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 512,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  doc.setFillColor(245, 158, 11);
  doc.rect(0, 0, 180, 240, 'F');

  doc.setDrawColor(...SLATE_900);
  doc.setLineWidth(4);
  doc.rect(6, 6, 168, 228);

  doc.setFillColor(...SLATE_900);
  doc.rect(6, 6, 168, 36, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text('TOLITECNO', 90, 24, { align: 'center' });
  doc.setFontSize(11);
  doc.setTextColor(253, 224, 71);
  doc.text('CONDUCTOR Y VEHÍCULO VERIFICADO', 90, 34, { align: 'center' });

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(35, 52, 110, 110, 4, 4, 'F');
  doc.addImage(qrDataUrl, 'PNG', 41, 58, 98, 98);

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('ESCANEA ANTES DE ABORDAR', 90, 174, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Verifica documentos al día, antecedentes y registra tu viaje', 90, 182, {
    align: 'center',
  });

  doc.setFillColor(...SLATE_900);
  doc.roundedRect(24, 190, 132, 24, 3, 3, 'F');
  doc.setTextColor(253, 224, 71);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(`${driver.plate}  ·  #${driver.internalNumber}`, 90, 206, { align: 'center' });

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`${driver.fullName} · ${driver.company}`, 90, 224, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Código: ${driver.driverCode}  ·  info@tolitecno.com`, 90, 230, { align: 'center' });

  doc.save(`TOLITECNO_Calcomania_Puerta_${driver.plate}.pdf`);
}

export async function downloadRideTicketPDF(ride: RideRecord): Promise<void> {
  const { jsPDF, QRCode } = await loadPdfDeps();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [80, 155] });
  const verifyUrl = buildVerificationUrl(ride.driverId);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
  });

  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, 80, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('TOLITECNO', 40, 10, { align: 'center' });
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('TICKET DE VIAJE VERIFICADO', 40, 15.5, { align: 'center' });

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(ride.ticketCode, 40, 28, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  let y = 36;
  const rows: [string, string][] = [
    ['Estado', RIDE_STATUS_LABELS[ride.status]],
    ['Conductor', ride.driverName],
    ['Placa / Interno', `${ride.driverPlate} · #${ride.internalNumber}`],
    ['Pasajero', ride.passengerName || 'Anónimo'],
    ['Hora salida', ride.departureTimeLabel],
    ['Origen', ride.pickupLabel],
    ['Destino', ride.destinationLabel],
    ['Coordenadas', `${ride.pickupLat.toFixed(4)}, ${ride.pickupLng.toFixed(4)}`],
    ['Tarifa', formatCOP(ride.fareAmount)],
    ['Calificación', ride.rating ? `${ride.rating} / 5 estrellas` : 'Pendiente'],
  ];

  rows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, 6, y);
    doc.setFont('helvetica', 'normal');
    const wrapped = doc.splitTextToSize(value, 46);
    doc.text(wrapped, 28, y);
    y += Math.max(5, wrapped.length * 4 + 1.5);
  });

  doc.addImage(qrDataUrl, 'PNG', 23, Math.max(y + 4, 104), 34, 34);
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_600);
  doc.text('Gracias por viajar seguro · info@tolitecno.com', 40, 146, { align: 'center' });

  doc.save(`TOLITECNO_Ticket_${ride.ticketCode}.pdf`);
}

export async function downloadFleetReportPDF(drivers: DriverPublic[]): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfDeps();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  drawBrandHeader(doc, 'Reporte Administrativo de Flota y Conductores');

  const verified = drivers.filter((d) => d.verificationStatus === 'verificado').length;
  const pending = drivers.filter((d) => d.verificationStatus === 'pendiente').length;
  const suspended = drivers.filter((d) => d.verificationStatus === 'suspendido').length;
  const expired = drivers.filter((d) => d.verificationStatus === 'vencido').length;

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `Total: ${drivers.length}   ·   Verificados: ${verified}   ·   Pendientes: ${pending}   ·   Vencidos: ${expired}   ·   Suspendidos: ${suspended}`,
    14,
    42
  );

  autoTable(doc, {
    startY: 48,
    head: [
      [
        'Código',
        'Conductor',
        'Placa',
        'Interno',
        'Vehículo',
        'Estado',
        'Antecedentes',
        'SOAT',
        'Licencia',
        'Calif.',
      ],
    ],
    body: drivers.map((d) => [
      d.driverCode,
      d.fullName,
      d.plate,
      `#${d.internalNumber}`,
      `${d.vehicleBrand} ${d.vehicleModel} (${d.vehicleYear})`,
      VERIFICATION_LABELS[d.verificationStatus],
      DISCIPLINARY_LABELS[d.disciplinaryStatus],
      formatShortDate(d.soatExpiry),
      formatShortDate(d.licenseExpiry),
      d.totalRatings > 0 ? d.avgRating.toFixed(1) : '—',
    ]),
    headStyles: { fillColor: [...SLATE_900], fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.5 },
  });

  doc.save(`TOLITECNO_Reporte_Flota_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function downloadRevenueReportPDF(rides: RideRecord[]): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfDeps();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  drawBrandHeader(doc, 'Reporte Administrativo de Ingresos y Viajes');

  const completed = rides.filter((r) => r.status === 'finalizado');
  const active = rides.filter((r) => r.status === 'en_curso');
  const totalRevenue = completed.reduce((acc, r) => acc + (r.fareAmount || 0), 0);
  const activeEstimate = active.reduce((acc, r) => acc + (r.fareAmount || 0), 0);
  const rated = rides.filter((r) => (r.rating || 0) > 0);
  const avgRating = rated.length
    ? rated.reduce((acc, r) => acc + (r.rating || 0), 0) / rated.length
    : 0;

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `Ingresos finalizados: ${formatCOP(totalRevenue)}   ·   En curso (est.): ${formatCOP(activeEstimate)}   ·   Viajes totales: ${rides.length}   ·   Calif. promedio: ${avgRating ? avgRating.toFixed(2) : '—'}`,
    14,
    42
  );

  autoTable(doc, {
    startY: 48,
    head: [
      [
        'Ticket',
        'Conductor',
        'Placa',
        'Hora salida',
        'Origen',
        'Destino',
        'Estado',
        'Tarifa',
        'Calificación',
      ],
    ],
    body: rides.map((r) => [
      r.ticketCode,
      r.driverName,
      r.driverPlate,
      r.departureTimeLabel,
      r.pickupLabel,
      r.destinationLabel,
      RIDE_STATUS_LABELS[r.status],
      formatCOP(r.fareAmount),
      r.rating ? `${r.rating}/5` : '—',
    ]),
    headStyles: { fillColor: [...AMBER], fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.5 },
  });

  doc.save(`TOLITECNO_Reporte_Ingresos_${new Date().toISOString().slice(0, 10)}.pdf`);
}
