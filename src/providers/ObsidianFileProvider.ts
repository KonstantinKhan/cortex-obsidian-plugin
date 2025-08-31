import { App, TFile } from "obsidian";
import { DEFAULT_PATH } from "src/contants";
import { ITask } from "src/interfaces/ITask";

export class ObsidianFileProvider {
	constructor(private app: App) {}
	markdownFiles(): TFile[] {
		return this.app.vault.getMarkdownFiles();
	}

	async provide(tasks: ITask[]) {
		this.app.vault.adapter.write(
			`${this.app.vault.configDir}/${DEFAULT_PATH}`,
			JSON.stringify(tasks, null, 2)
		);
	}
}
