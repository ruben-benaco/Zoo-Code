import type OpenAI from "openai"
import type { McpTool } from "@roo-code/types"
import type { McpHub } from "../../../../services/mcp/McpHub"
import { buildMcpToolName, toolNamesMatch } from "../../../../utils/mcp-name"
import { normalizeToolSchema, type JsonSchema } from "../../../../utils/json-schema"
import { MCP_RUN_IN_BACKGROUND_ARGUMENT } from "../../../../shared/tools"

const RUN_IN_BACKGROUND_DESCRIPTION =
	"Zoo Code: set true to run this call in the background and continue at once; the result arrives in a later message, and the background_job tool waits for it or stops it. Not sent to the MCP server."

/** Offers {@link MCP_RUN_IN_BACKGROUND_ARGUMENT} on an object schema, unless the server already uses that name. */
export function withRunInBackgroundArgument(schema: JsonSchema): JsonSchema {
	if (schema.type !== undefined && schema.type !== "object") {
		return schema
	}
	const properties = schema.properties ?? {}
	if (Object.hasOwn(properties, MCP_RUN_IN_BACKGROUND_ARGUMENT)) {
		return schema
	}
	return {
		...schema,
		type: "object",
		properties: {
			...properties,
			[MCP_RUN_IN_BACKGROUND_ARGUMENT]: { type: "boolean", description: RUN_IN_BACKGROUND_DESCRIPTION },
		},
	}
}

/** The enabled catalog uses hub project priority and first-wins canonical names. */
export function getMcpToolCatalog(mcpHub?: Pick<McpHub, "getServers">, allowedServers?: string[]) {
	const entries = new Map<string, { name: string; serverName: string; tool: McpTool }>()
	for (const server of mcpHub?.getServers() ?? []) {
		if (allowedServers && !allowedServers.includes(server.name)) continue
		for (const tool of server.tools ?? []) {
			if (tool.enabledForPrompt === false) continue
			const name = buildMcpToolName(server.name, tool.name)
			if (!entries.has(name)) entries.set(name, { name, serverName: server.name, tool })
		}
	}
	return [...entries.values()]
}

/** Build definitions from the same catalog used to resolve truncated names. */
export function getMcpServerTools(
	mcpHub?: Pick<McpHub, "getServers">,
	allowedServers?: string[],
): OpenAI.Chat.ChatCompletionTool[] {
	return getMcpToolCatalog(mcpHub, allowedServers).map(({ name, tool }) => {
		const originalSchema = tool.inputSchema as Record<string, unknown> | undefined
		const parameters = withRunInBackgroundArgument(
			originalSchema
				? (normalizeToolSchema(originalSchema) as JsonSchema)
				: ({ type: "object", additionalProperties: false } as JsonSchema),
		)
		return {
			type: "function",
			function: { name, description: tool.description, parameters: parameters as OpenAI.FunctionParameters },
		}
	})
}

/** Exact names win. An altered separator is accepted only when its match is unique. */
export function resolveMcpToolFromCatalog(catalog: ReturnType<typeof getMcpToolCatalog>, name: string) {
	const exact = catalog.find((entry) => entry.name === name)
	if (exact) return exact
	const aliases = catalog.filter((entry) => toolNamesMatch(entry.name, name))
	return aliases.length === 1 ? aliases[0] : undefined
}
