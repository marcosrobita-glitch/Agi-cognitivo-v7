// Massive Knowledge Scraper, Free Real-Time API Collector & Causal Graph Generator - Cognitive AGI v7.1
import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import { WeightNode, WeightEdge } from "./rewritableGraph";
import { safePublicFetchText } from "../utils/safePublicFetch";

export interface RealTimeKnowledgeSource {
  provider: "wikipedia_es" | "wikipedia_en" | "duckduckgo" | "arxiv" | "hackernews" | "web_scrape";
  title: string;
  url: string;
  snippet: string;
  causalRole: "evidencia" | "mecanismo" | "restriccion" | "aplicacion" | "hipotesis";
}

export interface GeneratedMassiveKnowledge {
  topic: string;
  domain: string;
  timestamp: number;
  nodes: WeightNode[];
  edges: WeightEdge[];
  summary: string;
  facts: string[];
  sources: RealTimeKnowledgeSource[];
  causalChains: string[];
  agentReport: string;
  pythonScript: string;
  nodeScript: string;
  bashScript: string;
}

function sanitizeTopicInput(rawTopic: string): string {
  let clean = (rawTopic || "").trim();
  // Prevent nested "Matrioshka" wrapping if user passes previously synthesized module/script text
  if (clean.includes("SynthesizedModule") || clean.includes("INYECTOR DE CONOCIMIENTO MASIVO")) {
    const promptMatch = clean.match(/prompt["']?\s*:\s*["']([\s\S]{15,240}?)["']/i);
    const temaMatch = clean.match(/Tema:\s*([^\n/]{4,120})/i);
    clean = (promptMatch?.[1] || temaMatch?.[1] || clean).replace(/\\"/g, '"');
  }
  clean = clean.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (clean.length > 110) {
    clean = clean.slice(0, 110).trim();
  }
  return clean || "Sistemas Distribuidos";
}

function makeShortNodeId(topic: string, concept: string, idx: number): string {
  const hash8 = crypto
    .createHash("sha256")
    .update(`${topic}:${concept}:${Date.now()}:${idx}`)
    .digest("hex")
    .slice(0, 8);
  const slug = concept
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 26) || `n${idx}`;
  return `node_${slug}_${hash8}_${idx}`;
}

