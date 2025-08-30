import { App } from "obsidian";
import { useContext } from "react";
import { AppContext, AppInitializer } from "src/context/AppContext";

export const useApp = (): App => {
	const app = useContext(AppContext);
	if (app && "vault" in app) {
		return app;
	}
	return AppInitializer.app();
};
