import { App } from "obsidian";
import { createContext } from "react";

export class AppInitializer {
	private static instance: App;
	static initialize(app: App): void {
		this.instance = app;
	}
	static app(): App {
		return this.instance;
	}
}

export const AppContext = createContext<App>({} as App);
