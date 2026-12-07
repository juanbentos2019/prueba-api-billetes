const DAILY_LIMIT = 10;
const STORAGE_KEY_PREFIX = 'billetes_api_daily_quota_';

const apiUrlEl = document.getElementById('apiUrl');
const apiKeyEl = document.getElementById('apiKey');
const monedaEntradaEl = document.getElementById('monedaEntrada');
const monedaSalidaEl = document.getElementById('monedaSalida');
const quotaCounterEl = document.getElementById('quotaCounter');
const statusMsgEl = document.getElementById('statusMsg');

const btnConsultar = document.getElementById('btnConsultar');
const btnSoloEntrada = document.getElementById('btnSoloEntrada');
const btnSoloSalida = document.getElementById('btnSoloSalida');

function getTodayKey() {
    const today = new Date().toISOString().slice(0, 10);
    const prefix = apiKeyEl.value.trim().slice(0, 17) || 'anon';
    return `${STORAGE_KEY_PREFIX}${today}_${prefix}`;
}

function getCallsToday() {
    const raw = localStorage.getItem(getTodayKey());
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function incrementCallsToday() {
    const next = getCallsToday() + 1;
    localStorage.setItem(getTodayKey(), String(next));
    renderQuota();
    return next;
}

function renderQuota() {
    const used = getCallsToday();
    quotaCounterEl.textContent = `${used} / ${DAILY_LIMIT}`;
    quotaCounterEl.classList.toggle('limit-reached', used >= DAILY_LIMIT);
}

function showStatus(message, type = 'info') {
    statusMsgEl.textContent = message;
    statusMsgEl.className = `status ${type}`;
}

function canMakeRequest() {
    const apiKey = apiKeyEl.value.trim();
    if (!apiKey) {
        showStatus('Ingresá tu API Key (bdm_live_...) antes de consultar.', 'error');
        return false;
    }
    if (getCallsToday() >= DAILY_LIMIT) {
        showStatus(`Alcanzaste el límite de ${DAILY_LIMIT} llamadas por día en esta prueba.`, 'error');
        return false;
    }
    return true;
}

async function callApi(path) {
    if (!canMakeRequest()) return null;

    const baseUrl = apiUrlEl.value.replace(/\/$/, '');
    const apiKey = apiKeyEl.value.trim();

    const response = await fetch(`${baseUrl}${path}`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${apiKey}`,
        },
    });

    incrementCallsToday();

    const data = await response.json();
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

        showStatus(`Consulta exitosa. Te quedan ${Math.max(0, DAILY_LIMIT - getCallsToday())} llamadas hoy.`, 'info');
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

        showStatus(`Billete cargado. Te quedan ${Math.max(0, DAILY_LIMIT - getCallsToday())} llamadas hoy.`, 'info');
    } catch (err) {
        viewerEl.innerHTML = '';
        showStatus(err.message || 'Error al cargar el billete.', 'error');
    }
}

btnConsultar.addEventListener('click', async () => {
    await loadCurrencySummary('Entrada', monedaEntradaEl.value);
    if (getCallsToday() < DAILY_LIMIT) {
        await loadCurrencySummary('Salida', monedaSalidaEl.value);
    }
});

btnSoloEntrada.addEventListener('click', () => {
    loadCurrencySummary('Entrada', monedaEntradaEl.value);
});

btnSoloSalida.addEventListener('click', () => {
    loadCurrencySummary('Salida', monedaSalidaEl.value);
});

apiKeyEl.addEventListener('input', renderQuota);
renderQuota();
