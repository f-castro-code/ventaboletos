import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { saveToSheets } from './googleServices.js';
import nodemailer from 'nodemailer';
import { sendWhatsApp } from './whatsappService.js';
import path from 'path';
import fs from 'fs';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

const app = express();
app.use(cors());
app.use(express.json());

const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename:    (req, file, cb) => {
        cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
    }
});
const upload = multer({ storage });
app.use('/uploads', express.static('uploads'));

// ─────────────────────────────────────────────
//  PALETA
// ─────────────────────────────────────────────
const C = {
    navy:    '#0D1B2A',
    blue:    '#1A6DB5',
    rowBg:   '#F5F8FB',
    border:  '#E0E8F0',
    border2: '#D0DCE8',
    white:   '#FFFFFF',
    textMain:'#0D1B2A',
    textSub: '#7B9BB8',
    green:   '#22C98A',
    greenBg: '#0A3D2B',
};

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
const fillRect = (doc, x, y, w, h, color) =>
    doc.save().rect(x, y, w, h).fill(color).restore();

const line = (doc, x1, y1, x2, y2, color, lw = 0.8) =>
    doc.save().moveTo(x1, y1).lineTo(x2, y2)
       .strokeColor(color).lineWidth(lw).stroke().restore();

const label = (doc, txt, x, y, w) =>
    doc.font('Helvetica').fontSize(7.5).fillColor(C.textSub)
       .text(txt, x, y, { width: w, characterSpacing: 0.8 });

const value = (doc, txt, x, y, w) =>
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(C.textMain)
       .text(txt, x, y, { width: w });

