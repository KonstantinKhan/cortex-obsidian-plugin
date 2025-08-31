import {
	App,
	Editor,
	MarkdownPostProcessorContext,
	MarkdownView,
	Modal,
	Notice,
	Plugin,
	PluginManifest,
	PluginSettingTab,
	Setting,
} from "obsidian";
import { Root } from "react-dom/client";
import { TaskManager } from "./workers/TaskManager";
import { ObsidianFileProvider } from "./providers/ObsidianFileProvider";
import { TaskProcessor } from "./workers/TaskProcessor";
import { ObsidianContentService } from "./services/ObsidianContentService";

// Remember to rename these classes and interfaces!

interface MyPluginSettings {
	mySetting: string;
}

const DEFAULT_SETTINGS: MyPluginSettings = {
	mySetting: "default",
};

export default class MyPlugin extends Plugin {
	settings: MyPluginSettings;
	private obsidianFileProvider: ObsidianFileProvider;
	private obsidianContentService: ObsidianContentService;
	private taskProcessor: TaskProcessor;
	private taskManager: TaskManager;

	constructor(app: App, manifest: PluginManifest) {
		super(app, manifest);
		this.obsidianFileProvider = new ObsidianFileProvider(this.app);
		this.obsidianContentService = new ObsidianContentService(this.app);
		this.taskProcessor = new TaskProcessor(
			this.obsidianFileProvider,
			this.obsidianContentService
		);
		this.taskManager = new TaskManager(
			this.obsidianFileProvider,
			this.taskProcessor
		);
	}

	async onload() {
		try {
			await this.taskManager.ensurePersisted();
		} catch (error) {
			console.log("Plugin inizialization failed", error);
		}

		// await this.taskManager.write();

		// AppInitializer.initialize(this.app);
		// await this.loadSettings();

		// this.registerTaskLanguage();

		// this.registerEvent(
		// 	this.app.workspace.on("file-open", async (file: TFile | null) => {
		// 		console.log("file-open");

		// 		if (file) {
		// 			// this.taskManager = new TaskManager(
		// 			// 	await this.service.taskFromFile(file)
		// 			// );

		// 			const tasks = await this.service.taskFromFile(file);
		// 			console.log("tasks:", tasks);

		// 			// this.registerMarkdownPostProcessor((element, context) => {
		// 			// 	this.taskManager.hideAllTasks(element);
		// 			// });
		// 		}
		// 	})
		// );

		// const file = this.app.workspace.getActiveFile();

		// This creates an icon in the left ribbon.
		const ribbonIconEl = this.addRibbonIcon(
			"dice",
			"Sample Plugin",
			(evt: MouseEvent) => {
				// Called when the user clicks the icon.
				new Notice("This is a notice!");
			}
		);
		// Perform additional things with the ribbon
		ribbonIconEl.addClass("my-plugin-ribbon-class");

		// This adds a status bar item to the bottom of the app. Does not work on mobile apps.
		const statusBarItemEl = this.addStatusBarItem();
		statusBarItemEl.setText("Status Bar Text");

		// This adds a simple command that can be triggered anywhere
		this.addCommand({
			id: "open-sample-modal-simple",
			name: "Open sample modal (simple)",
			callback: () => {
				new SampleModal(this.app).open();
			},
		});
		// This adds an editor command that can perform some operation on the current editor instance
		this.addCommand({
			id: "sample-editor-command",
			name: "Sample editor command",
			editorCallback: (editor: Editor, view: MarkdownView) => {
				console.log(editor.getSelection());
				editor.replaceSelection("Sample Editor Command");
			},
		});
		// This adds a complex command that can check whether the current state of the app allows execution of the command
		this.addCommand({
			id: "open-sample-modal-complex",
			name: "Open sample modal (complex)",
			checkCallback: (checking: boolean) => {
				// Conditions to check
				const markdownView =
					this.app.workspace.getActiveViewOfType(MarkdownView);
				if (markdownView) {
					// If checking is true, we're simply "checking" if the command can be run.
					// If checking is false, then we want to actually perform the operation.
					if (!checking) {
						new SampleModal(this.app).open();
					}

					// This command will only show up in Command Palette when the check function returns true
					return true;
				}
			},
		});

		// This adds a settings tab so the user can configure various aspects of the plugin
		this.addSettingTab(new SampleSettingTab(this.app, this));

		// If the plugin hooks up any global DOM events (on parts of the app that doesn't belong to this plugin)
		// Using this function will automatically remove the event listener when this plugin is disabled.
		this.registerDomEvent(document, "click", (evt: MouseEvent) => {
			console.log("click", evt);
		});

		// When registering intervals, this function will automatically clear the interval when the plugin is disabled.
		this.registerInterval(
			window.setInterval(() => console.log("setInterval"), 5 * 60 * 1000)
		);

		// this.fileStorage.read();
	}

