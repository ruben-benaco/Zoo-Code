import type { TaskAllowedCommand } from "@roo-code/types"

/**
 * Commands the user allowed to run without approval for the rest of one task.
 *
 * Matching is exact on the command text and on the working directory, both as
 * written and with symlinks resolved; there are deliberately no prefixes or
 * patterns, so allowing `deploy.sh staging` never also allows `deploy.sh production`.
 * Re-pointing a symlinked working directory ends the permission.
 */
export class TaskCommandAllowlist {
	private entries: TaskAllowedCommand[]
	/** Whether the list was ever non-empty, i.e. whether persisting an empty list is meaningful. */
	private everHadEntries: boolean

	constructor(initial: readonly TaskAllowedCommand[] = []) {
		this.entries = []
		for (const entry of initial) {
			this.add(entry)
		}
		this.everHadEntries = this.entries.length > 0
	}

	has(entry: TaskAllowedCommand): boolean {
		return this.entries.some((e) => sameCall(e, entry) && e.realCwd === entry.realCwd)
	}

	/**
	 * Whether the command is allowed in the working directory as written, whatever it resolves to.
	 * For checks that cannot resolve symlinks; approval uses {@link has}.
	 */
	hasCall(entry: TaskAllowedCommand): boolean {
		return this.entries.some((e) => sameCall(e, entry))
	}

	/** Returns `false` if the entry was already present. An entry for the same call is replaced. */
	add(entry: TaskAllowedCommand): boolean {
		if (this.has(entry)) {
			return false
		}
		this.entries = this.entries.filter((e) => !sameCall(e, entry))
		this.entries.push(copyEntry(entry))
		this.everHadEntries = true
		return true
	}

	/** Returns `false` if the entry was not present. Matches on the call only. */
	remove(entry: TaskAllowedCommand): boolean {
		const before = this.entries.length
		this.entries = this.entries.filter((e) => !sameCall(e, entry))
		return this.entries.length !== before
	}

	list(): TaskAllowedCommand[] {
		return this.entries.map(copyEntry)
	}

	/** The list to persist, or `undefined` when there is nothing to record. */
	toPersisted(): TaskAllowedCommand[] | undefined {
		return this.everHadEntries ? this.list() : undefined
	}
}

function sameCall(a: TaskAllowedCommand, b: TaskAllowedCommand): boolean {
	return a.command === b.command && a.cwd === b.cwd
}

function copyEntry(entry: TaskAllowedCommand): TaskAllowedCommand {
	return { command: entry.command, cwd: entry.cwd, ...(entry.realCwd !== undefined && { realCwd: entry.realCwd }) }
}