function stripHtmlClean(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export class KnowledgeScraperEngine {
  private getAiClient(): GoogleGenAI | null {
    const key = process.env.GEMINI_API_KEY;
    if (key && key.trim().length > 0) {
      return new GoogleGenAI({ apiKey: key.trim() });
    }
    return null;
  }

  /**
   * Consulta en paralelo APIs gratuitas y sin key + scraping web seguro para obtener evidencia real.
   */
  public async fetchRealTimeSources(
    topic: string,
    targetUrl?: string
  ): Promise<RealTimeKnowledgeSource[]> {
    const sources: RealTimeKnowledgeSource[] = [];
    const encodedQ = encodeURIComponent(topic);

    const tasks: Array<Promise<RealTimeKnowledgeSource[]>> = [
      // 1. Wikipedia ES Search + Extract API
      this.fetchWikipediaSources(topic, "es"),
      // 2. Wikipedia EN Search + Extract API
      this.fetchWikipediaSources(topic, "en"),
      // 3. DuckDuckGo Instant Answer API
      this.fetchDuckDuckGoSources(encodedQ),
      // 4. arXiv Scientific Abstracts API
      this.fetchArxivSources(encodedQ),
      // 5. HackerNews Algolia Engineering API
      this.fetchHackerNewsSources(encodedQ)
    ];

    if (targetUrl && targetUrl.trim().length > 4) {
      tasks.push(this.fetchCleanWebPageSource(targetUrl.trim(), topic));
    }

    const settled = await Promise.allSettled(tasks);
    const seenSnippets = new Set<string>();

    for (const res of settled) {
      if (res.status === "fulfilled" && Array.isArray(res.value)) {
        for (const item of res.value) {
          const fingerprint = `${item.title.toLowerCase()}::${item.snippet.slice(0, 60).toLowerCase()}`;
          if (!seenSnippets.has(fingerprint) && item.snippet.length >= 30) {
            seenSnippets.add(fingerprint);
            sources.push(item);
          }
        }
      }
    }

    // If web page URL wasn't given, scrape the top clean Wikipedia/web URL for richer facts if sources are scarce
    if (sources.length < 4) {
      const topWikiUrl = sources.find((s) => s.url.startsWith("https://"))?.url;
      if (topWikiUrl) {
        try {
          const extra = await this.fetchCleanWebPageSource(topWikiUrl, topic);
          for (const item of extra) {
            if (sources.length < 18) sources.push(item);
          }
        } catch {}
      }
    }

    return sources;
  }

  private async fetchWikipediaSources(
    topic: string,
    lang: "es" | "en"
  ): Promise<RealTimeKnowledgeSource[]> {
    const out: RealTimeKnowledgeSource[] = [];
    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&format=json&srlimit=3`;
    const searchRes = await fetch(searchUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { "User-Agent": "CognitiveAGI-ResearchBot/7.1" }
    });
    if (!searchRes.ok) return out;
    const searchJson: any = await searchRes.json();
    const hits = searchJson?.query?.search || [];
    if (!Array.isArray(hits) || hits.length === 0) return out;

    const pageIds = hits.map((h: any) => h.pageid).filter(Boolean).slice(0, 3).join("|");
    if (!pageIds) return out;

    const extractUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|info&inprop=url&exintro=1&explaintext=1&pageids=${pageIds}&format=json`;
    const extractRes = await fetch(extractUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { "User-Agent": "CognitiveAGI-ResearchBot/7.1" }
    });
    if (!extractRes.ok) return out;
    const extractJson: any = await extractRes.json();
    const pages = extractJson?.query?.pages || {};

    let idx = 0;
    for (const p of Object.values<any>(pages)) {
      const rawExtract = String(p?.extract || "").replace(/\s+/g, " ").trim();
      if (!rawExtract || rawExtract.length < 40) continue;
      // Split long intro into focused factual chunks so nodes stay dense & distinct
      const sentences = rawExtract.split(/(?<=[.!?])\s+/).filter((s) => s.length > 35);
      const firstChunk = sentences.slice(0, 3).join(" ").slice(0, 420);
      const secondChunk = sentences.slice(3, 6).join(" ").slice(0, 420);
      const pageTitle = String(p.title || topic);
      const pageUrl = String(p.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/\s+/g, "_"))}`);

      out.push({
        provider: lang === "es" ? "wikipedia_es" : "wikipedia_en",
        title: pageTitle,
        url: pageUrl,
        snippet: firstChunk,
        causalRole: idx === 0 ? "evidencia" : "mecanismo"
      });
      if (secondChunk.length >= 60) {
        out.push({
          provider: lang === "es" ? "wikipedia_es" : "wikipedia_en",
          title: `${pageTitle} — Mecanismo / Detalle`,
          url: pageUrl,
          snippet: secondChunk,
          causalRole: "mecanismo"
        });
      }
      idx++;
    }
    return out;
  }

  private async fetchDuckDuckGoSources(encodedQ: string): Promise<RealTimeKnowledgeSource[]> {
    const out: RealTimeKnowledgeSource[] = [];
    const ddgUrl = `https://api.duckduckgo.com/?q=${encodedQ}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(ddgUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { "User-Agent": "CognitiveAGI-ResearchBot/7.1" }
    });
    if (!res.ok) return out;
    const data: any = await res.json();

    if (data?.AbstractText && String(data.AbstractText).trim().length > 35) {
      out.push({
        provider: "duckduckgo",
        title: String(data.Heading || "Síntesis DuckDuckGo"),
        url: String(data.AbstractURL || "https://duckduckgo.com"),
        snippet: String(data.AbstractText).trim().slice(0, 460),
        causalRole: "evidencia"
      });
    }

    const related = Array.isArray(data?.RelatedTopics) ? data.RelatedTopics : [];
    for (const item of related.slice(0, 5)) {
      if (item?.Text && item?.FirstURL) {
        const txt = String(item.Text).trim();
        if (txt.length >= 35) {
          out.push({
            provider: "duckduckgo",
            title: txt.split(" - ")[0].slice(0, 75),
            url: String(item.FirstURL),
            snippet: txt.slice(0, 380),
            causalRole: "aplicacion"
          });
        }
      }
    }
    return out;
  }

  private async fetchArxivSources(encodedQ: string): Promise<RealTimeKnowledgeSource[]> {
    const out: RealTimeKnowledgeSource[] = [];
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodedQ}&max_results=4`;
    const res = await fetch(arxivUrl, {
      signal: AbortSignal.timeout(5000),
      headers: { "User-Agent": "CognitiveAGI-ResearchBot/7.1" }
    });
    if (!res.ok) return out;
    const xml = await res.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];

    for (const entry of entries.slice(0, 4)) {
      const title = (entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "").replace(/\s+/g, " ").trim();
      const summary = (entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] || "").replace(/\s+/g, " ").trim();
      const link = (entry.match(/<id>([\s\S]*?)<\/id>/)?.[1] || "").trim();
      if (title && summary.length >= 40) {
        out.push({
          provider: "arxiv",
          title: `Paper arXiv: ${title.slice(0, 95)}`,
          url: link || "https://arxiv.org",
          snippet: summary.slice(0, 440),
          causalRole: "hipotesis"
        });
      }
    }
    return out;
  }

  private async fetchHackerNewsSources(encodedQ: string): Promise<RealTimeKnowledgeSource[]> {
    const out: RealTimeKnowledgeSource[] = [];
    const hnUrl = `https://hn.algolia.com/api/v1/search?query=${encodedQ}&tags=story&hitsPerPage=4`;
    const res = await fetch(hnUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { "User-Agent": "CognitiveAGI-ResearchBot/7.1" }
    });
    if (!res.ok) return out;
    const data: any = await res.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];

    for (const hit of hits) {
      const title = String(hit.title || "").trim();
      const storyUrl = String(hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`);
      const points = Number(hit.points || 0);
      const comments = Number(hit.num_comments || 0);
      if (title.length >= 10) {
        const snippet = hit.story_text
          ? stripHtmlClean(String(hit.story_text)).slice(0, 380)
          : `Discusión técnica en HackerNews sobre "${title}" (${points} pts, ${comments} comentarios). Fuente: ${storyUrl}`;
        out.push({
          provider: "hackernews",
          title: `HN: ${title.slice(0, 90)}`,
          url: storyUrl,
          snippet,
          causalRole: "restriccion"
        });
      }
    }
    return out;
  }

  private async fetchCleanWebPageSource(
    targetUrl: string,
    topic: string
  ): Promise<RealTimeKnowledgeSource[]> {
    const out: RealTimeKnowledgeSource[] = [];
    const fetched = await safePublicFetchText(targetUrl, { timeoutMs: 5500, maxBytes: 800_000 });
    const titleMatch = fetched.text.match(/<title[^>]*>([^<]+)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].trim() : topic;

    const paragraphs: string[] = [];
    const pMatches = fetched.text.matchAll(/<(?:p|h2|h3|li)[^>]*>([\s\S]*?)<\/(?:p|h2|h3|li)>/gi);
    for (const match of pMatches) {
      const cleanP = stripHtmlClean(match[1]);
      if (cleanP.length >= 70 && !cleanP.toLowerCase().includes("cookie")) {
        paragraphs.push(cleanP);
      }
      if (paragraphs.length >= 6) break;
    }

    if (paragraphs.length === 0) {
      const fallbackText = stripHtmlClean(fetched.text).slice(0, 600);
      if (fallbackText.length >= 50) paragraphs.push(fallbackText);
    }

    paragraphs.forEach((p, idx) => {
      out.push({
        provider: "web_scrape",
        title: `${pageTitle.slice(0, 65)} #${idx + 1}`,
        url: fetched.url,
        snippet: p.slice(0, 420),
        causalRole: idx === 0 ? "evidencia" : idx % 2 === 0 ? "aplicacion" : "mecanismo"
      });
    });
    return out;
  }

  public async scrapeAndGenerateScript(
    rawTopic: string,
    targetDomain: string = "general",
    depth: number = 15,
    targetUrl?: string
  ): Promise<GeneratedMassiveKnowledge> {
    const topic = sanitizeTopicInput(rawTopic);
    const domain = (targetDomain || "general").trim().slice(0, 40) || "general";
    const boundedDepth = Math.min(35, Math.max(5, Number(depth) || 15));

    // 1. Fetch real-time internet data from free APIs + clean scraper FIRST
    const sources = await this.fetchRealTimeSources(topic, targetUrl);

    // 2. Build factual causal nodes & edges (optionally enriched by Gemini if key works, otherwise 100% deterministic from real scraped data)
    let summaryText = "";
    let factsExtracted: string[] = [];
    const nodes: WeightNode[] = [];
    const edges: WeightEdge[] = [];

    if (sources.length > 0) {
      summaryText = `Informe causal basado en ${sources.length} fuentes reales de internet (Wikipedia, DuckDuckGo, arXiv, HackerNews${targetUrl ? ", Web Scrape" : ""}) para "${topic}" en el dominio "${domain}".`;
      factsExtracted = sources
        .slice(0, 12)
        .map((s) => `[${s.provider.toUpperCase()}] ${s.title}: ${s.snippet.slice(0, 220)}`);
    } else {
      summaryText = `Síntesis estructural para "${topic}" (${domain}) sin fuentes externas alcanzables en este ciclo.`;
      factsExtracted = [
        `Definición operativa y alcance de ${topic} dentro del dominio ${domain}.`,
        `Evaluación de restricciones técnicas, causalidad y pasos pragmáticos de resolución.`
      ];
    }

    // Optional Gemini refinement ONLY if configured, strictly bounded to 3000ms so real-time scraping never hangs
    const ai = this.getAiClient();
    let aiConcepts: Array<{ name: string; importance: number; value: number; context: string; causalRole?: string }> = [];
    if (ai && sources.length > 0) {
      try {
        const evidenceDigest = sources
          .slice(0, 8)
          .map((s, i) => `(${i + 1}) [${s.provider}] ${s.title}: ${s.snippet}`)
          .join("\n");

        const geminiPromise = ai.models.generateContent({
          model: "gemini-3.8-flash",
          contents: `Eres el motor de estructuración causal de Cognitive AGI.
Basándote EXCLUSIVAMENTE en la siguiente evidencia real recuperada de internet sobre "${topic}" (dominio: "${domain}"):

${evidenceDigest}

Genera JSON estricto con:
1. "summary": resumen técnico preciso (2-3 frases) sintetizando la evidencia real.
2. "facts": arreglo de 6 a 10 hechos concretos verificados en la evidencia.
3. "concepts": arreglo de ${Math.min(boundedDepth, 10)} nodos causales con {"name": string, "importance": number, "value": number, "context": string, "causalRole": "evidencia"|"mecanismo"|"restriccion"|"aplicacion"|"hipotesis"}.
Devuelve SOLO JSON válido.`
        });

        let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(() => reject(new Error("Gemini enrichment timeout (3000ms)")), 3000);
        });

        const response = await Promise.race([geminiPromise, timeoutPromise]).finally(() => {
          if (timeoutHandle) clearTimeout(timeoutHandle);
        });

        const rawText = response?.text || "";
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.summary) summaryText = String(parsed.summary);
          if (Array.isArray(parsed.facts) && parsed.facts.length > 0) {
            factsExtracted = parsed.facts.map(String);
          }
          if (Array.isArray(parsed.concepts)) {
            aiConcepts = parsed.concepts;
          }
        }
      } catch (e: any) {
        console.warn("[KnowledgeScraper] Gemini enrichment skipped, using direct multi-API causal builder:", e?.message || e);
      }
    }

    // Create Root Anchor Node for the topic
    const now = Date.now();
    const rootNodeId = makeShortNodeId(topic, `raiz_${topic.slice(0, 20)}`, 0);
    nodes.push({
      id: rootNodeId,
      value: 0.94,
      domain,
      importance: 0.96,
      confidence: sources.length > 0 ? 0.95 : 0.78,
      context: summaryText,
      usage_count: 1,
      last_used: now,
      connections: [],
      metadata: {
        concept: topic,
        topic,
        causalRole: "evidencia",
        real_source: sources.length > 0,
        injected_massive: true,
        sourceName: "Síntesis Multi-Fuente",
        facts: factsExtracted.slice(0, 5)
      }
    });

    // Add real source-backed nodes
    const sourceSlice = sources.slice(0, Math.max(4, boundedDepth - 1 - aiConcepts.length));
    sourceSlice.forEach((src, i) => {
      const idx = i + 1;
      const nodeId = makeShortNodeId(topic, src.title, idx);
      nodes.push({
        id: nodeId,
        value: Number((0.68 + ((i * 7) % 25) * 0.01).toFixed(2)),
        domain,
        importance: src.causalRole === "evidencia" ? 0.91 : src.causalRole === "mecanismo" ? 0.87 : 0.82,
        confidence: src.provider === "arxiv" || src.provider.startsWith("wikipedia") ? 0.93 : 0.86,
        context: src.snippet,
        usage_count: 1,
        last_used: now,
        connections: [],
        metadata: {
          concept: src.title,
          topic,
          causalRole: src.causalRole,
          sourceName: src.provider,
          sourceUrl: src.url,
          real_source: true,
          injected_massive: true
        }
      });
    });

    // Add AI-synthesized or pragmatic analytical nodes (if depth allows)
    aiConcepts.forEach((c, i) => {
      if (nodes.length >= boundedDepth) return;
      const idx = nodes.length;
      const cName = String(c.name || `Concepto_${idx}`).slice(0, 70);
      const nodeId = makeShortNodeId(topic, cName, idx);
      nodes.push({
        id: nodeId,
        value: typeof c.value === "number" ? Number(c.value.toFixed(2)) : 0.78,
        domain,
        importance: typeof c.importance === "number" ? Number(c.importance.toFixed(2)) : 0.84,
        confidence: 0.91,
        context: String(c.context || `${topic} - ${cName}`).slice(0, 420),
        usage_count: 1,
        last_used: now,
        connections: [],
        metadata: {
          concept: cName,
          topic,
          causalRole: c.causalRole || "aplicacion",
          sourceName: "Síntesis Causal",
          real_source: true,
          injected_massive: true
        }
      });
    });

    // Ensure at least a Pragmatic Decision & Risk/Constraint node if depth still has room
    if (nodes.length < Math.min(boundedDepth, 6)) {
      const idx = nodes.length;
      nodes.push({
        id: makeShortNodeId(topic, "evaluacion_pragmatica", idx),
        value: 0.84,
        domain,
        importance: 0.88,
        confidence: 0.9,
        context: `Evaluación pragmática para "${topic}": contrastar evidencia empírica recolectada (${sources.length} fuentes), validar restricciones técnicas y formular pasos ejecutables verificables.`,
        usage_count: 1,
        last_used: now,
        connections: [],
        metadata: {
          concept: `Resolución Pragmática: ${topic.slice(0, 35)}`,
          topic,
          causalRole: "aplicacion",
          real_source: sources.length > 0,
          injected_massive: true,
          sourceName: "Pipeline Pragmático"
        }
      });
    }

    // 3. Build structured causal edges (Root -> Evidence -> Mechanisms -> Constraints/Applications)
    const causalChains: string[] = [];
    for (let i = 1; i < nodes.length; i++) {
      const targetNode = nodes[i];
      const role = String(targetNode.metadata?.causalRole || "evidencia");
      const rel: WeightEdge["relationship_type"] =
        role === "restriccion"
          ? "inhibits"
          : role === "mecanismo"
          ? "activates"
          : role === "hipotesis"
          ? "modulates"
          : "contextualizes";

      const weight = rel === "inhibits" ? -0.45 : Number((0.65 + (i % 4) * 0.07).toFixed(2));
      const rootEdge: WeightEdge = {
        id: `edge_${rootNodeId}_${targetNode.id}`,
        source_id: rootNodeId,
        target_id: targetNode.id,
        weight,
        relationship_type: rel,
        strength: 0.82,
        confidence: 0.9,
        domain,
        usage_count: 1,
        last_used: now,
        metadata: { topic }
      };
      edges.push(rootEdge);
      causalChains.push(
        `[${nodes[0].metadata.concept}] --(${rel}, w=${weight})--> [${targetNode.metadata.concept}]`
      );

      // Connect consecutive analytical chain links across roles (Evidence -> Mechanism -> Application)
      if (i > 1) {
        const prevNode = nodes[i - 1];
        const chainRel: WeightEdge["relationship_type"] =
          role === "aplicacion" ? "activates" : "contextualizes";
        const chainWeight = Number((0.72 + ((i * 3) % 20) * 0.01).toFixed(2));
        edges.push({
          id: `edge_${prevNode.id}_${targetNode.id}`,
          source_id: prevNode.id,
          target_id: targetNode.id,
          weight: chainWeight,
          relationship_type: chainRel,
          strength: 0.78,
          confidence: 0.88,
          domain,
          usage_count: 1,
          last_used: now,
          metadata: { topic }
        });
      }
    }

    const agentReport = this.buildAgentReport(topic, domain, summaryText, nodes, causalChains, sources);

    return this.buildKnowledgePackage(
      topic,
      domain,
      summaryText,
      factsExtracted,
      sources,
      causalChains,
      agentReport,
      nodes,
      edges
    );
  }

  private buildAgentReport(
    topic: string,
    domain: string,
    summary: string,
    nodes: WeightNode[],
    causalChains: string[],
    sources: RealTimeKnowledgeSource[]
  ): string {
    const evidenceLines = nodes.slice(0, 12).map((n, i) => {
      const role = String(n.metadata?.causalRole || "dato").toUpperCase();
      const title = n.metadata?.concept || n.id;
      const url = n.metadata?.sourceUrl ? ` — ${n.metadata.sourceUrl}` : "";
      return `${i + 1}. [${role}] **${title}** (imp=${n.importance.toFixed(2)}, conf=${n.confidence.toFixed(2)}${url})\n   ${n.context}`;
    });

    const uniqueSourceUrls = Array.from(
      new Set(sources.map((s) => `- [${s.provider}] ${s.title}: ${s.url}`))
    ).slice(0, 10);

    return [
      `# Informe Contextual Multi-Fuente para Agente LLM`,
      `- **Tema:** ${topic}`,
      `- **Dominio:** ${domain}`,
      `- **Nodos Factuales:** ${nodes.length} | **Fuentes Reales:** ${sources.length}`,
      ``,
      `## 1. Síntesis Ejecutiva`,
      summary,
      ``,
      `## 2. Evidencia y Conceptos Verificados por Nodo`,
      ...evidenceLines,
      ``,
      `## 3. Mapa Causal para Recorrido de Inferencia`,
      ...(causalChains.length > 0 ? causalChains.slice(0, 12) : ["Sin aristas registradas."]),
      ``,
      `## 4. Fuentes Consultadas en Tiempo Real`,
      ...(uniqueSourceUrls.length > 0 ? uniqueSourceUrls : ["- Sin URLs externas disponibles en este ciclo."])
    ].join("\n");
  }

  private buildKnowledgePackage(
    topic: string,
    domain: string,
    summary: string,
    facts: string[],
    sources: RealTimeKnowledgeSource[],
    causalChains: string[],
    agentReport: string,
    nodes: WeightNode[],
    edges: WeightEdge[]
  ): GeneratedMassiveKnowledge {
    const pythonScript = this.generatePythonScript(topic, domain, summary, nodes, edges);
    const nodeScript = this.generateNodeScript(topic, domain, summary, nodes, edges);
    const bashScript = this.generateBashScript(topic, domain, nodes, edges);

    return {
      topic,
      domain,
      timestamp: Date.now(),
      nodes,
      edges,
      summary,
      facts,
      sources,
      causalChains,
      agentReport,
      pythonScript,
      nodeScript,
      bashScript
    };
  }

  private generatePythonScript(
    topic: string,
    domain: string,
    summary: string,
    nodes: WeightNode[],
    edges: WeightEdge[]
  ): string {
    return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
🧬 INYECTOR Y RECORREDOR CAUSAL DE CONOCIMIENTO REAL - COGNITIVE AGI v7.1
Tema: ${topic}
Dominio: ${domain}
Total Nodos: ${nodes.length} | Aristas Causales: ${edges.length}
Fecha: ${new Date().toISOString()}
"""

import json
import urllib.request
import urllib.error

BASE_URL = "http://localhost:3000"

KNOWLEDGE_PAYLOAD = ${JSON.stringify({ topic, domain, summary, nodes, edges }, null, 2)}

def post_json(path, body):
    data_bytes = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data_bytes,
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))

def main():
    print(f"📌 Inyectando {len(KNOWLEDGE_PAYLOAD['nodes'])} nodos factuales para: {KNOWLEDGE_PAYLOAD['topic']}")
    try:
        inject_res = post_json("/api/graph/inject", KNOWLEDGE_PAYLOAD)
        print("✅ Inyección OK:", inject_res)
        traverse_res = post_json("/api/graph/traverse", {
            "query": KNOWLEDGE_PAYLOAD["topic"],
            "domain": KNOWLEDGE_PAYLOAD["domain"],
            "maxNodes": 10,
            "maxHops": 2
        })
        print("\\n🧭 Briefing Causal listo para LLM:\\n")
        print(traverse_res.get("traversal", {}).get("agentBriefing", ""))
    except urllib.error.URLError as e:
        print(f"⚠️ No se pudo conectar con {BASE_URL}: {e}")
        with open("injected_knowledge.json", "w", encoding="utf-8") as f:
            json.dump(KNOWLEDGE_PAYLOAD, f, indent=2, ensure_ascii=False)
        print("📁 Payload guardado en injected_knowledge.json")

if __name__ == "__main__":
    main()
`;
  }

  private generateNodeScript(
    topic: string,
    domain: string,
    summary: string,
    nodes: WeightNode[],
    edges: WeightEdge[]
  ): string {
    return `// 🧬 INYECTOR & TRAVERSAL CAUSAL NODE.JS - COGNITIVE AGI v7.1
// Tema: ${topic} (${domain})

const BASE_URL = process.env.AGI_BASE_URL || "http://localhost:3000";

const payload = ${JSON.stringify({ topic, domain, summary, nodes, edges }, null, 2)};

async function main() {
  console.log("🚀 Inyectando grafo con evidencia real para:", payload.topic);
  const injectRes = await fetch(\`\${BASE_URL}/api/graph/inject\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const injectJson = await injectRes.json();
  console.log("✅ Grafo actualizado:", injectJson);

  const traverseRes = await fetch(\`\${BASE_URL}/api/graph/traverse\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: payload.topic,
      domain: payload.domain,
      maxNodes: 10,
      maxHops: 2
    })
  });
  const traverseJson = await traverseRes.json();
  console.log("\\n🧭 Briefing Causal para Agente LLM:\\n");
  console.log(traverseJson?.traversal?.agentBriefing || traverseJson);
}

main().catch((err) => {
  console.error("❌ Error ejecutando pipeline de grafo:", err.message);
});
`;
  }

  private generateBashScript(
    topic: string,
    domain: string,
    nodes: WeightNode[],
    edges: WeightEdge[]
  ): string {
    const compactPayload = JSON.stringify({
      topic,
      domain,
      nodes: nodes.slice(0, 12),
      edges: edges.slice(0, 20)
    });
    return `#!/bin/bash
# 🧬 INYECCIÓN + RECORRIDO CAUSAL CURL - COGNITIVE AGI v7.1
# Tema: ${topic}

cat << 'EOF_GRAPH_PAYLOAD' | curl -sS -X POST http://localhost:3000/api/graph/inject -H "Content-Type: application/json" -d @-
${compactPayload}
EOF_GRAPH_PAYLOAD

echo ""
echo "🧭 Ejecutando recorrido causal para el agente LLM..."
curl -sS -X POST http://localhost:3000/api/graph/traverse \\
  -H "Content-Type: application/json" \\
  -d ${JSON.stringify(JSON.stringify({ query: topic, domain, maxNodes: 8, maxHops: 2 }))}
echo ""
`;
  }
}

export const knowledgeScraperEngine = new KnowledgeScraperEngine();
