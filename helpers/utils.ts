// Types
import type { NestedObject } from './types'

// Utils
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import * as osPath from 'path'

// Data
const MESSAGES_PATH = osPath.join(__dirname, `../messages`)

/** The `game.<ID>` keys that stay in `core.json`. */
export const EAGER_GAME_KEYS = [`name`, `title`, `description`]

/** The one entry under `game` that is not a game. */
const GENERIC_GAME_KEY = `generic`

/**
 * The second family split out of core, on the same bargain the games are:
 * everything under `articles` belongs to two pages most visitors never open, so
 * it is fetched by those pages instead of by everybody.
 *
 * `title` is the exception, and the same one `EAGER_GAME_KEYS` makes — it is
 * the section's *name*, which the app puts in front of people who are nowhere
 * near an article (the settings screen links to it, and the connection bar
 * titles the page with it).
 */
const ARTICLES_KEY = `articles`
const ARTICLES_FILE = `articles.json`
export const EAGER_ARTICLE_KEYS = [`title`]

/**
 * The third, on the same bargain again: most of `tournament` belongs to the
 * tournament pages, and is fetched by them.
 *
 * More of it stays in core than for articles, because a tournament follows a
 * player around the app: its name on the button that opens the pages (`title`),
 * the card in the sidebar (`sidebar`), the bar over a match's players
 * (`playing`), what a finished match says instead of offering a rematch
 * (`outcome`), the screen before a player's next match (`call`), what the
 * leave button asks in one of its matches (`leaveMatch`), the refusals the
 * server can send from anywhere (`error`), and the names of the rounds
 * (`round`), which the bar over a match's players says, inside a match that
 * may have been reached without ever opening a tournament page — and, for the
 * same reason, the bracket's chips (`chip`), which the end of a match's list of
 * the round wears too.
 */
const TOURNAMENT_KEY = `tournament`
const TOURNAMENT_FILE = `tournament.json`
export const EAGER_TOURNAMENT_KEYS = [
	`title`,
	`sidebar`,
	`playing`,
	`outcome`,
	`call`,
	`leaveMatch`,
	`error`,
	`round`,
	`chip`,
	`loadFailure`
]

/**
 * The fifth: `archipelago` is read on the Archipelago page and in the matches
 * started from it, nowhere else, and is fetched by them. Off in some builds
 * altogether, it has no business in the file every visitor loads.
 *
 * But for what a match of it says in parts of the app that are not fetched
 * with it, and can be on screen before it is (a reload in the match rejoins it
 * without the page): the header's way back (`backToArchipelago`), Solitaire's
 * padlocked foundations (`solitaire.locked`) and Spot the Difference's panels
 * off the air (`spotTheDifference.noSignal`). Paths, since two of them are a
 * level down.
 */
const ARCHIPELAGO_KEY = `archipelago`
const ARCHIPELAGO_FILE = `archipelago.json`
export const EAGER_ARCHIPELAGO_PATHS = [
	`backToArchipelago`,
	`solitaire.locked`,
	`spotTheDifference.noSignal`
]

/**
 * Splits a block by dotted paths: what they name, with the objects on the way
 * to it, and the rest. Neither side keeps an object left empty.
 *
 * @param block The block to split
 * @param paths The paths to take out, a level apart by dots
 * @returns The paths' part and the rest
 */
export const splitByPaths = (
	block: NestedObject,
	paths: string[]
): { picked: NestedObject; rest: NestedObject } => {
	const picked: NestedObject = {}
	const rest: NestedObject = {}
	for (const [key, value] of Object.entries(block)) {
		const own = paths.filter(path => path === key || path.startsWith(`${key}.`))
		if (own.includes(key)) {
			picked[key] = value
		} else if (own.length > 0 && isPlainObject(value)) {
			const inner = splitByPaths(
				value as NestedObject,
				own.map(path => path.slice(key.length + 1))
			)
			if (Object.keys(inner.picked).length > 0) picked[key] = inner.picked
			if (Object.keys(inner.rest).length > 0) rest[key] = inner.rest
		} else {
			rest[key] = value
		}
	}
	return { picked, rest }
}