	onunload() {}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData()
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	private registerTaskLanguage() {
		this.registerMarkdownCodeBlockProcessor("task", (source, el, ctx) => {
			this.processTaskBlock(source, el, ctx);
		});
	}

	private processTaskBlock(
		source: string,
		el: HTMLElement,
		ctx: MarkdownPostProcessorContext
	) {
		const parsedData = this.parseTaskYaml(source);
		this.renderTaskCard(parsedData, el, ctx);
	}

	private parseTaskYaml(yamlcontent: string) {
		const lines = yamlcontent.split("\n").filter((line) => line.trim());
		const result: any = {};
		lines.forEach((line) => {
			const match = line.match(/^([^:]+):\s*(.+)$/);
			if (match) {
				const key = match[1].trim();
				let value: any = match[2].trim();
				if (value === "true") value = true;
				else if (value === "false") value = false;
				else if (!isNaN(Number(value))) value = Number(value);
				else if (value.startsWith("[") && value.endsWith("]")) {
					value = value
						.slice(1, -1)
						.split(",")
						.map((item: string) => item.trim());
				}

				result[key] = value;
			}
		});
		return result;
	}

	private renderTaskData(data: any, container: HTMLElement) {
		const table = container.createEl("table", { cls: "task-table" });
		const header = table.createEl("thead");
		const body = table.createEl("tbody");

		// Заголовок таблицы
		const headerRow = header.createEl("tr");
		headerRow.createEl("th", { text: "Параметр" });
		headerRow.createEl("th", { text: "Значение" });

		// Данные
		for (const [key, value] of Object.entries(data)) {
			const row = body.createEl("tr");
			row.createEl("td", { text: key, cls: "task-key" });

			let displayValue = value;
			if (Array.isArray(value)) {
				displayValue = value.join(", ");
			} else if (typeof value === "object") {
				displayValue = JSON.stringify(value);
			}

			row.createEl("td", {
				text: String(displayValue),
				cls: "task-value",
			});
		}
	}

	private renderTaskCard(
		data: any,
		container: HTMLElement,
		ctx: MarkdownPostProcessorContext
	) {
		// Создаем основную карточку
		const card = container.createDiv({ cls: "task-card" });

		// Заголовок задачи
		if (data.title) {
			card.createEl("h3", {
				text: data.title,
				cls: "task-title",
			});
		}

		// Описание задачи
		if (data.description) {
			card.createEl("div", {
				text: data.description,
				cls: "task-description",
			});
		}

		// Метаданные в виде таблицы
		if (Object.keys(data).length > 0) {
			this.renderMetadataTable(data, card);
		}
	}

	private renderMetadataTable(data: any, card: HTMLElement) {
		const metadata = card.createDiv({ cls: "task-metadata" });
		const table = metadata.createEl("table", {
			cls: "task-metadata-table",
		});

		// Исключаем уже отображенные поля
		const excludedFields = ["title", "description"];

		for (const [key, value] of Object.entries(data)) {
			if (excludedFields.includes(key) || !value) continue;

			const row = table.createEl("tr");
			row.createEl("td", {
				text: this.formatFieldName(key),
				cls: "metadata-key",
			});

			row.createEl("td", {
				text: this.formatFieldValue(key, value),
				cls: "metadata-value",
			});
		}
	}

	private formatFieldName(key: string): string {
		const names: { [key: string]: string } = {
			due_date: "Срок",
			priority: "Приоритет",
			assignee: "Исполнитель",
			tags: "Теги",
			completed: "Статус",
			estimate: "Оценка времени",
		};

		return names[key] || key;
	}

	private formatFieldValue(key: string, value: any): string {
		switch (key) {
			case "tags":
				return Array.isArray(value) ? value.join(", ") : value;
			case "completed":
				return value ? "✅ Выполнена" : "⏳ В работе";
			default:
				return String(value);
		}
	}
}

class SampleModal extends Modal {
	root: Root | null = null;

	constructor(app: App) {
		super(app);
	}

	onOpen() {}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}

class SampleSettingTab extends PluginSettingTab {
	plugin: MyPlugin;

	constructor(app: App, plugin: MyPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		new Setting(containerEl)
			.setName("Setting #1")
			.setDesc("It's a secret")
			.addText((text) =>
				text
					.setPlaceholder("Enter your secret")
					.setValue(this.plugin.settings.mySetting)
					.onChange(async (value) => {
						this.plugin.settings.mySetting = value;
						await this.plugin.saveSettings();
					})
			);
	}
}
