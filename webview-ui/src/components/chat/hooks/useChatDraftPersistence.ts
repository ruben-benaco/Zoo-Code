import { useCallback, useEffect, useRef } from "react"
import { useEvent } from "react-use"

import type { ExtensionMessage, MentionSegment } from "@roo-code/types"

import { vscode } from "@src/utils/vscode"

export const CHAT_DRAFT_SAVE_DELAY_MS = 300

/**
 * Keeps the unsent chat box text in the extension, so it survives a crash of
 * the extension host or the webview and a window reload.
 * The saved draft is restored only into an empty chat box.
 */
export function useChatDraftPersistence(
	inputValue: string,
	getSegments: () => MentionSegment[],
	restore: (text: string, segments: MentionSegment[] | undefined) => void,
): void {
	// Saving before the saved draft arrived would replace it with the empty chat box.
	const draftReceivedRef = useRef(false)
	const inputValueRef = useRef(inputValue)
	inputValueRef.current = inputValue
	const getSegmentsRef = useRef(getSegments)
	getSegmentsRef.current = getSegments
	const pendingSaveRef = useRef<ReturnType<typeof setTimeout>>()

	const save = useCallback(() => {
		clearTimeout(pendingSaveRef.current)
		pendingSaveRef.current = undefined
		const text = inputValueRef.current
		vscode.postMessage({ type: "saveChatDraft", text, segments: text ? getSegmentsRef.current() : undefined })
	}, [])

	useEffect(() => {
		vscode.postMessage({ type: "requestChatDraft" })
	}, [])

	useEvent("message", (event: MessageEvent<ExtensionMessage>) => {
		const message = event.data
		if (message.type !== "chatDraft" || draftReceivedRef.current) return
		draftReceivedRef.current = true
		if (message.text && inputValueRef.current === "") {
			restore(message.text, message.segments)
		} else if (inputValueRef.current !== (message.text ?? "")) {
			save()
		}
	})

	useEffect(() => {
		if (!draftReceivedRef.current) return
		clearTimeout(pendingSaveRef.current)
		pendingSaveRef.current = setTimeout(save, CHAT_DRAFT_SAVE_DELAY_MS)
	}, [inputValue, save])

	useEffect(() => {
		const flush = () => {
			if (pendingSaveRef.current !== undefined) save()
		}
		window.addEventListener("pagehide", flush)
		return () => {
			window.removeEventListener("pagehide", flush)
			flush()
		}
	}, [save])
}