/**
 * The fourth, and the first to take more than one section: the store's own
 * strings, fetched when a player opens it. Every item's name (`item`), every
 * pack's title and description (`perk`), and the store's screens (`shop`) are
 * read nowhere else, except `shop.welcome`, the greeting a new player gets on
 * the home menu before a store is anywhere in sight.
 */
const STORE_FILE = `store.json`
export const STORE_KEYS = [`item`, `perk`, `shop`]
export const EAGER_STORE_KEYS: Record<string, string[]> = { shop: [`welcome`] }

/**
 * Checks whether a value is a plain object.
 *
 * @param value Value to check
 * @returns boolean
 */
const isPlainObject = (value: any): boolean => {
	return typeof value === `object` && value !== null && value.constructor === Object
}

/**
 * Writes a nicely formatted JSON file.
 *
 * @param filePath Path to write file to
 * @param data Data to write to file
 */
export const writeFile = (filePath: string, data: any) => {
	try {
		const output = JSON.stringify(data, null, 4) + `\n`
		writeFileSync(filePath, output)
	} catch (err) {
		console.error(err)
	}
}

/**
 * Checks whether a locale has a catalogue on disk.
 *
 * @param locale Locale code (or `_empty`)
 * @returns boolean
 */
export const catalogueExists = (locale: string): boolean => {
	return existsSync(osPath.join(MESSAGES_PATH, locale, `core.json`))
}

/**
 * Merges `from` into a copy of `into`, a level at a time where both hold an
 * object: a block split by paths (`splitByPaths`) comes back whole.
 *
 * @param into What is there
 * @param from What to merge into it
 * @returns The two together
 */
const mergeDeep = (into: NestedObject, from: NestedObject): NestedObject => {
	const out: NestedObject = { ...into }
	for (const [key, value] of Object.entries(from)) {
		out[key] =
			isPlainObject(out[key]) && isPlainObject(value)
				? mergeDeep(out[key] as NestedObject, value as NestedObject)
				: value
	}
	return out
}

/**
 * Reads a locale's files back into the single tree the rest of this tooling
 * expects — `core.json` with every `games/<GAME>.json` merged into its
 * `game.<GAME>` entry, `articles.json` merged into `articles`, and
 * `tournament.json` merged into `tournament`, `archipelago.json` into
 * `archipelago`, and each section of `store.json` merged into its own.
 *
 * @param locale Locale code (or `_empty`)
 * @returns The whole catalogue
 */
export const loadCatalogue = (locale: string): NestedObject => {
	const root = osPath.join(MESSAGES_PATH, locale)
	const catalogue = JSON.parse(
		readFileSync(osPath.join(root, `core.json`), `utf8`)
	) as NestedObject

	const articlesPath = osPath.join(root, ARTICLES_FILE)
	if (existsSync(articlesPath)) {
		const block = JSON.parse(readFileSync(articlesPath, `utf8`)) as NestedObject
		catalogue[ARTICLES_KEY] = { ...(catalogue[ARTICLES_KEY] ?? {}), ...block }
	}

	const tournamentPath = osPath.join(root, TOURNAMENT_FILE)
	if (existsSync(tournamentPath)) {
		const block = JSON.parse(readFileSync(tournamentPath, `utf8`)) as NestedObject
		catalogue[TOURNAMENT_KEY] = { ...(catalogue[TOURNAMENT_KEY] ?? {}), ...block }
	}

	const archipelagoPath = osPath.join(root, ARCHIPELAGO_FILE)
	if (existsSync(archipelagoPath)) {
		const block = JSON.parse(readFileSync(archipelagoPath, `utf8`)) as NestedObject
		catalogue[ARCHIPELAGO_KEY] = mergeDeep(
			(catalogue[ARCHIPELAGO_KEY] ?? {}) as NestedObject,
			block
		)
	}

	const storePath = osPath.join(root, STORE_FILE)
	if (existsSync(storePath)) {
		const store = JSON.parse(readFileSync(storePath, `utf8`)) as NestedObject
		for (const [key, block] of Object.entries(store)) {
			catalogue[key] = { ...(catalogue[key] ?? {}), ...(block as NestedObject) }
		}
	}

	const gamesPath = osPath.join(root, `games`)
	if (!existsSync(gamesPath)) {
		return catalogue
	}

	for (const file of readdirSync(gamesPath).sort()) {
		if (!file.endsWith(`.json`)) continue

		const id = file.slice(0, -`.json`.length)
		const block = JSON.parse(readFileSync(osPath.join(gamesPath, file), `utf8`)) as NestedObject
		catalogue.game[id] = { ...(catalogue.game[id] ?? {}), ...block }
	}

	return catalogue
}

