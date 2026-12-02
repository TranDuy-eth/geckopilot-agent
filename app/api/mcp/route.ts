import { NextRequest, NextResponse } from "next/server";
import { getDataTier } from "@/lib/coingecko";
import { executeMcpTool, MCP_PROTOCOL_VERSION, MCP_TOOLS } from "@/lib/mcp";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    server: "geckopilot-coingecko-solana-mcp",
    version: "1.0.0",
    protocolVersion: MCP_PROTOCOL_VERSION,
    dataTier: getDataTier(),
    transport: "HTTP JSON-RPC 2.0",
    tools: MCP_TOOLS,
  });
}

export async function POST(req: NextRequest) {
  let id: string | number | null = null;
  try {
    const body = await req.json();
    id = body?.id ?? null;
    const method = body?.method;
    const params = (body?.params ?? {}) as Record<string, unknown>;

    if (body?.jsonrpc !== "2.0" || typeof method !== "string") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" },
        },
        { status: 400 }
      );
    }

    if (method === "initialize") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: {
            name: "geckopilot-mcp-server",
            version: "1.0.0",
            dataTier: getDataTier(),
          },
        },
      });
    }

    if (method === "tools/list") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      });
    }

    if (method === "tools/call") {
      const toolName = String(params.name ?? "");
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      const { result, latencyMs } = await executeMcpTool(toolName, args);

      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
          structuredContent: result,
          _meta: { latencyMs, dataTier: getDataTier() },
          isError: false,
        },
      });
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      },
      { status: 404 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : "MCP execution failed",
        },
      },
      { status: 500 }
    );
  }
}
