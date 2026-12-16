import { act, renderHook } from "@testing-library/react"

import type { ExtensionMessage, MentionSegment } from "@roo-code/types"

import { vscode } from "@src/utils/vscode"

import { CHAT_DRAFT_SAVE_DELAY_MS, useChatDraftPersistence } from "../useChatDraftPersistence"

vi.mock("@src/utils/vscode", () => ({ vscode: { postMessage: vi.fn() } }))

const userSegments = (text: string): MentionSegment[] => [{ text, source: "user" }]

function renderDraft(initialValue = "") {
	const restore = vi.fn()
	const view = renderHook(
		({ value }: { value: string }) => useChatDraftPersistence(value, () => userSegments(value), restore),
		{ initialProps: { value: initialValue } },
	)
	return { view, restore }
}

function receive(message: ExtensionMessage) {
	act(() => {
		window.dispatchEvent(new MessageEvent("message", { data: message }))
	})
}

const saves = () => vi.mocked(vscode.postMessage).mock.calls.filter(([message]) => message.type === "saveChatDraft")

describe("useChatDraftPersistence", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.mocked(vscode.postMessage).mockClear()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("asks for the saved draft and restores it into the empty chat box", () => {
		const { restore } = renderDraft()
		expect(vscode.postMessage).toHaveBeenCalledWith({ type: "requestChatDraft" })

		const segments = userSegments("half a thought")
		receive({ type: "chatDraft", text: "half a thought", segments })

		expect(restore).toHaveBeenCalledWith("half a thought", segments)
	})

	it("keeps text typed before the draft arrived and saves it instead", () => {
		const { restore } = renderDraft("new text")
		receive({ type: "chatDraft", text: "old draft" })

		expect(restore).not.toHaveBeenCalled()
		expect(saves()).toEqual([[{ type: "saveChatDraft", text: "new text", segments: userSegments("new text") }]])
	})

	it("does not save before the draft arrived", () => {
		const { view } = renderDraft()
		view.rerender({ value: "typed" })
		act(() => vi.advanceTimersByTime(CHAT_DRAFT_SAVE_DELAY_MS * 2))

		expect(saves()).toEqual([])
	})

	it("saves each change after a short delay, and an empty chat box without segments", () => {
		const { view } = renderDraft()
		receive({ type: "chatDraft", text: "" })

		view.rerender({ value: "a" })
		view.rerender({ value: "ab" })
		expect(saves()).toEqual([])
		act(() => vi.advanceTimersByTime(CHAT_DRAFT_SAVE_DELAY_MS))
		expect(saves()).toEqual([[{ type: "saveChatDraft", text: "ab", segments: userSegments("ab") }]])

		view.rerender({ value: "" })
		act(() => vi.advanceTimersByTime(CHAT_DRAFT_SAVE_DELAY_MS))
		expect(saves().at(-1)).toEqual([{ type: "saveChatDraft", text: "", segments: undefined }])
	})

	it.each([
		["the page is hidden", () => window.dispatchEvent(new Event("pagehide"))],
		["the chat view unmounts", (view: ReturnType<typeof renderDraft>["view"]) => view.unmount()],
	])("saves a pending change at once when %s", (_case, leave) => {
		const { view } = renderDraft()
		receive({ type: "chatDraft", text: "" })
		view.rerender({ value: "unsent" })

		act(() => leave(view))

		expect(saves()).toEqual([[{ type: "saveChatDraft", text: "unsent", segments: userSegments("unsent") }]])
	})
})
