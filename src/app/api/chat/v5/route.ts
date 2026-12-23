import OpenAI from "openai";
import { NextRequest } from "next/server";

import { vectorSearch } from "@/lib/vectorSearch";
import { SYSTEM_PROMPT } from "@/lib/aiPrompt";
import { logGeminiRequest } from "@/lib/logGeminiRequest";
import { jevRetrieve } from "@/lib/jevUtils";

const OPENAI_MODEL = "gpt-6.2-sol";

const RAG_LIMIT = 10;
const MAX_TOOL_LOOPS = 3;

const openAI = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/* =========================================================
   RAG
========================================================= */

interface SearchResultItem {
  id?: string | number;
  title?: string;
  description?: string;
  contactInfo?: Record<string, unknown>;
  images?: { alt: string; url: string }[];
  metadata?: { toJSON?: () => unknown } | unknown;
}

interface CleanedSearchResult {
  title?: string;
  description?: string;
  address?: string;
  formatted_images?: string[];
  formatted_phone?: string;
  whatsapp?: string;
  formatted_email?: string;
  formatted_socials?: string[];
  formatted_map_link?: string;
  formatted_direction_link?: string;
  metadata?: unknown;
}

function cleanSearchResults(
  results: SearchResultItem[],
): CleanedSearchResult[] {
  return results.map((result) => {
    const contact =
      (result.contactInfo as Record<string, unknown>) || {};

    const cleanObject: CleanedSearchResult = {
      title: result.title,
      description: result.description,
    };

    if (typeof contact.address === "string" && contact.address) {
      cleanObject.address = contact.address;
    }

    if (
      Array.isArray(result.images) &&
      result.images.length > 0
    ) {
      cleanObject.formatted_images = result.images.map(
        (img: { alt: string; url: string }) =>
          `![${img.alt}](${img.url})`,
      );
    }

    if (typeof contact.phone === "string" && contact.phone) {
      cleanObject.formatted_phone = `[${contact.phone}](tel:${contact.phone.replace(/\s+/g, "")})`;
    }

    if (typeof contact.whatsapp === "string" && contact.whatsapp) {
      cleanObject.whatsapp = contact.whatsapp;
    }

    if (typeof contact.email === "string" && contact.email) {
      cleanObject.formatted_email = `[${contact.email}](mailto:${contact.email})`;
    }

    if (
      Array.isArray(contact.socials) &&
      contact.socials.length > 0
    ) {
      const validSocials = (
        contact.socials as { link?: string; name?: string }[]
      )
        .filter((social): social is { link: string; name?: string } =>
          Boolean(social.link),
        )
        .map((social) => {
          const label = social.name
            ? social.name.charAt(0).toUpperCase() +
              social.name.slice(1)
            : "Website";

          return `[${label}](${social.link}?utm=explore_guraidhoo_ai_chat)`;
        });

      if (validSocials.length > 0) {
        cleanObject.formatted_socials = validSocials;
      }
    }

    const coords = contact.coordinates as
      | { lat?: unknown; lng?: unknown }
      | undefined;
    const latitude = Number(coords?.lat);
    const longitude = Number(coords?.lng);

    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      !(latitude === 0 && longitude === 0)
    ) {
      const coords = `${latitude},${longitude}`;
      const labelParam = result.title
        ? `&label=${encodeURIComponent(result.title)}`
        : "";

      cleanObject.formatted_map_link = `[Show On Map](/public/map?q=${encodeURIComponent(coords)}${labelParam})`;

      cleanObject.formatted_direction_link =
        `[Direction to ${result.title || "Location"}](/public/map?to=${encodeURIComponent(coords)}${labelParam}&mode=walking)`;
    }

    const meta = result.metadata as
      | { toJSON?: () => unknown }
      | undefined;
    cleanObject.metadata =
      meta && typeof meta.toJSON === "function"
        ? meta.toJSON()
        : result.metadata;

    return cleanObject;
  });
}

