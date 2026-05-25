import pkg from 'whatsapp-web.js';
const { Client, LocalAuth, MessageMedia } = pkg;
import qrcodeTerminal from 'qrcode-terminal';

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('qr', (qr) => {
    qrcodeTerminal.generate(qr, { small: true });
    console.log('📱 Escanea el código QR de arriba con tu WhatsApp.');
});

client.on('ready', () => {
    console.log('✅ Bot de WhatsApp conectado y listo para enviar mensajes.');
});

client.initialize();

// La función ahora recibe la "rutaFacturaPDF" desde el server de forma directa
export const sendWhatsApp = async (telefono, nombre, cantidad, tipo, rutaFacturaPDF) => {
    try {
        const isRegistered = await client.getNumberId(telefono);
        
        if (!isRegistered) {
            console.log(`❌ El número ${telefono} no está registrado en WhatsApp.`);
            return;
        }

        const chatId = isRegistered._serialized; 

        // Empaquetamos el PDF generado en el módulo de WhatsApp
        const media = MessageMedia.fromFilePath(rutaFacturaPDF);

        const mensajeDescripcion = `¡Hola ${nombre}! 🎟️\n\nTu compra ha sido registrada con éxito.\n\nAdjunto en este chat encontrarás tu *FACTURA Corporativa* en formato PDF con su respectivo código QR de seguridad integrado.\n\n¡Te esperamos en el evento! 🙌`;
        
        // Envía el PDF y coloca el mensaje interactivo debajo del archivo
        await client.sendMessage(chatId, media, { caption: mensajeDescripcion });
        console.log(`✅ WhatsApp con Factura PDF + QR enviado con éxito a ${telefono}`);
    } catch (error) {
        console.error("Error enviando WhatsApp con factura PDF:", error);
    }
};