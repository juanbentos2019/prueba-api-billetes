const apiUrlEl = document.getElementById('apiUrl');
const apiKeyEl = document.getElementById('apiKey');
const monedaEntradaEl = document.getElementById('monedaEntrada');
const monedaSalidaEl = document.getElementById('monedaSalida');
const quotaCounterEl = document.getElementById('quotaCounter');
const statusMsgEl = document.getElementById('statusMsg');

const btnConsultar = document.getElementById('btnConsultar');
const btnSoloEntrada = document.getElementById('btnSoloEntrada');
const btnSoloSalida = document.getElementById('btnSoloSalida');

let lastQuota = null;
let quotaTimer = null;

function showStatus(message, type = 'info') {
    statusMsgEl.textContent = message;
    statusMsgEl.className = `status ${type}`;
}

function renderQuota(quota) {
    lastQuota = quota;
    if (!quota) {
        quotaCounterEl.textContent = '—';
        quotaCounterEl.classList.remove('limit-reached');
        return;
    }

    const dailyText =
        quota.dailyLimit !== null
            ? `${quota.usedToday} / ${quota.dailyLimit}`
            : `${quota.usedToday} / ∞`;

    const totalSuffix =
        quota.totalLimit !== null ? ` (Cupo: ${quota.usedTotal}/${quota.totalLimit})` : '';

    quotaCounterEl.textContent = `${dailyText}${totalSuffix}`;

    const reachedDaily = quota.dailyLimit !== null && quota.usedToday >= quota.dailyLimit;
    const reachedTotal = quota.totalLimit !== null && quota.usedTotal >= quota.totalLimit;
    quotaCounterEl.classList.toggle('limit-reached', reachedDaily || reachedTotal);
}

async function refreshQuota() {
    const apiKey = apiKeyEl.value.trim();
    if (!apiKey) {
        renderQuota(null);
        return null;
    }

    const baseUrl = apiUrlEl.value.replace(/\/$/, '');
    try {
        const res = await fetch(`${baseUrl}/api/public/quota`, {
            method: 'GET',
            cache: 'no-store',
            headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) {
            renderQuota(null);
            return null;
        }
        const quota = await res.json();
        renderQuota(quota);
        return quota;
    } catch {
        return null;
    }
}

async function callApi(path) {
    const apiKey = apiKeyEl.value.trim();
    if (!apiKey) {
        showStatus('Ingresá tu API Key (bdm_live_...) antes de consultar.', 'error');
        return null;
    }

    const baseUrl = apiUrlEl.value.replace(/\/$/, '');
    const response = await fetch(`${baseUrl}${path}`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${apiKey}`,
        },
    });

    const data = await response.json();
    await refreshQuota();

    if (!response.ok) {
        throw new Error(data.error || `Error HTTP ${response.status}`);
    }
    return data;
}

async function loadCurrencySummary(side, currencyCode) {
    const titleEl = document.getElementById(`title${side}`);
    const denomsEl = document.getElementById(`denoms${side}`);
    const viewerEl = document.getElementById(`viewer${side}`);

    titleEl.textContent = currencyCode;
    denomsEl.innerHTML = '<p class="empty">Consultando denominaciones...</p>';
    viewerEl.innerHTML = '';

    try {
        const data = await callApi(`/api/public/currencies/${encodeURIComponent(currencyCode)}?summary=true`);
        if (!data) return;

        titleEl.textContent = `${data.moneda} — ${data.nombreMoneda}`;
        denomsEl.innerHTML = '';

        for (const item of data.denominaciones || []) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'denom-btn';
            btn.textContent = item.denominacion;
            btn.addEventListener('click', () => {
                denomsEl.querySelectorAll('.denom-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                loadDenomination(side, data.moneda, item.denominacion);
            });
            denomsEl.appendChild(btn);
        }

        const remainingMsg =
            lastQuota && lastQuota.dailyLimit !== null
                ? ` Te quedan ${Math.max(0, lastQuota.dailyLimit - lastQuota.usedToday)} llamadas hoy.`
                : '';
        showStatus(`Consulta exitosa.${remainingMsg}`, 'info');
    } catch (err) {
        denomsEl.innerHTML = '';
        showStatus(err.message || 'Error al consultar la API.', 'error');
    }
}

async function loadDenomination(side, currencyCode, denominacion) {
    const viewerEl = document.getElementById(`viewer${side}`);
    viewerEl.innerHTML = '<p class="empty">Cargando billete...</p>';

    try {
        const path = `/api/public/currencies/${encodeURIComponent(currencyCode)}?denominacion=${encodeURIComponent(denominacion)}`;
        const data = await callApi(path);
        if (!data) return;

        const billete = data.billetes && data.billetes[0];
        if (!billete || !billete.versiones || billete.versiones.length === 0) {
            viewerEl.innerHTML = '<p class="empty">Sin emisiones vigentes para esta denominación.</p>';
            return;
        }

        viewerEl.innerHTML = '';
        for (const ver of billete.versiones) {
            const card = document.createElement('div');
            card.className = 'bill-card';

            const title = document.createElement('div');
            title.className = 'bill-title';
            title.innerHTML = `${billete.denominacion} — Emisión <span>${ver.anioEmision}</span>`;

            const images = document.createElement('div');
            images.className = 'bill-images';
            images.innerHTML = `
                <div class="bill-side">
                    <span>Anverso</span>
                    <img src="${ver.imagenFrente}" alt="${billete.denominacion} frente" loading="lazy" />
                </div>
                <div class="bill-side">
                    <span>Reverso</span>
                    <img src="${ver.imagenDorso}" alt="${billete.denominacion} dorso" loading="lazy" />
                </div>
            `;

            card.appendChild(title);
            card.appendChild(images);

            if (ver.infoSec && ver.infoSec.titulo) {
                const sec = document.createElement('div');
                sec.className = 'sec-note';
                sec.textContent = `${ver.infoSec.titulo}${ver.infoSec.contenido ? `: ${ver.infoSec.contenido}` : ''}`;
                card.appendChild(sec);
            }

            viewerEl.appendChild(card);
        }

        const remainingMsg =
            lastQuota && lastQuota.dailyLimit !== null
                ? ` Te quedan ${Math.max(0, lastQuota.dailyLimit - lastQuota.usedToday)} llamadas hoy.`
                : '';
        showStatus(`Billete cargado.${remainingMsg}`, 'info');
    } catch (err) {
        viewerEl.innerHTML = '';
        showStatus(err.message || 'Error al cargar el billete.', 'error');
    }
}

btnConsultar.addEventListener('click', async () => {
    await loadCurrencySummary('Entrada', monedaEntradaEl.value);
    await loadCurrencySummary('Salida', monedaSalidaEl.value);
});

btnSoloEntrada.addEventListener('click', () => {
    loadCurrencySummary('Entrada', monedaEntradaEl.value);
});

btnSoloSalida.addEventListener('click', () => {
    loadCurrencySummary('Salida', monedaSalidaEl.value);
});

apiKeyEl.addEventListener('input', () => {
    clearTimeout(quotaTimer);
    quotaTimer = setTimeout(refreshQuota, 350);
});

apiUrlEl.addEventListener('change', refreshQuota);
