import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const notifyPayloadSchema = z.object({
  driverCode: z.string().min(3).max(40),
  fullName: z.string().min(2).max(120),
  documentId: z.string().min(5).max(30),
  phone: z.string().min(7).max(25),
  email: z.string().email().max(160),
  plate: z.string().min(5).max(12),
  internalNumber: z.string().min(1).max(24),
  vehicleSummary: z.string().min(2).max(160),
  company: z.string().min(2).max(100),
  licenseExpiry: z.string().min(8).max(20),
  soatExpiry: z.string().min(8).max(20),
  rtmExpiry: z.string().min(8).max(20),
  operationCardExpiry: z.string().min(8).max(20),
  insuranceExpiry: z.string().min(8).max(20),
  disciplinaryStatus: z.string().min(2).max(60),
  disciplinaryCertNumber: z.string().min(3).max(60),
  disciplinaryNotes: z.string().max(500).optional().default(''),
});

const RECIPIENT = 'info@tolitecno.com';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = notifyPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { sent: false, reason: 'validation_error', issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const resendKey = process.env.RESEND_API_KEY;
    const mailFrom = process.env.MAIL_FROM || 'TOLITECNO Registro <onboarding@resend.dev>';

    if (!resendKey) {
      return NextResponse.json({
        sent: false,
        provider: 'none',
        recipient: RECIPIENT,
        message:
          'Registro guardado en la base de datos. Configura RESEND_API_KEY en el servidor para despacho automático o usa el botón de envío directo por correo.',
      });
    }

    const html = `
      <div style="font-family: Arial, sans-serif; color: #0F172A; max-width: 640px;">
        <div style="background: #0F172A; color: #FFFFFF; padding: 18px 24px; border-bottom: 4px solid #F59E0B;">
          <h2 style="margin: 0;">TOLITECNO — Nuevo Registro de Conductor</h2>
          <p style="margin: 4px 0 0; color: #CBD5E1; font-size: 13px;">Código ${escapeHtml(d.driverCode)} · Placa ${escapeHtml(d.plate)}</p>
        </div>
        <div style="padding: 20px 24px; border: 1px solid #E2E8F0;">
          <h3 style="margin-top: 0;">Datos del Conductor</h3>
          <p><strong>Nombre:</strong> ${escapeHtml(d.fullName)}<br/>
          <strong>Cédula:</strong> ${escapeHtml(d.documentId)}<br/>
          <strong>Teléfono:</strong> ${escapeHtml(d.phone)}<br/>
          <strong>Correo:</strong> ${escapeHtml(d.email)}</p>
          <h3>Vehículo</h3>
          <p><strong>Placa:</strong> ${escapeHtml(d.plate)} · <strong>Interno:</strong> #${escapeHtml(d.internalNumber)}<br/>
          <strong>Detalle:</strong> ${escapeHtml(d.vehicleSummary)}<br/>
          <strong>Empresa:</strong> ${escapeHtml(d.company)}</p>
          <h3>Vigencia de Documentos</h3>
          <p>Licencia: ${escapeHtml(d.licenseExpiry)}<br/>
          SOAT: ${escapeHtml(d.soatExpiry)}<br/>
          Técnico-Mecánica: ${escapeHtml(d.rtmExpiry)}<br/>
          Tarjeta de Operación: ${escapeHtml(d.operationCardExpiry)}<br/>
          Seguro RCC/RCE: ${escapeHtml(d.insuranceExpiry)}</p>
          <h3>Antecedentes Disciplinarios</h3>
          <p><strong>Estado:</strong> ${escapeHtml(d.disciplinaryStatus)}<br/>
          <strong>Certificado:</strong> ${escapeHtml(d.disciplinaryCertNumber)}<br/>
          <strong>Observaciones:</strong> ${escapeHtml(d.disciplinaryNotes || 'Sin novedades')}</p>
        </div>
      </div>
    `;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: mailFrom,
        to: [RECIPIENT],
        subject: `[TOLITECNO] Nuevo Registro Conductor ${d.plate} (${d.driverCode})`,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('Resend API error:', errText);
      return NextResponse.json(
        {
          sent: false,
          provider: 'resend',
          recipient: RECIPIENT,
          message: 'No se pudo enviar por el servicio SMTP configurado; usa el botón directo de correo.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      sent: true,
      provider: 'resend',
      recipient: RECIPIENT,
      message: `Notificación enviada correctamente a ${RECIPIENT}.`,
    });
  } catch (err) {
    console.error('notify-registration error:', err);
    return NextResponse.json(
      { sent: false, reason: 'server_error', message: 'Error interno al procesar la notificación.' },
      { status: 500 }
    );
  }
}