function buildKnowledgeContext(
  results: CleanedSearchResult[],
): string {
  if (!results.length) {
    return "No relevant information was found in the knowledge base.";
  }

  const formatValue = (value: unknown): string | null => {
    if (
      value === undefined ||
      value === null ||
      value === ""
    ) {
      return null;
    }

    if (Array.isArray(value) && value.length === 0) {
      return null;
    }

    if (
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value as object).length === 0
    ) {
      return null;
    }

    return typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
  };

  return results
    .map((result, index) => {
      const fields = [
        ["Name", result.title],
        ["Description", result.description],
        ["Address", result.address],
        ["Phone", result.formatted_phone],
        ["WhatsApp", result.whatsapp],
        ["Email", result.formatted_email],
        ["Socials", result.formatted_socials],
        ["Map", result.formatted_map_link],
        ["Direction", result.formatted_direction_link],
        ["Metadata", result.metadata],
        ["Images", result.formatted_images],
      ]
        .map(([label, value]) => {
          const formatted = formatValue(value);

          return formatted ? `${label}: ${formatted}` : null;
        })
        .filter(Boolean);

      return `[Knowledge Result ${index + 1}]\n${fields.join("\n")}`;
    })
    .join("\n\n");
}

async function getRAGContext(query: string): Promise<string> {
  try {
    const searchResults = await vectorSearch(
      query,
      RAG_LIMIT,
    );

    if (!searchResults.length) {
      return "No relevant information was found in the knowledge base.";
    }

    const rankedResults = await jevRetrieve(
      query,
      searchResults,
    );

    const cleanedResults =
      cleanSearchResults(rankedResults);

    return buildKnowledgeContext(cleanedResults);
  } catch (error) {
    console.error("❌ RAG error:", error);

    return "The knowledge base could not be searched. Do not invent information.";
  }
}

/* =========================================================
   OPENAI TOOL
========================================================= */

const OPEN_AI_TOOL = {
  type: "function" as const,

  name: "search_guraidhoo",

  description: `
Search the Explore Guraidhoo knowledge base.

Use this tool when the information required to answer
the user's current question is not already available
in the conversation.

Do NOT call this tool again if previous search results
already contain enough information to answer the question.

Use this tool when:

- the user asks about a new topic;
- previous knowledge does not contain the requested information;
- a required field is missing;
- the user changes topic;
- the requested information needs to be retrieved
  from the Guraidhoo knowledge base.

Never invent Guraidhoo-specific information.
`,

  parameters: {
    type: "object",

    properties: {
      query: {
        type: "string",

        description:
          "The information that needs to be searched in the Guraidhoo knowledge base.",
      },
    },

    required: ["query"],

    additionalProperties: false,
  },

  strict: true,
};

async function executeSearchTool(
  args: unknown,
): Promise<string> {
  if (!args || typeof args !== "object") {
    throw new Error("Invalid search_guraidhoo arguments.");
  }

  const input = args as {
    query?: unknown;
  };

  if (
    typeof input.query !== "string" ||
    !input.query.trim()
  ) {
    throw new Error("search_guraidhoo requires a query.");
  }

  return getRAGContext(input.query.trim());
}

/* =========================================================
   DATE / TIME
========================================================= */

function getMaldivesDateTime() {
  const now = new Date();

  const date = now.toLocaleDateString("en-MV", {
    timeZone: "Indian/Maldives",
    dateStyle: "full",
  });

  const time = now.toLocaleTimeString("en-MV", {
    timeZone: "Indian/Maldives",
    timeStyle: "short",
  });

  return {
    date,
    time,
  };
}

/* =========================================================
   LOGGING
========================================================= */

