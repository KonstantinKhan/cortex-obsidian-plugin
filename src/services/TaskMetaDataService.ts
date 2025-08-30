import { MetadataCache, TFile, Vault } from "obsidian";
import { ITask } from "src/interfaces/ITask";

export class TaskMetaDataService {
	constructor(private metadataCache: MetadataCache, private vault: Vault) {}

	async taskFromFile(file: TFile): Promise<ITask[]> {
		const fileCache = this.metadataCache.getFileCache(file);
		const tasks: ITask[] = [];
		const content = await this.vault.cachedRead(file);
		const contentArr = content.split("\n");

		if (!fileCache?.listItems) return tasks;

		fileCache.listItems.forEach((item) => {
			if (item.task) {
				const startLine = item.position.start.line;
				const endLine = item.position.end.line;

				const taskLines: string[] = [];

				for (let i = startLine; i <= endLine; i++) {
					taskLines.push(contentArr[i]);
				}

				const taskContent = taskLines.join("\n");

				const task = {
					title: taskContent,
					check: item.task !== " ",
				};
				tasks.push(task);
			}
		});
		return tasks;
	}
}
