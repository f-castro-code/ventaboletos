document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('ticketForm');
    const metodoPago = document.getElementById('metodoPago');
    const comprobanteGroup = document.getElementById('comprobanteGroup');
    const comprobanteInput = document.getElementById('comprobante');
    const statusMessage = document.getElementById('statusMessage');
    const submitBtn = document.getElementById('submitBtn');

    // Mostrar/ocultar input de imagen según método de pago
    metodoPago.addEventListener('change', (e) => {
        if (e.target.value === 'QR') {
            comprobanteGroup.classList.remove('hidden');
            comprobanteInput.required = true;
        } else {
            comprobanteGroup.classList.add('hidden');
            comprobanteInput.required = false;
            comprobanteInput.value = ''; // Limpiar el archivo si se cambia a físico
        }
    });

    // Manejar envío del formulario
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        submitBtn.disabled = true;
        submitBtn.textContent = 'Procesando...';
        statusMessage.textContent = '';
        statusMessage.style.color = '#333';

        const formData = new FormData(form);

        try {
            // Asegúrate de cambiar la URL al dominio donde hostees el backend
            const response = await fetch('http://localhost:3000/api/tickets', {
                method: 'POST',
                body: formData 
                // No se agrega 'Content-Type' manualmente, el navegador lo establece a 'multipart/form-data' con su respectivo boundary
            });

            if (response.ok) {
                statusMessage.textContent = '¡Venta registrada exitosamente!';
                statusMessage.style.color = 'green';
                form.reset();
                comprobanteGroup.classList.add('hidden');
            } else {
                throw new Error('Error en el registro');
            }
        } catch (error) {
            console.error(error);
            statusMessage.textContent = 'Hubo un error al registrar la venta.';
            statusMessage.style.color = 'red';
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Registrar Venta';
        }
    });
});