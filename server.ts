import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const app = express();
const PORT = 3000;

// Increase JSON limit for base64 audio
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Shared Gemini client helper
let aiClient: GoogleGenAI | null = null;
function getGenAI() {
  // Use the new custom key name 'lexiumbilingue' or 'LEXIUMBILINGUE' as requested by the user
  const apiKey = (
    process.env.lexiumbilingue ||
    process.env.LEXIUMBILINGUE ||
    process.env.GEMINI_SERVICE_KEY || 
    process.env.GOOGLE_API_KEY || 
    process.env.API_KEY_GEMINI ||
    process.env.GEMINI_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY
  )?.trim();
  
  if (!apiKey) {
    const errorMsg = "A chave de API não foi detectada. Por favor, certifique-se de que você adicionou a Secret com o nome 'lexiumbilingue' ou 'LEXIUMBILINGUE' no menu Settings / Secrets do AI Studio (e também na Vercel/GitHub) e salvou corretamente.";
    console.error(errorMsg, "Env Keys found:", Object.keys(process.env).filter(k => k.toLowerCase().includes("key") || k.toLowerCase().includes("gemini") || k.toLowerCase() === "lexiumbilingue"));
    throw new Error(errorMsg);
  }
  
  if (!aiClient) {
    aiClient = new GoogleGenAI({ 
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Robust JSON parsing utility to deal with any comments or malformed trailing characters from AI
function cleanAndParseJSON(rawText: string) {
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return JSON.parse(rawText);
  }
  let str = jsonMatch[0];
  
  // Strip out single-line comments // ... but avoid breaking inside URL schemes (http:// or https://)
  str = str.replace(/(?:^|[^:])\/\/.*$/gm, (match) => {
    if (match.includes("http://") || match.includes("https://")) {
      return match;
    }
    return "";
  });
  
  // Strip out multi-line block comments /* ... */
  str = str.replace(/\/\*[\s\S]*?\*\//g, "");
  
  // Clean up trailing commas in objects or arrays
  str = str.replace(/,(\s*[\]}])/g, "$1");
  
  return JSON.parse(str);
}

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString(), env: process.env.NODE_ENV });
});