/**
 * Splits a whole catalogue back across its files.
 *
 * Game files for games no longer in the tree are deleted rather than left
 * behind: `loadCatalogue` merges whatever it finds, so a stale file would keep
 * resurrecting a game that `fix` had just pruned.
 *
 * @param locale Locale code (or `_empty`)
 * @param data The whole catalogue
 */
export const writeCatalogue = (locale: string, data: NestedObject) => {
	const root = osPath.join(MESSAGES_PATH, locale)
	const gamesPath = osPath.join(root, `games`)
	mkdirSync(gamesPath, { recursive: true })

	// `game` keeps its position in the key order: it already exists in `data`,
	// and re-assigning a key does not move it.
	const core: NestedObject = { ...data, game: {} }
	const written = new Set<string>()

	for (const [id, block] of Object.entries(data.game as NestedObject)) {
		if (id === GENERIC_GAME_KEY) {
			core.game[id] = block
			continue
		}

		const eager: NestedObject = {}
		const lazy: NestedObject = {}
		for (const [key, value] of Object.entries(block as NestedObject)) {
			;(EAGER_GAME_KEYS.includes(key) ? eager : lazy)[key] = value
		}

		core.game[id] = eager
		writeFile(osPath.join(gamesPath, `${id}.json`), lazy)
		written.add(`${id}.json`)
	}

	for (const file of readdirSync(gamesPath)) {
		if (file.endsWith(`.json`) && !written.has(file)) {
			rmSync(osPath.join(gamesPath, file))
		}
	}

	// Same split, one level up: `articles` keeps its position, its eager keys
	// stay in core and the rest becomes the file the article pages fetch.
	const articles = (data[ARTICLES_KEY] ?? {}) as NestedObject
	const eagerArticles: NestedObject = {}
	const lazyArticles: NestedObject = {}
	for (const [key, value] of Object.entries(articles)) {
		;(EAGER_ARTICLE_KEYS.includes(key) ? eagerArticles : lazyArticles)[key] = value
	}

	core[ARTICLES_KEY] = eagerArticles
	writeFile(osPath.join(root, ARTICLES_FILE), lazyArticles)

	// And `tournament`, the same way.
	const tournament = (data[TOURNAMENT_KEY] ?? {}) as NestedObject
	const eagerTournament: NestedObject = {}
	const lazyTournament: NestedObject = {}
	for (const [key, value] of Object.entries(tournament)) {
		;(EAGER_TOURNAMENT_KEYS.includes(key) ? eagerTournament : lazyTournament)[key] = value
	}

	core[TOURNAMENT_KEY] = eagerTournament
	writeFile(osPath.join(root, TOURNAMENT_FILE), lazyTournament)

	// And `archipelago`, by paths: its eager few stay in core, two of them a level down.
	const archipelago = splitByPaths(
		(data[ARCHIPELAGO_KEY] ?? {}) as NestedObject,
		EAGER_ARCHIPELAGO_PATHS
	)
	core[ARCHIPELAGO_KEY] = archipelago.picked
	writeFile(osPath.join(root, ARCHIPELAGO_FILE), archipelago.rest)

	// And the store, a section at a time: what a section keeps eager stays in
	// core where it was, and a section that keeps nothing leaves core entirely.
	const store: NestedObject = {}
	for (const section of STORE_KEYS) {
		const eagerKeys = EAGER_STORE_KEYS[section] ?? []
		const eager: NestedObject = {}
		const lazy: NestedObject = {}
		for (const [key, value] of Object.entries((data[section] ?? {}) as NestedObject)) {
			;(eagerKeys.includes(key) ? eager : lazy)[key] = value
		}

		store[section] = lazy
		if (Object.keys(eager).length > 0) {
			core[section] = eager
		} else {
			delete core[section]
		}
	}
	writeFile(osPath.join(root, STORE_FILE), store)

	writeFile(osPath.join(root, `core.json`), core)
}

