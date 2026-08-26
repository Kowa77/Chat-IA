import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import { GoogleGenAI } from "@google/genai";

const app = express();

app.use(express.json({ limit: "20mb" }));
app.use(cors());

const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: apiKey || "" });

// MODELOS VÁLIDOS Y ACTIVOS PARA @google/genai
const PRIMARY_MODEL = "gemini-3.6-flash";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";

async function getStreamWithFallback(contents) {
  try {
    return await ai.models.generateContentStream({
      model: PRIMARY_MODEL,
      contents: contents,
    });
  } catch (error) {
    console.warn(
      `⚠️ Error en ${PRIMARY_MODEL}, cambiando a fallback...`,
      error.message,
    );
    return await ai.models.generateContentStream({
      model: FALLBACK_MODEL,
      contents: contents,
    });
  }
}

app.post("/api/chat-stream", async (req, res) => {
  const { messages, fileBase64, mimeType } = req.body;

  if ((!messages || !messages.length) && !fileBase64) {
    return res
      .status(400)
      .json({ error: "Se requiere al menos un mensaje o un archivo." });
  }

  try {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    const recentMessages = (messages || []).slice(-20);

    const contents = recentMessages.map((msg, index) => {
      const isLastMessage = index === recentMessages.length - 1;
      const parts = [];

      if (isLastMessage && fileBase64 && mimeType) {
        parts.push({
          inlineData: {
            data: fileBase64,
            mimeType: mimeType,
          },
        });
      }

      if (msg.text) {
        parts.push({ text: msg.text });
      }

      return {
        role: msg.role === "user" ? "user" : "model",
        parts: parts,
      };
    });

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