async function safeLogConversation(params: {
  sessionId: string;
  model: string;
  userMessage: string;
  assistantResponse: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
  responseTimeMs: number;
  status: "completed" | "error";
  errorMessage?: string;
  toolCalls?: number;
}) {
  try {
    await logGeminiRequest({
      sessionId: params.sessionId,
      model: params.model,
      userMessage: params.userMessage,
      assistantResponse: params.assistantResponse,
      usage: {
        inputTokens: params.usage?.inputTokens ?? 0,
        outputTokens: params.usage?.outputTokens ?? 0,
        totalTokens: params.usage?.totalTokens ?? 0,
      },
      toolCalls: params.toolCalls ?? 0,
      responseTimeMs: params.responseTimeMs,
      status: params.status,
      errorMessage: params.errorMessage,
    });
  } catch (error) {
    console.error("❌ Failed to log AI request:", error);
  }
}

/* =========================================================
   OPENAI STREAMING + TOOL LOOP
========================================================= */

async function streamOpenAI(params: {
  message: string;
  systemInstruction: string;
  conversationId?: string;
  onText: (text: string) => void;
  onToolStart?: (toolName: string, query: string) => void;
  onToolEnd?: (toolName: string) => void;
}) {
  const existingConversationId =
    params.conversationId?.trim() || undefined;

  const conversationId =
    existingConversationId ??
    (await openAI.conversations.create()).id;

  let fullText = "";
  let modelUsed = OPENAI_MODEL;
  let toolCallCount = 0;

  let usage:
    | {
        inputTokens: number;
        outputTokens: number;
        totalTokens: number;
      }
    | undefined;

  /**
   * First request:
   *     user message
   *
   * Subsequent requests:
   *     function_call_output
   */
  let input: string | OpenAI.Responses.ResponseInputItem[] =
    params.message;

  for (let loop = 0; loop < MAX_TOOL_LOOPS; loop++) {
    const responseStream = await openAI.responses.create({
      model: OPENAI_MODEL,
      instructions: params.systemInstruction,
      conversation: conversationId,
      input,
      reasoning: {
        effort: "low",
      },
      tools: [OPEN_AI_TOOL],
      parallel_tool_calls: false,
      stream: true,
    });

    let completedResponse:
      | OpenAI.Responses.Response
      | undefined;

    for await (const event of responseStream) {
      if (event.type === "response.output_text.delta") {
        const text = event.delta;

        if (text) {
          fullText += text;
          params.onText(text);
        }
      }

      if (event.type === "response.completed") {
        completedResponse = event.response;

        modelUsed = completedResponse.model || OPENAI_MODEL;

        if (completedResponse.usage) {
          usage = {
            inputTokens:
              completedResponse.usage.input_tokens ?? 0,
            outputTokens:
              completedResponse.usage.output_tokens ?? 0,
            totalTokens:
              completedResponse.usage.total_tokens ?? 0,
          };
        }
      }
    }

    if (!completedResponse) {
      throw new Error("OpenAI response did not complete.");
    }

    const toolCalls = completedResponse.output.filter(
      (
        item,
      ): item is OpenAI.Responses.ResponseFunctionToolCall =>
        item.type === "function_call",
    );

    if (toolCalls.length === 0) {
      break;
    }

    const toolOutputs: OpenAI.Responses.ResponseInputItem[] =
      [];

    for (const toolCall of toolCalls) {
      if (toolCall.name !== OPEN_AI_TOOL.name) {
        throw new Error(`Unknown tool: ${toolCall.name}`);
      }

      toolCallCount++;

      let args: { query: string };

      try {
        args = JSON.parse(toolCall.arguments) as {
          query: string;
        };
      } catch {
        throw new Error(
          `Invalid arguments from search_guraidhoo: ${toolCall.arguments}`,
        );
      }

      if (
        typeof args.query !== "string" ||
        !args.query.trim()
      ) {
        throw new Error(
          "search_guraidhoo returned an empty query.",
        );
      }

      params.onToolStart?.(toolCall.name, args.query);

      let result: string;

      try {
        result = await executeSearchTool(args);
      } catch (error) {
        console.error(
          "❌ search_guraidhoo failed:",
          error,
        );

        result =
          "The knowledge base search failed. Do not invent information.";
      }

      params.onToolEnd?.(toolCall.name);

      /**
       * IMPORTANT:
       * This MUST be toolCall.call_id.
       * Do NOT use toolCall.id.
       */
      toolOutputs.push({
        type: "function_call_output",
        call_id: toolCall.call_id,
        output: result,
      });
    }

    input = toolOutputs;
  }

  return {
    fullText,
    usage,
    conversationId,
    model: modelUsed,
    toolCalls: toolCallCount,
  };
}