// ─────────────────────────────────────────────
//  GENERAR FACTURA PDF
// ─────────────────────────────────────────────
export const generarFacturaPDF = async (nombre, cantidad, tipo, telefono, email, metodoPago, fechaHora) => {
    const precioUnit  = tipo.toLowerCase().includes('vip') ? 350 : 150;
    const total       = precioUnit * cantidad;
    const numFactura  = `FAC-${Date.now().toString().slice(-8)}`;
    const pdfPath     = path.join(uploadDir, `factura-${Date.now()}.pdf`);

    return new Promise((resolve, reject) => {
        const doc    = new PDFDocument({ margin: 0, size: 'A4' });
        const stream = fs.createWriteStream(pdfPath);
        doc.pipe(stream);

        const PW = doc.page.width;   // 595
        const ML = 40;
        const MR = PW - 40;
        const CW = MR - ML;         // 515

        // ── CABECERA ──────────────────────────────────
        fillRect(doc, 0, 0, PW, 90, C.navy);

        doc.font('Helvetica-Bold').fontSize(17).fillColor(C.white)
           .text('SISTEMA DE TICKETS S.R.L.', ML, 24);
        doc.font('Helvetica').fontSize(8.5).fillColor(C.textSub)
           .text('NIT: 102938475011  ·  La Paz, Bolivia', ML, 42)
           .text('contacto@sistematickets.bo', ML, 55);

        doc.font('Helvetica-Bold').fontSize(26).fillColor(C.white)
           .text('FACTURA', MR - 180, 20, { width: 180, align: 'right' });
        doc.font('Helvetica').fontSize(8.5).fillColor(C.textSub)
           .text(`N° ${numFactura}`, MR - 180, 52, { width: 180, align: 'right' })
           .text(fechaHora,          MR - 180, 64, { width: 180, align: 'right' });

        // Acento azul
        fillRect(doc, 0, 90, PW, 3, C.blue);

        // ── DATOS DEL COMPRADOR ───────────────────────
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(C.blue)
           .text('DATOS DEL COMPRADOR', ML, 112, { characterSpacing: 1 });
        line(doc, ML, 120, MR, 120, C.border);

        // Datos en dos columnas
        const col2 = ML + CW * 0.5;

        // Fila 1
        label(doc, 'NOMBRE COMPLETO', ML, 132, 220);
        value(doc, nombre,             ML, 145, 220);

        label(doc, 'TELÉFONO',         col2, 132, 200);
        value(doc, telefono,            col2, 145, 200);

        // Fila 2
        label(doc, 'CORREO ELECTRÓNICO', ML, 170, 220);
        value(doc, email || 'No proporcionado', ML, 183, 220);

        label(doc, 'MÉTODO DE PAGO',  col2, 170, 200);
        value(doc, metodoPago,         col2, 183, 200);

        // Fila 3 — Fecha y hora ocupa el ancho completo
        label(doc, 'FECHA Y HORA DE COMPRA', ML, 208, CW * 0.6);
        value(doc, fechaHora,                  ML, 221, CW * 0.6);

        // ── QR (esquina derecha, alineado con datos) ──
        const qrAreaX = MR - 110;
        const qrAreaY = 130;
        doc.roundedRect(qrAreaX, qrAreaY, 110, 110, 4)
           .fill(C.rowBg).strokeColor(C.border2).lineWidth(0.8).stroke();

        const textoQR = [
            `FACTURA: ${numFactura}`,
            `Empresa: TICKETS S.R.L.`,
            `Cliente: ${nombre}`,
            `Tel: ${telefono}`,
            `Email: ${email}`,
            `Detalle: ${cantidad}x Entrada ${tipo}`,
            `Total: ${total.toFixed(2)} BOB`,
            `Pago: ${metodoPago}`,
            `Fecha: ${fechaHora}`,
        ].join('\n');

        QRCode.toBuffer(textoQR, { margin: 1, width: 90, color: { dark: '#0D1B2A', light: '#F5F8FB' } },
            (err, qrBuffer) => {
                if (err) return reject(err);

                doc.image(qrBuffer, qrAreaX + 10, qrAreaY + 6, { width: 90 });
                doc.font('Helvetica').fontSize(7).fillColor(C.textSub)
                   .text('Escanear para verificar', qrAreaX, qrAreaY + 97, { width: 110, align: 'center' });

                // ── DETALLE DE COMPRA ─────────────────────
                const tblY = 258;
                line(doc, ML, tblY - 8, MR, tblY - 8, C.border);

                doc.font('Helvetica-Bold').fontSize(7.5).fillColor(C.blue)
                   .text('DETALLE DE COMPRA', ML, tblY, { characterSpacing: 1 });

                // Cabecera tabla
                const thY = tblY + 14;
                fillRect(doc, ML, thY, CW, 24, C.navy);

                const cols = { desc: 52, tipo: 310, cant: 370, unit: 420, tot: MR };
                const th = (txt, x, anchor = 'left') => {
                    doc.font('Helvetica-Bold').fontSize(8).fillColor(C.white)
                       .text(txt, x, thY + 7, { width: anchor === 'end' ? MR - x : 60, align: anchor === 'end' ? 'right' : 'left' });
                };
                th('DESCRIPCIÓN',  cols.desc);
                th('TIPO',         cols.tipo);
                th('CANT.',        cols.cant);
                th('P. UNIT.',     cols.unit);
                doc.font('Helvetica-Bold').fontSize(8).fillColor(C.white)
                   .text('TOTAL', cols.unit + 50, thY + 7, { width: MR - cols.unit - 50, align: 'right' });

                // Fila de dato
                const rowY = thY + 24;
                fillRect(doc, ML, rowY, CW, 30, C.rowBg);
                doc.font('Helvetica').fontSize(9).fillColor(C.textMain)
                   .text('Entrada para Evento Presencial', cols.desc, rowY + 9, { width: 250 })
                   .text(tipo,                              cols.tipo, rowY + 9, { width: 55  })
                   .text(`${cantidad}`,                     cols.cant, rowY + 9, { width: 45  })
                   .text(`${precioUnit.toFixed(2)}`,        cols.unit, rowY + 9, { width: 55  });
                doc.font('Helvetica-Bold').fontSize(9).fillColor(C.textMain)
                   .text(`${total.toFixed(2)} BOB`, cols.unit + 50, rowY + 9, { width: MR - cols.unit - 50, align: 'right' });
                line(doc, ML, rowY + 30, MR, rowY + 30, C.border2, 0.5);

                // ── TOTAL ─────────────────────────────────
                const totY = rowY + 46;
                fillRect(doc, MR - 165, totY, 165, 38, C.navy);
                doc.font('Helvetica').fontSize(8).fillColor(C.textSub)
                   .text('TOTAL A PAGAR', MR - 153, totY + 8);
                doc.font('Helvetica-Bold').fontSize(15).fillColor(C.white)
                   .text(`${total.toFixed(2)} BOB`, MR - 153, totY + 18, { width: 145, align: 'right' });

                // Badge PAGADO
                fillRect(doc, ML, totY, 86, 24, C.greenBg);
                doc.roundedRect(ML, totY, 86, 24, 3).fill(C.greenBg);
                doc.font('Helvetica-Bold').fontSize(9.5).fillColor(C.green)
                   .text('✓  PAGADO', ML, totY + 7, { width: 86, align: 'center' });

                // ── NOTA Y PIE ────────────────────────────
                const noteY = totY + 60;
                line(doc, ML, noteY - 10, MR, noteY - 10, C.border);
                doc.font('Helvetica').fontSize(7.5).fillColor(C.textSub)
                   .text(
                       'Las entradas son personales e intransferibles. ' +
                       'Este documento es comprobante válido de compra. Preséntalo al ingresar al evento.',
                       ML, noteY, { width: CW }
                   );

                const footerY = doc.page.height - 44;
                fillRect(doc, 0, footerY, PW, 44, C.navy);
                doc.font('Helvetica').fontSize(8).fillColor(C.textSub)
                   .text('SISTEMA DE TICKETS S.R.L.  ·  NIT 102938475011  ·  La Paz, Bolivia',
                         ML, footerY + 10, { width: CW, align: 'center' })
                   .text('www.sistematickets.bo  ·  ferrn765@gmail.com  ·  +591 71316761',
                         ML, footerY + 23, { width: CW, align: 'center' });

                doc.end();
            }
        );

        stream.on('finish', () => resolve(pdfPath));
        stream.on('error',  (err) => reject(err));
    });
};