/**
 * Ensures missing entries are added to an object.
 *
 * @param source Source object to check
 * @param target Target object to add missing entries to
 * @returns Modified target with missing entries present
 */
export const addMissingEntriesToObject = (
	source: NestedObject,
	target: NestedObject
): NestedObject => {
	for (const key in source) {
		if (typeof source[key] === `object`) {
			if (Array.isArray(source[key]) && !Array.isArray(target[key])) {
				target[key] = source[key].map(() => null)
			} else {
				target[key] = addMissingEntriesToObject(
					source[key] as NestedObject,
					target[key] || {}
				)
			}
		} else if (!Object.prototype.hasOwnProperty.call(target, key)) {
			if (!isPlainObject(target) && isPlainObject(source)) target = {}
			target[key] = null
		}
	}
	return target
}

/**
 * Expects two objects with the same keys. Will return the target object in the same key
 * order as the source object.
 *
 * @param source Source object
 * @param target Target object
 * @returns Target object in same order as source object
 */
export const ensureSameOrder = (source: NestedObject, target: NestedObject): NestedObject => {
	const keys = Object.keys(source) as (keyof typeof source)[]
	const result: NestedObject = {}

	keys.forEach(key => {
		if (Array.isArray(source[key]) && Array.isArray(target[key])) {
			result[key] = [...target[key]]
		} else if (typeof source[key] === `object` && typeof target[key] === `object`) {
			result[key] = ensureSameOrder(source[key] as NestedObject, target[key] as NestedObject)
		} else {
			result[key] = target[key]
		}
	})

	return result
}

/**
 * Load both source and target catalogues.
 *
 * @param source The source locale to compare against
 * @param target The target locale - if it does not (yet) exist `_empty` is used
 */
export const loadMessages = (source: string, target: string) => {
	return {
		LOCALE_SOURCE: loadCatalogue(source),
		LOCALE_TARGET: catalogueExists(target) ? loadCatalogue(target) : loadCatalogue(`_empty`)
	}
}

/**
 * Get all keys from a deeply nested object.
 *
 * @param obj Object to get keys from
 *
 * @returns array
 */
export const objectDeepKeys = (obj: NestedObject): string[] => {
	return Object.keys(obj)
		.filter(key => obj[key] instanceof Object)
		.map(key => objectDeepKeys(obj[key]).map(k => `${key}.${k}`))
		.reduce((x, y) => x.concat(y), Object.keys(obj))
}

/**
 * Counts the total and missing entries in an object.
 *
 * @param obj Object to check
 */
export const getMissingCount = (obj: NestedObject): { total: number; missing: number } => {
	const data = { total: 0, missing: 0 }
	const countCheck = (value: any) => {
		if (value !== null && typeof value === `object`) {
			for (const id in value) {
				countCheck(value[id])
			}
		} else if (Array.isArray(value)) {
			value.forEach(entry => countCheck(entry))
		} else {
			data.total++
			if (value === null) data.missing++
		}
	}
	countCheck(obj)
	return data
}

export default {
	catalogueExists,
	loadCatalogue,
	writeCatalogue,
	addMissingEntriesToObject,
	ensureSameOrder,
	loadMessages,
	writeFile,
	objectDeepKeys,
	getMissingCount
}
