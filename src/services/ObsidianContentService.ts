import { App, ListItemCache, TFile } from "obsidian";

export class ObsidianContentService {
	constructor(private app: App) {}
	async contentLines(file: TFile): Promise<string[]> {
		return (await this.app.vault.cachedRead(file)).split("\n");
	}

	obsidianTasks(file: TFile): ListItemCache[] {
		const cache = this.app.metadataCache.getFileCache(file);
		if (cache && cache.listItems) {
			return cache.listItems.filter((item) => item.task !== undefined);
		}
		return [];
	}

	obsidianTaskContent(item: ListItemCache, contentLines: string[]): string {
		const startLine = item.position.start.line;
		const endLine = item.position.end.line;
		const taskLines: string[] = [];
		for (let i = startLine; i <= endLine; i++) {
			taskLines.push(contentLines[i]);
		}
		const content = taskLines.join("\n");
		return content.replace(/^- \[.\] /, "");
	}
}
