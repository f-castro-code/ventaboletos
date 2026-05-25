import { google } from 'googleapis';
import { Readable } from 'stream';
import dotenv from 'dotenv';
dotenv.config();

// Autenticación (Requiere configuración de OAuth2 o Service Account con delegación de dominio para Gmail)
const auth = new google.auth.GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    scopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/gmail.send'
    ],
});

const sheets = google.sheets({ version: 'v4', auth });
const drive = google.drive({ version: 'v3', auth });
const gmail = google.gmail({ version: 'v1', auth });

export const uploadToDrive = async (fileObject) => {
    if (!fileObject) return 'Sin comprobante';
    
    try {
        const bufferStream = new Readable();
        bufferStream.push(fileObject.buffer);
        bufferStream.push(null);

        const response = await drive.files.create({
            requestBody: {
                name: `Comprobante_${Date.now()}_${fileObject.originalname}`,
                parents: [process.env.GOOGLE_DRIVE_FOLDER_ID],
            },
            media: {
                mimeType: fileObject.mimetype,
                body: bufferStream,
            },
            fields: 'id, webViewLink',
        });
        
        // Retorna el enlace para verlo en el navegador (se guardará en Sheets)
        return response.data.webViewLink; 
    } catch (error) {
        console.error("Error en Drive:", error);
        throw new Error("No se pudo subir a Drive. Verifica el ID de la carpeta y los permisos.");
    }
};

export const saveToSheets = async (dataRow) => {
    await sheets.spreadsheets.values.append({
        spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID,
        range: 'Ventas!A:H', // Asumiendo que tu hoja se llama "Ventas"
        valueInputOption: 'USER_ENTERED',
        requestBody: {
            values: [dataRow],
        },
    });
};

export const sendEmailConfirmation = async (email, ticketDetails) => {
    if (!email) {
        // Lógica de respaldo para SMS (Requeriría integración con Twilio u otra API de SMS)
        console.log(`No hay email. Enviando SMS al teléfono: ${ticketDetails.telefono}...`);
        return;
    }

    const utf8Subject = `=?utf-8?B?${Buffer.from('Confirmación de tus boletos').toString('base64')}?=`;
    const messageParts = [
        `To: ${email}`,
        'Content-Type: text/html; charset=utf-8',
        'MIME-Version: 1.0',
        `Subject: ${utf8Subject}`,
        '',
        `<h1>¡Gracias por tu compra, ${ticketDetails.nombre}!</h1>
         <p>Has adquirido ${ticketDetails.cantidad} boleto(s) tipo ${ticketDetails.tipo}.</p>
         <p>Fecha de registro: ${ticketDetails.fecha}</p>`,
    ];
    const message = messageParts.join('\n');
    const encodedMessage = Buffer.from(message)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

    await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
            raw: encodedMessage,
        },
    });
};