// ─────────────────────────────────────────────
//  ENDPOINT PRINCIPAL
// ─────────────────────────────────────────────
app.post('/api/tickets', upload.single('comprobante'), async (req, res) => {
    try {
        const { nombre, telefono, email, tipo, cantidad, metodoPago } = req.body;
        const file      = req.file;
        const fechaHora = new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' });

        let comprobanteUrl = 'N/A';
        if (metodoPago === 'QR' && file)
            comprobanteUrl = `${req.protocol}://${req.get('host')}/uploads/${file.filename}`;

        await saveToSheets([fechaHora, nombre, telefono, email, tipo, cantidad, metodoPago, comprobanteUrl]);

        console.log(`📄 Generando Factura PDF para: ${nombre}`);
        const rutaFacturaPDF = await generarFacturaPDF(nombre, cantidad, tipo, telefono, email, metodoPago, fechaHora);

        if (email?.trim())    { await sendEmail(email, nombre, cantidad, tipo, rutaFacturaPDF);         console.log(`✉️  Correo → ${email}`); }
        if (telefono?.trim()) { await sendWhatsApp(`591${telefono}`, nombre, cantidad, tipo, rutaFacturaPDF); console.log(`📱 WhatsApp → 591${telefono}`); }

        res.status(200).json({ message: 'Venta procesada y Factura PDF distribuida.' });
    } catch (error) {
        console.error('Error procesando la venta:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor corriendo en el puerto ${PORT}`));

// ─────────────────────────────────────────────
//  NODEMAILER
// ─────────────────────────────────────────────
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
});

export const sendEmail = async (email, nombre, cantidad, tipo, rutaPDF) => {
    if (!email) return;
    await transporter.sendMail({
        from:    process.env.EMAIL_USER,
        to:      email,
        subject: '🎟️ Confirmación de Compra — Factura Digital Adjunta',
        html: `
        <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:auto;color:#0D1B2A">
          <div style="background:#0D1B2A;padding:28px 32px;border-radius:8px 8px 0 0;border-bottom:3px solid #1A6DB5">
            <h1 style="color:#fff;margin:0;font-size:20px">SISTEMA DE TICKETS S.R.L.</h1>
            <p style="color:#7B9BB8;margin:6px 0 0;font-size:12px">NIT: 102938475011 · La Paz, Bolivia</p>
          </div>
          <div style="background:#F5F8FB;padding:24px 32px;border-left:1px solid #E0E8F0;border-right:1px solid #E0E8F0">
            <h2 style="color:#1A6DB5;margin:0 0 12px;font-size:17px">¡Compra confirmada, ${nombre}!</h2>
            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4A6070">
              Tu pago fue procesado correctamente. Adjunta encontrarás tu <strong style="color:#0D1B2A">Factura en PDF</strong> con código QR de verificación.
            </p>
            <table style="background:#fff;border-radius:6px;border:1px solid #E0E8F0;padding:16px 20px;width:100%;border-collapse:collapse">
              <tr>
                <td style="font-size:12px;color:#7B9BB8;padding:8px 0;border-bottom:1px solid #E0E8F0">Entradas</td>
                <td style="font-size:13px;font-weight:bold;text-align:right;padding:8px 0;border-bottom:1px solid #E0E8F0;color:#0D1B2A">${cantidad} unidad(es)</td>
              </tr>
              <tr>
                <td style="font-size:12px;color:#7B9BB8;padding:8px 0">Tipo / Sección</td>
                <td style="font-size:13px;font-weight:bold;text-align:right;padding:8px 0;color:#0D1B2A">${tipo}</td>
              </tr>
            </table>
          </div>
          <div style="background:#0D1B2A;padding:16px 32px;border-radius:0 0 8px 8px;text-align:center">
            <p style="color:#7B9BB8;font-size:12px;margin:0">www.sistematickets.bo · contacto@sistematickets.bo</p>
          </div>
        </div>`,
        attachments: [{ filename: `Factura_${nombre.replace(/\s+/g, '_')}.pdf`, path: rutaPDF }],
    });
};