app.post("/api/evaluate", async (req, res) => {
  try {
    const { referenceText, base64Audio, mimeType, language } = req.body;
    if (!base64Audio) return res.status(400).json({ error: "Áudio não fornecido." });

    const ai = getGenAI();
    const isSpanish = language === 'es';
    const targetLang = isSpanish ? 'espanhol' : 'inglês';

    const prompt = `
      Você é um avaliador de proficiência em leitura de ${targetLang} para alunos do ensino fundamental 1 (anos iniciais). Sua principal tarefa é analisar gravações de áudio de crianças lendo e fornecer uma transcrição extremamente precisa, juntamente com uma análise detalhada dos erros de leitura.

      Input:
      1. Arquivo de áudio (incluído na mensagem).
      2. Texto de Referência do que a criança devia ler: "${referenceText}"

      Instruções para a Análise:
      1. Transcrição Precisa: Transcreva o áudio lido pelo aluno para texto em ${targetLang} (transcricao_completa) com a maior precisão possível.
      2. Comparação e Detecção de Erros de Leitura de Crianças:
         - Compare a transcricao_completa com o texto de referência fornecido.
         - Identifique palavras do texto de referência que foram omitidas ("omitida"), substituídas por outra palavra falada ("substituida"), ou se a criança inseriu palavras extras não presentes no texto de referência ("inserida").
         - Caso a criança tenha lido a palavra correta, mas com desvios significativos de pronúncia (por exemplo, gagueira, silabação pesada, ou pronúncia errada dos fonemas), marque o status como "mal_pronunciada" e explique o ocorrido com detalhes amigáveis em "detalhes_erro".
         - Se a palavra foi lida corretamente sem desvios, marque como "correta".
         - Se a criança gaguejar ou pausar e repetir a mesma palavra múltiplas vezes, considere a melhor tentativa da criança para avaliar o status (correta ou mal_pronunciada) e não marque duplicatas repetitivas como erros de inserção desnecessários, focando na proficiência geral da leitura.
      3. Segmentação por Palavra: Para cada palavra correspondente, indique uma aproximação razoável de tempo de início e fim no áudio (inicio_audio_ms, fim_audio_ms) baseado em fonação.
      4. Confiança: Forneça um nível de confiança realista para cada transcrição (0.0 a 1.0).
      5. Considerações Infantis: A voz e dicção de crianças do ensino fundamental 1 variam muito. Seja robusto a sotaques, timbres infantis finos e pequenas hesitações.

      Retorne obrigatoriamente um objeto JSON com esta estrutura exata de chaves e tipos:
      {
        "texto_de_referencia_utilizado": string,
        "transcricao_completa": string,
        "analise_por_palavra": [
          {
            "palavra_referencia": string | null,
            "palavra_lida_transcrita": string | null,
            "status": "correta" | "mal_pronunciada" | "substituida" | "omitida" | "inserida",
            "detalhes_erro": string | null,
            "confianca_transcricao": number | null,
            "inicio_audio_ms": number | null,
            "fim_audio_ms": number | null
          }
        ],
        "resumo_erros": {
          "total_palavras_referencia": number,
          "total_palavras_lidas_corretas": number,
          "total_erros": number,
          "erros_por_tipo": {
            "mal_pronunciada": number,
            "substituida": number,
            "omitida": number,
            "inserida": number
          }
        }
      }
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType || "audio/wav",
                data: base64Audio,
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    const text = response.text;
    if (!text) {
      console.error("Evaluate: AI returned empty response");
      throw new Error("O modelo AI não retornou resposta.");
    }
    
    try {
      res.json(cleanAndParseJSON(text));
    } catch (parseError) {
      console.error("Evaluate: JSON Parse Error. Raw text:", text);
      res.status(500).json({ 
        error: "Erro ao processar a resposta da AI.", 
        details: text.length > 200 ? text.substring(0, 200) + "..." : text
      });
    }
  } catch (error: any) {
    console.error("Evaluate Route Error:", error);
    res.status(500).json({ error: error.message || "Erro na avaliação." });
  }
});

app.post("/api/evaluate-neurospot", async (req, res) => {
  try {
    const { targetWords, base64Audio, mimeType, language } = req.body;
    if (!base64Audio) return res.status(400).json({ error: "Áudio não fornecido." });

    const ai = getGenAI();
    const isSpanish = language === 'es';
    const targetLang = isSpanish ? 'Espanhol' : 'Inglês';

    const prompt = `
      Você atuará como um "detector de palavras-chave" altamente configurável de alto desempenho para áudio em ${targetLang}, focado em identificar a presença de palavras específicas em uma gravação de áudio de alunos neurodivergentes de idade infantil e não alfabetizados. A avaliação de áudio deve ser feita estritamente considerando regras de pronúncia em ${targetLang}.

      Input:
      1. Arquivo de áudio (incluído na mensagem).
      2. Lista de palavras-alvo (palavras_alvo_esperadas): [${targetWords.join(", ")}]

      Instruções para a Análise:
      1. Foco Exclusivo nas Palavras-Alvo: Identifique a presença de QUALQUER palavra da lista alvo no áudio.
      2. Altíssima Tolerância Fonética: Alunos neurodivergentes e em processo de alfabetização podem pronunciar fonemas de forma incompleta, espelhada, com vocalização distorcida ou com tempo arrastado. Demonstre alta tolerância a essas variações e sotaques, identificando a real intenção semântica com o melhor discernimento possível de acordo com as pronúncias típicas de ${targetLang}.
      3. Filtragem de Ruído: Ignore sons de choro, batidas, vocalizações desconexas, hesitações de fala ou palavras fora dos alvos esperados.
      4. Detecção de Múltiplas Ocorrências: Se a criança disser a mesma palavra-alvo mais de uma vez ou tentar se autocorrigir, registre cada uma das ocorrências ou junte-as na ocorrência com melhor confiança.
      5. Confiança e Timestamps: Forneça um score de confiança (0.0 a 1.0) e uma marcação rica em milissegundos para o início e fim de cada detecção no áudio.

      Especificidade do campo palavras_detectadas_por_tipo:
      Mapeie cada palavra informada na lista de palavras_alvo_esperadas para a quantidade correspondente de vezes que ela foi detectada com confiança (0 se não foi detectada). Nunca insira comentários no JSON de resposta.

      Retorne obrigatoriamente um objeto JSON com esta estrutura exata de chaves e tipos:
      {
        "palavras_alvo_esperadas": [string],
        "palavras_reconhecidas": [
          {
            "palavra": string,
            "confianca": number,
            "timestamp_inicio_ms": number,
            "timestamp_fim_ms": number
          }
        ],
        "resumo_deteccao": {
          "total_palavras_alvo_esperadas": number,
          "total_palavras_detectadas_com_sucesso": number,
          "palavras_detectadas_por_tipo": {}
        },
        "observacoes_adicionais": string
      }
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType || "audio/wav",
                data: base64Audio,
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    const text = response.text;
    if (!text) {
      console.error("NeuroSpot: AI returned empty response");
      throw new Error("O modelo AI não retornou resposta.");
    }
    
    try {
      res.json(cleanAndParseJSON(text));
    } catch (parseError) {
      console.error("NeuroSpot: JSON Parse Error. Raw text:", text);
      res.status(500).json({ 
        error: "Erro ao processar a resposta NeuroSpot.", 
        details: text.length > 200 ? text.substring(0, 200) + "..." : text
      });
    }
  } catch (error: any) {
    console.error("NeuroSpot Route Error:", error);
    res.status(500).json({ error: error.message || "Erro no NeuroSpot." });
  }
});

// Global Error Handler
app.use((err: any, req: any, res: any, next: any) => {
  console.error("Global Server Error:", err);
  res.status(err.status || 500).json({
    error: "Erro interno no servidor.",
    message: err.message || "Unknown error"
  });
});

// Setup Vite or Static File Serving
async function setupMiddlewares() {
  if (process.env.VERCEL === "1") {
    // Vercel routes static assets and the frontend index.html automatically using vercel.json.
    // We completely bypass static and fallback middleware inside the serverless Express function.
    return;
  }

  if (process.env.NODE_ENV !== "production") {
    // Prevent Vercel dynamic trace tools from bundle-analyzing and pulling 'vite' development-only
    // assets into the serverless functions by using a dynamic string variable.
    const viteName = "vite";
    const { createServer: createViteServer } = await import(viteName);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // The rewrite in vercel.json handles the SPA fallback, 
    // but in a custom server we still need this for non-Vercel prod runs.
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.sendFile(path.join(distPath, "index.html"), (err) => {
        if (err) res.status(404).send("Not found");
      });
    });
  }
}

setupMiddlewares();

// Start server if not in Vercel
if (process.env.VERCEL !== "1") {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server started on port ${PORT}`);
  });
}

export default app;
