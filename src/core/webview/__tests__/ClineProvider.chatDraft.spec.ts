// npx vitest run core/webview/__tests__/ClineProvider.chatDraft.spec.ts

import type { ChatDraft } from "@roo-code/types"

import { ClineProvider } from "../ClineProvider"

/** The members of a provider that the chat draft methods read. */
function draftHost(renderContext: "sidebar" | "editor", stored?: unknown) {
	const store = new Map<string, unknown>(stored === undefined ? [] : [["sidebarChatDraft", stored]])
	const host = {
		renderContext,
		context: {
			workspaceState: {
				get: (key: string) => store.get(key),
				update: async (key: string, value: unknown) => {
					if (value === undefined) store.delete(key)
					else store.set(key, value)
				},
			},
		},
	}
	return {
		store,
		save: (draft: ChatDraft) => ClineProvider.prototype.saveChatDraft.call(host, draft),
		get: () => ClineProvider.prototype.getChatDraft.call(host),
	}
}

const draft: ChatDraft = {
	text: "fix @/a.ts",
	segments: [
		{ text: "fix ", source: "user" },
		{ text: "@/a.ts", source: "generated" },
	],
}

describe("ClineProvider chat draft", () => {
	it("keeps the sidebar draft with its segments", async () => {
		const host = draftHost("sidebar")
		await host.save(draft)
		expect(host.get()).toEqual(draft)
	})

	it("removes the draft when the chat box is empty", async () => {
		const host = draftHost("sidebar", draft)
		await host.save({ text: "" })
		expect(host.store.size).toBe(0)
		expect(host.get()).toBeUndefined()
	})

	it("keeps no draft for an editor tab", async () => {
		const host = draftHost("editor", draft)
		await host.save({ text: "other" })
		expect(host.store.get("sidebarChatDraft")).toEqual(draft)
		expect(host.get()).toBeUndefined()
	})

	it.each([
		["not an object", "text"],
		["a bad segment", { text: "a", segments: [{ text: "a", source: "x" }] }],
	])("ignores a stored value that is %s", (_case, stored) => {
		expect(draftHost("sidebar", stored).get()).toBeUndefined()
	})
})