/* =========================================================
   ROUTE HANDLER
========================================================= */

export async function POST(req: NextRequest) {
  const startTime = Date.now();

  const sessionId =
    req.cookies.get("session_id")?.value ?? "";

  /* -------------------------------------------------------
     CORS
  ------------------------------------------------------- */

  const requestOrigin = req.headers.get("origin");

  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (
    requestOrigin &&
    allowedOrigins.length > 0 &&
    !allowedOrigins.includes(requestOrigin)
  ) {
    return new Response("Forbidden", {
      status: 403,
    });
  }

  /* -------------------------------------------------------
     Body
  ------------------------------------------------------- */

  let body: {
    message?: string;
    conversationId?: string;
  };

  try {
    body = await req.json();
  } catch {
    return new Response("Invalid JSON", {
      status: 400,
    });
  }

  const message = body.message?.trim();

  if (!message) {
    return new Response("Message is required", {
      status: 400,
    });
  }

  if (!sessionId) {
    return new Response("No session found", {
      status: 400,
    });
  }

  /* -------------------------------------------------------
     NDJSON
  ------------------------------------------------------- */

  const encoder = new TextEncoder();

  const sendNDJSON = (
    controller: ReadableStreamDefaultController,
    data: Record<string, unknown>,
  ) => {
    controller.enqueue(
      encoder.encode(JSON.stringify(data) + "\n"),
    );
  };

  /* -------------------------------------------------------
     Stream
  ------------------------------------------------------- */

  const stream = new ReadableStream({
    async start(controller) {
      let fullResponseText = "";
      let toolCallCount = 0;

      try {
        const { date, time } = getMaldivesDateTime();

        const dateTimeContext = `
CURRENT MALDIVES DATE AND TIME

Date: ${date}
Time: ${time}
`;

        const systemInstruction = `
${SYSTEM_PROMPT}

${dateTimeContext}
`.trim();

        const result = await streamOpenAI({
          message,
          systemInstruction,
          conversationId: body.conversationId,
          onText(delta) {
            fullResponseText += delta;

            sendNDJSON(controller, {
              type: "text",
              delta,
            });
          },
          onToolStart(toolName, query) {
            sendNDJSON(controller, {
              type: "tool_start",
              tool: toolName,
              query,
            });
          },
          onToolEnd(toolName) {
            sendNDJSON(controller, {
              type: "tool_end",
              tool: toolName,
            });
          },
        });

        toolCallCount = result.toolCalls;

        sendNDJSON(controller, {
          type: "done",
          conversationId: result.conversationId,
          model: result.model,
          provider: "openai",
          toolCalls: result.toolCalls,
        });

        safeLogConversation({
          sessionId,
          model: result.model,
          userMessage: message,
          assistantResponse: fullResponseText,
          usage: result.usage,
          responseTimeMs: Date.now() - startTime,
          status: "completed",
          toolCalls: result.toolCalls,
        });

        controller.close();
      } catch (error) {
        console.error("❌ Streaming Error:", error);

        const errorMessage =
          error instanceof Error
            ? error.message
            : "Unknown error";

        sendNDJSON(controller, {
          type: "error",
          message: errorMessage,
        });

        safeLogConversation({
          sessionId,
          model: OPENAI_MODEL,
          userMessage: message,
          assistantResponse: fullResponseText,
          responseTimeMs: Date.now() - startTime,
          status: "error",
          errorMessage,
          toolCalls: toolCallCount,
        });

        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
