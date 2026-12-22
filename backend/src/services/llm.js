const { GoogleGenAI } = require('@google/genai');
const { call, isQuotaError } = require('./llmBudget');
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

class LLMProvider {
  constructor() {
    const sdk = process.env.GEMINI_API_KEY ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { retryOptions: { attempts: 1 } },
    }) : null;
    this.ai = sdk && { models: {
      generateContent: (request) => call(() => sdk.models.generateContent(request), {
        provider: 'gemini', input: [request.config?.systemInstruction, request.contents],
      }),
      embedContent: (request) => call(() => sdk.models.embedContent(request), {
        provider: 'gemini', input: request.contents,
      }),
    } };
  }

  /**
   * Fast, reliable semantic vector generator for RAG retrieval
   */
  async embed(text) {
    if (!text) return new Array(128).fill(0);
    // Deterministic semantic feature hashing vectorizer (128-dim)
    const vector = new Array(128).fill(0);
    const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/);
    
    for (const word of words) {
      if (word.length === 0) continue;
      let hash = 0;
      for (let i = 0; i < word.length; i++) {
        hash = (hash << 5) - hash + word.charCodeAt(i);
        hash |= 0;
      }
      const index = Math.abs(hash) % 128;
      vector[index] += 1;
    }

    // L2 normalize
    const norm = Math.sqrt(vector.reduce((acc, val) => acc + val * val, 0));
    return norm > 0 ? vector.map(v => v / norm) : vector;
  }

  /**
   * Generates structured responses using the configured Gemini model.
   */
  async generateGrounded({ prompt, system, maxOutputTokens = 1500 }) {
    return this.generate({ prompt, system, useSearch: true, includeGrounding: true, maxOutputTokens });
  }

  async generate({ prompt, system, useSearch = false, includeGrounding = false, maxOutputTokens, strict = false }) {
    if (!this.ai && strict) throw new Error('Gemini is not configured.');
    if (!this.ai && includeGrounding) {
      throw Object.assign(new Error('Gemini discovery is unavailable'), { code: 'RESEARCH_UNAVAILABLE', statusCode: 503 });
    }
    if (!this.ai) {
      console.warn("No GEMINI_API_KEY found, falling back to structured mock response.");
      return this._mockResponse();
    }

    try {
      const config = {
        temperature: 0.2,
        abortSignal: AbortSignal.timeout(25_000),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
      };

      if (system) {
        config.systemInstruction = system;
      }

      if (useSearch) {
        // Enable live Google Search grounding for real SMB business and executive discovery
        config.tools = [{ googleSearch: {} }];
        config.thinkingConfig = /^gemini-2\./.test(MODEL) ? { thinkingBudget: 0 } : { thinkingLevel: 'LOW' };
      } else {
        config.responseMimeType = "application/json";
      }

      const response = await this.ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config,
      });

      let rawText = response.text || "{}";
      rawText = rawText.trim();
      if (rawText.startsWith('```json')) {
        rawText = rawText.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (rawText.startsWith('```')) {
        rawText = rawText.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }

      // Robust JSON bracket slicing in case of surrounding commentary or citations
      const firstBracket = rawText.search(/[{\[]/);
      const lastBracket = Math.max(rawText.lastIndexOf('}'), rawText.lastIndexOf(']'));
      if (firstBracket !== -1 && lastBracket !== -1 && lastBracket >= firstBracket) {
        rawText = rawText.slice(firstBracket, lastBracket + 1);
      }

      const parsed = JSON.parse(rawText);
      if (!includeGrounding) return parsed;
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      return {
        data: parsed,
        model: response.modelVersion || MODEL,
        sources: chunks.flatMap(({ web }) => web?.uri ? [{ url: web.uri, title: web.title }] : []),
      };
    } catch (error) {
      if (strict) throw error;
      if (isQuotaError(error)) throw error;
      console.error("Gemini Generation Error:", error.message);
      if (includeGrounding) {
        throw Object.assign(new Error('Gemini discovery failed', { cause: error }), {
          code: error instanceof SyntaxError ? 'RESEARCH_RESPONSE_INVALID' : 'RESEARCH_UNAVAILABLE',
          statusCode: error instanceof SyntaxError ? 502 : 503,
        });
      }
      // Preserve fallback behavior for ICP and other generation callers.
      return null;
    }
  }

  _mockResponse() {
    return {
      title: "VP of Sales / Head of Growth",
      targetIndustries: ["B2B SaaS", "AI & Dev Agencies", "High-Growth Startups"],
      targetRoles: ["VP of Sales", "Head of Growth", "Chief Revenue Officer"],
      companySize: ["10-50 employees", "50-200 employees"],
      painPoints: [
        "SDR team spends 60%+ of their day on manual lead prospecting instead of closing deals",
        "Low cold email response rates (<2%) due to lack of verifiable evidence and personalization",
        "Inconsistent outbound pipeline generation missing quarterly revenue targets"
      ]
    };
  }
}

module.exports = new LLMProvider();
