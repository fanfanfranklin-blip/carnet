// Ajout d'aliments par l'appareil photo :
// 1. code-barres lu par la caméra, valeurs récupérées dans Open Food Facts ;
// 2. si le produit est inconnu ou incomplet, photo de l'étiquette lue par Claude.

// ---------- Code-barres ----------

export const canDetect = () => 'BarcodeDetector' in window;

let stream = null;
let timer = null;

export async function startScan(video, onCode) {
  stopScan();
  const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  video.srcObject = stream;
  await video.play();
  const tick = async () => {
    if (!stream) return;
    try {
      const codes = await detector.detect(video);
      if (codes.length) { const c = codes[0].rawValue; stopScan(); onCode(c); return; }
    } catch { /* image pas encore prête */ }
    timer = setTimeout(tick, 250);
  };
  tick();
}

export function stopScan() {
  clearTimeout(timer); timer = null;
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
}

// Valeurs pour 100 g d'un produit Open Food Facts. Seul le code-barres est envoyé.
export async function lookupBarcode(code) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_fr,brands,nutriments,serving_quantity`;
  const res = await fetch(url);
  if (!res.ok && res.status !== 404) throw new Error('Open Food Facts ne répond pas.');
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  const p = data.product, n = p.nutriments || {};
  const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
  let k = num(n['energy-kcal_100g']);
  if (k == null && num(n.energy_100g) != null) k = num(n.energy_100g) / 4.184;
  const food = {
    name: [p.product_name_fr || p.product_name, p.brands?.split(',')[0]].filter(Boolean).join(' · ') || `Produit ${code}`,
    k, p: num(n.proteins_100g), g: num(n.carbohydrates_100g), l: num(n.fat_100g), f: num(n.fiber_100g) ?? 0,
    portion: num(p.serving_quantity),
  };
  food.complete = [food.k, food.p, food.g, food.l].every((v) => v != null && Number.isFinite(v));
  return food;
}

// ---------- Étiquette lue par Claude ----------

// Prix Claude Opus 5.5 en dollars par million de jetons (entrée, sortie).
export const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };

export function costOf(usage) {
  return ((usage.input_tokens || 0) * PRICE.input + (usage.output_tokens || 0) * PRICE.output
    + (usage.cache_read_input_tokens || 0) * PRICE.cacheRead + (usage.cache_creation_input_tokens || 0) * PRICE.cacheWrite) / 1e6;
}

// Réduit la photo (côté le plus long : 1 568 px) pour limiter le coût.
export async function imageToBase64(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}

const LABEL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['lisible', 'nom', 'kcal_100g', 'proteines_100g', 'glucides_100g', 'lipides_100g', 'fibres_100g', 'portion_g', 'remarque'],
  properties: {
    lisible: { type: 'boolean' },
    nom: { type: 'string' },
    kcal_100g: { type: 'number' },
    proteines_100g: { type: 'number' },
    glucides_100g: { type: 'number' },
    lipides_100g: { type: 'number' },
    fibres_100g: { type: 'number' },
    portion_g: { type: 'number' },
    remarque: { type: 'string' },
  },
};

const LABEL_PROMPT = `Cette photo montre l'emballage d'un aliment. Lis le tableau des valeurs nutritionnelles.
Donne les valeurs pour 100 g (ou 100 ml). Si l'étiquette ne donne que des valeurs par portion, convertis-les pour 100 g avec le poids de la portion. Si seule l'énergie en kJ figure, convertis (kcal = kJ / 4,184).
nom : le nom du produit et sa marque s'ils sont visibles, sinon une description courte en français.
fibres_100g : 0 si l'étiquette ne les indique pas. portion_g : le poids d'une portion ou de l'emballage s'il est indiqué, sinon 0.
Si le tableau est illisible ou absent, mets lisible à false, les nombres à 0, et explique pourquoi dans remarque. Sinon, remarque : une phrase courte sur ce qui est incertain, ou une chaîne vide.`;

export async function readLabel(apiKey, base64) {
  // La clé reste sur ce téléphone : l'appel part directement du téléphone vers Anthropic, sans code tiers chargé.
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: LABEL_SCHEMA } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
          { type: 'text', text: LABEL_PROMPT },
        ],
      }],
    }),
  });
  const response = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(response?.error?.message || `erreur ${res.status}`);
    err.status = res.status; throw err;
  }
  const cost = costOf(response.usage || {});
  if (response.stop_reason === 'refusal') return { error: 'Claude a refusé de lire cette image.', cost, usage: response.usage };
  if (response.stop_reason === 'max_tokens') return { error: 'Réponse coupée : réessaie avec une photo plus nette.', cost, usage: response.usage };
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let data;
  try { data = JSON.parse(text); } catch { return { error: 'Réponse illisible : réessaie.', cost, usage: response.usage }; }
  if (!data.lisible) return { error: data.remarque || 'Étiquette illisible : reprends la photo bien à plat, sans reflet.', cost, usage: response.usage };
  return {
    food: { name: data.nom, k: data.kcal_100g, p: data.proteines_100g, g: data.glucides_100g, l: data.lipides_100g, f: data.fibres_100g, portion: data.portion_g || null },
    note: data.remarque, cost, usage: response.usage,
  };
}
