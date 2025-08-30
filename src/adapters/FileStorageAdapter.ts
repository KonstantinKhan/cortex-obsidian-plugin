import { App, FileSystemAdapter, normalizePath } from "obsidian";
import { IStorageAdapter } from "src/interfaces/IStorageAdapter";
import { writeFile } from "fs/promises";
import { normalize } from "path";

export class FileStorageAdapter implements IStorageAdapter {
	private readonly DEFAULT_PATH = "plugins/obsidian-sample-plugin/data.json";

	constructor(private app: App) {
		this.exitstFile().then((result) => {
			if (result) return;
			else this.defaulData();
		});
	}

	private async exitstFile(): Promise<boolean> {
		return await this.app.vault.adapter.exists(
			normalizePath(this.DEFAULT_PATH)
		);
	}

	private async defaulData() {
		try {
			if (isFileSystemAdapter(this.app.vault.adapter)) {
				const absPath = `${this.app.vault.adapter.getBasePath()}/${
					this.app.vault.configDir
				}/${this.DEFAULT_PATH}`;
				await writeFile(normalize(absPath), "{}");
			}
		} catch (error) {
			console.log("error", error);
		}
	}

	async read(): Promise<string> {
		try {
			const content = this.app.vault.adapter.read(
				normalize(`${this.app.vault.configDir}/${this.DEFAULT_PATH}`)
			);
			return content;
		} catch (e) {
			console.log("e", e);
			throw e;
		}
	}
}

function isFileSystemAdapter(adapter: any): adapter is FileSystemAdapter {
	return typeof adapter.getBasePath === "function";
}
