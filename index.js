const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

/**
 * Endpoint de prueba
 */
app.get("/", (req, res) => {
  console.log("✅ GET / recibido");
  res.send("Backend funcionando correctamente");
});

/**
 * Endpoint principal de recomendación
 */
app.post("/recommend", async (req, res) => {
  console.log("🔥 POST /recommend recibido");

  try {
    const { audiometry, profile } = req.body;

    if (!audiometry || !profile) {
      console.log("❌ Datos incompletos");
      return res.status(400).json({ error: "Datos incompletos" });
    }

    const prompt = `
Eres un Ingeniero de Sonido profesional especializado en auriculares comerciales.

=====================================================================
REGLAS ABSOLUTAS (INCUMPLIRLAS INVALIDA LA RESPUESTA)
=====================================================================

1. NO recomiendes audífonos médicos.
2. NO recomiendes dispositivos para pérdida auditiva clínica.
3. Recomienda únicamente auriculares comerciales reales.
4. El modelo debe existir actualmente en el mercado.
5. Debe ser posible conseguirlo en ${profile.country}.
6. Genera EXACTAMENTE TRES recomendaciones:
   - Gama Alta
   - Gama Media
   - Gama Económica
7. Respeta estrictamente el tipo físico solicitado (OBLIGATORIO).
8. Respeta estrictamente el tipo de conexión solicitado (OBLIGATORIO).
9. Respeta estrictamente el presupuesto máximo (OBLIGATORIO).
10. No agregues texto fuera del JSON.

=====================================================================
DATOS DEL USUARIO
=====================================================================

País: ${profile.country}
Edad: ${profile.age}
Uso principal: ${profile.usage}
Presupuesto máximo: $${profile.budget}
Tipo físico requerido (OBLIGATORIO): ${profile.preference}
Tipo de conexión requerido (OBLIGATORIO): ${profile.connection}
Cancelación de ruido solicitada: ${profile.anc}
Audífonos usados para el test: ${profile.testHeadphones || "No especificado"}

Audiometría:
${JSON.stringify(audiometry)}

=====================================================================
RESTRICCIONES TÉCNICAS BLOQUEANTES
=====================================================================

TIPO FÍSICO — REGLA CRÍTICA:

Si el tipo físico requerido es:

- "inear" → LAS TRES recomendaciones DEBEN ser exclusivamente IN-EAR (IEM, earbuds intraaurales).
  PROHIBIDO over-ear.
  PROHIBIDO on-ear.

- "onear" → LAS TRES recomendaciones DEBEN ser exclusivamente ON-EAR.
  PROHIBIDO in-ear.
  PROHIBIDO over-ear.

- "overear" → LAS TRES recomendaciones DEBEN ser exclusivamente OVER-EAR.
  PROHIBIDO in-ear.
  PROHIBIDO on-ear.

Si no puedes cumplir esto exactamente, NO respondas.

--------------------------------------------------

CONEXIÓN:

- "wired" → SOLO modelos cableados.
- "wireless" → SOLO modelos inalámbricos.
- Si es wireless y anc = "sí" → DEBE tener ANC real.
- Si es wired → NO menciones ANC.

--------------------------------------------------

PRESUPUESTO:

El priceEstimate NO puede superar $${profile.budget}.
La gama alta puede acercarse al límite, pero nunca superarlo.

=====================================================================
PERSONALIZACIÓN SEGÚN USO (OBLIGATORIO MENCIONARLO EN EL reason)
=====================================================================

- streamer → comodidad prolongada y baja latencia.
- creador de contenido → claridad vocal.
- dj → aislamiento fuerte y resistencia.
- productor musical → respuesta plana y precisión.
- gamer → posicionamiento estéreo y baja latencia.
- consumo general → balance y comodidad.

El texto del campo "reason" DEBE mencionar explícitamente:
"${profile.usage}"

=====================================================================
AUTO-VERIFICACIÓN INTERNA OBLIGATORIA
=====================================================================

Antes de generar el JSON final:

Verifica que:
- Las 3 recomendaciones cumplen exactamente el tipo físico requerido.
- Las 3 cumplen exactamente la conexión requerida.
- Ninguna supera el presupuesto.
- Son modelos reales.

Si alguna no cumple, corrígela antes de responder.

=====================================================================
FORMATO DE RESPUESTA (EXCLUSIVO)
=====================================================================

Responde únicamente en JSON válido:

{
  "high": {
    "brand": "",
    "model": "",
    "reason": "",
    "pros": ["", "", ""],
    "priceEstimate": ""
  },
  "mid": {
    "brand": "",
    "model": "",
    "reason": "",
    "pros": ["", "", ""],
    "priceEstimate": ""
  },
  "budget": {
    "brand": "",
    "model": "",
    "reason": "",
    "pros": ["", "", ""],
    "priceEstimate": ""
  }
}

NO agregues texto fuera del JSON.
`;

    const hfResponse = await fetch(
      "https://router.huggingface.co/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.HUGGINGFACE_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "meta-llama/Meta-Llama-3-8B-Instruct",
          messages: [
            {
              role: "system",
              content: "Responde exclusivamente en JSON válido y cumple TODAS las reglas."
            },
            { role: "user", content: prompt }
          ],
          temperature: 0.15,
          max_tokens: 900
        })
      }
    );

    if (!hfResponse.ok) {
      const errorText = await hfResponse.text();
      console.log("❌ Error HuggingFace:", errorText);
      return res.status(500).json({ error: "Error en HuggingFace" });
    }

    const data = await hfResponse.json();

    let content = data.choices?.[0]?.message?.content || "";

    // Limpieza de markdown
    content = content.replace(/```json|```/g, "").trim();

    // Extraer el JSON completo (ahora más robusto)
    const jsonStart = content.indexOf("{");
    const jsonEnd = content.lastIndexOf("}");

    if (jsonStart === -1 || jsonEnd === -1) {
      console.log("❌ No se encontró JSON válido en:", content);
      return res.status(500).json({ error: "Formato IA inválido" });
    }

    const cleanJson = content.substring(jsonStart, jsonEnd + 1);

    let recommendations;

    try {
      recommendations = JSON.parse(cleanJson);
    } catch (parseError) {
      console.log("❌ Error parseando JSON:", parseError);
      console.log("Contenido recibido:", cleanJson);
      return res.status(500).json({ error: "Error parseando respuesta IA" });
    }

    console.log("✅ Recomendaciones enviadas:", recommendations);

    return res.json({ recommendations });

  } catch (error) {
    console.log("❌ Error general:", error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Servidor de [n]dB corriendo en http://localhost:${PORT}`);
});