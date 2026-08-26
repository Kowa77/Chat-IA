import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import { GoogleGenAI } from "@google/genai";

const app = express();

// Aumentamos el límite para permitir adjuntos en Base64 (imágenes y PDFs)
app.use(express.json({ limit: "20mb" }));
app.use(cors());

const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: apiKey || "" });

const PRIMARY_MODEL = "gemini-3.6-flash";
const FALLBACK_MODEL = "gemini-1.5-flash"; // Modelo de respaldo en caso de error 503

// Función auxiliar para gestionar el streaming con tolerancia a fallos
async function getStreamWithFallback(contents) {
  try {
    return await ai.models.generateContentStream({
      model: PRIMARY_MODEL,
      contents: contents,
    });
  } catch (error) {
    if (
      error.status === 503 ||
      error.message?.includes("503") ||
      error.message?.includes("UNAVAILABLE")
    ) {
      console.warn(
        `⚠️ ${PRIMARY_MODEL} saturado (503). Conmutando a ${FALLBACK_MODEL}...`,
      );
      return await ai.models.generateContentStream({
        model: FALLBACK_MODEL,
        contents: contents,
      });
    }
    throw error;
  }
}

app.post("/api/chat-stream", async (req, res) => {
  const { prompt, fileBase64, mimeType } = req.body;

  if (!prompt && !fileBase64) {
    return res
      .status(400)
      .json({ error: "Se requiere al menos un prompt o un archivo." });
  }

  try {
    // 1. Cabeceras inmediatas anti-buffering para SSE
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    // 2. Construir la estructura multimodal
    const contents = [];

    if (fileBase64 && mimeType) {
      contents.push({
        inlineData: {
          data: fileBase64,
          mimeType: mimeType,
        },
      });
    }

    if (prompt) {
      contents.push(prompt);
    }

    // 3. Conteo de tokens en segundo plano (asíncrono, sin await para no frenar el stream)
    ai.models
      .countTokens({ model: PRIMARY_MODEL, contents: contents })
      .then((countResponse) => {
        if (!res.writableEnded) {
          res.write(
            `data: ${JSON.stringify({ type: "input_tokens", count: countResponse.totalTokens })}\n\n`,
          );
        }
      })
      .catch((err) => console.warn("⚠️ Error en conteo rápido:", err.message));

    // 4. Iniciar streaming con fallback ante saturación
    const responseStream = await getStreamWithFallback(contents);

    for await (const chunk of responseStream) {
      if (chunk.text) {
        res.write(
          `data: ${JSON.stringify({ type: "text", text: chunk.text })}\n\n`,
        );
      }

      if (chunk.usageMetadata) {
        res.write(
          `data: ${JSON.stringify({
            type: "usage_metadata",
            outputTokens: chunk.usageMetadata.candidatesTokenCount,
            totalTokens: chunk.usageMetadata.totalTokenCount,
          })}\n\n`,
        );
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    console.error("❌ Error en servidor:", error.message);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    } else {
      res.write(
        `data: ${JSON.stringify({ type: "error", message: error.message })}\n\n`,
      );
      res.end();
    }
  }
});

const PORT = 3005;
app.listen(PORT, () => {
  console.log(`🚀 SERVIDOR ACTIVO EN http://localhost:${PORT}`);
});
